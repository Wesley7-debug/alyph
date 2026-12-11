import type { Prisma } from "@prisma/client";
import type {
  AgentActionFilters,
  AgentActionListResponse,
  AgentPolicy as AgentPolicyDto,
  AgentPolicyUpdateInput,
  AgentStatusResponse,
  AgentTaskStatus,
} from "@alyph/shared";
import { env } from "../../config/env";
import { prisma } from "../../infrastructure/database/prisma";
import { HttpError } from "../../infrastructure/errors/http-error";
import { getOrCreateAgentPolicy, toAgentPolicy } from "../../agent/agent.policy";
import { getCharacterStatus } from "../../agent/character/character.service";
import { enqueueAgentTask } from "../../agent/agent.tasks";
import {
  claimAction,
  executeApprovedAction,
} from "../../agent/agent.execution.service";
import { AGENT_TASK_KINDS } from "../../agent/agent.types";
import { toAgentAction, toAgentRun } from "./agent.serializers";

const DEFAULT_ACTION_LIMIT = 25;

export async function getAgentStatus(
  userId: string,
): Promise<AgentStatusResponse> {
  const policy = await getOrCreateAgentPolicy(userId);
  const where = { userId, brandId: policy.brandId };

  const [
    observations,
    proposals,
    pendingApprovals,
    runs,
    lastRun,
    recentRuns,
    recentActions,
  ] = await Promise.all([
    Promise.resolve(policy.observationCount),
    prisma.agentAction.count({ where: { ...where, status: "PROPOSED" } }),
    prisma.agentAction.count({
      where: { ...where, status: "PROPOSED", requiresApproval: true },
    }),
    prisma.agentTask.count({
      where: { ...where, startedAt: { not: null } },
    }),
    prisma.agentTask.findFirst({
      where: { ...where, startedAt: { not: null } },
      orderBy: { startedAt: "desc" },
    }),
    prisma.agentTask.findMany({
      where: { ...where, startedAt: { not: null } },
      orderBy: { startedAt: "desc" },
      take: 5,
    }),
    prisma.agentAction.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 10,
    }),
  ]);

  return {
    policy: toAgentPolicy(policy),
    runtime: {
      enabled: env.AGENT_RUNTIME_ENABLED,
      dryRun: env.AGENT_DRY_RUN,
      workerIntervalMs: env.AGENT_WORKER_INTERVAL_MS,
    },
    counts: {
      observations,
      proposals,
      pendingApprovals,
      runs,
    },
    lastRun: lastRun ? toAgentRun(lastRun) : null,
    recentRuns: recentRuns.map(toAgentRun),
    recentActions: recentActions.map(toAgentAction),
  };
}

export async function updateAgentPolicy(
  userId: string,
  input: AgentPolicyUpdateInput,
): Promise<AgentPolicyDto> {
  const existing = await getOrCreateAgentPolicy(userId);

  if (input.mode === "assisted") {
    throw new HttpError(
      409,
      "Assisted execution is not available. Use brand Autopilot to enable supported autonomous publishing and replies.",
      "AGENT_EXECUTION_NOT_AVAILABLE",
    );
  }
  if (input.mode === "autopilot") {
    const brand = await prisma.brand.findFirst({
      where: { id: existing.brandId, userId },
      select: { autonomyMode: true },
    });
    if (brand?.autonomyMode !== "autopilot") {
      throw new HttpError(
        409,
        "Enable Autopilot in the brand settings before enabling autonomous actions.",
        "BRAND_AUTOPILOT_REQUIRED",
      );
    }
  }

  const quietHoursStart =
    input.quietHoursStart !== undefined
      ? input.quietHoursStart
      : existing.quietHoursStart;
  const quietHoursEnd =
    input.quietHoursEnd !== undefined
      ? input.quietHoursEnd
      : existing.quietHoursEnd;

  if ((quietHoursStart === null) !== (quietHoursEnd === null)) {
    throw new HttpError(
      400,
      "Set both quiet-hour times, or clear both.",
      "VALIDATION_ERROR",
      { field: "quietHoursStart" },
    );
  }

  const updated = await prisma.agentPolicy.update({
    where: { id: existing.id },
    data: {
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(input.mode !== undefined ? { mode: input.mode } : {}),
      ...(input.observeIntervalMinutes !== undefined
        ? { observeIntervalMinutes: input.observeIntervalMinutes }
        : {}),
      ...(input.analyzeIntervalMinutes !== undefined
        ? { analyzeIntervalMinutes: input.analyzeIntervalMinutes }
        : {}),
      ...(input.maxActionsPerHour !== undefined
        ? { maxActionsPerHour: input.maxActionsPerHour }
        : {}),
      ...(input.maxActionsPerDay !== undefined
        ? { maxActionsPerDay: input.maxActionsPerDay }
        : {}),
      ...(input.maxProposalsPerRun !== undefined
        ? { maxProposalsPerRun: input.maxProposalsPerRun }
        : {}),
      ...(input.allowedActions !== undefined
        ? { allowedActions: input.allowedActions }
        : {}),
      ...(input.quietHoursStart !== undefined
        ? { quietHoursStart: input.quietHoursStart }
        : {}),
      ...(input.quietHoursEnd !== undefined
        ? { quietHoursEnd: input.quietHoursEnd }
        : {}),
    },
  });

  return toAgentPolicy(updated);
}

export async function listAgentActions(
  userId: string,
  filters: AgentActionFilters,
): Promise<AgentActionListResponse> {
  const policy = await getOrCreateAgentPolicy(userId);
  const limit = filters.limit ?? DEFAULT_ACTION_LIMIT;

  if (filters.cursor) {
    const cursor = await prisma.agentAction.findFirst({
      where: { id: filters.cursor, userId, brandId: policy.brandId },
      select: { id: true },
    });

    if (!cursor) {
      throw new HttpError(
        400,
        "That page has expired. Refresh and try again.",
        "INVALID_CURSOR",
      );
    }
  }

  const where: Prisma.AgentActionWhereInput = {
    userId,
    brandId: policy.brandId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.actionType ? { actionType: filters.actionType } : {}),
    ...(filters.risk ? { risk: filters.risk } : {}),
  };

  const rows = await prisma.agentAction.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
  });

  const items = rows.slice(0, limit).map(toAgentAction);
  const nextCursor =
    rows.length > limit ? items[items.length - 1]?.id ?? null : null;

  return { items, nextCursor };
}

async function findAction(userId: string, actionId: string) {
  const policy = await getOrCreateAgentPolicy(userId);
  const action = await prisma.agentAction.findFirst({
    where: { id: actionId, userId, brandId: policy.brandId },
  });

  if (!action) {
    throw new HttpError(
      404,
      "That agent action no longer exists.",
      "AGENT_ACTION_NOT_FOUND",
    );
  }

  return action;
}

export async function approveAgentAction(
  userId: string,
  actionId: string,
) {
  const action = await findAction(userId, actionId);

  if (action.status !== "PROPOSED") {
    throw new HttpError(
      409,
      "That proposal has already been decided.",
      "AGENT_ACTION_NOT_PENDING",
    );
  }

  // Claim first so a concurrent Autopilot sweep cannot send it as well.
  if (!(await claimAction(action.id, "operator"))) {
    throw new HttpError(
      409,
      "That proposal has already been decided.",
      "AGENT_ACTION_NOT_PENDING",
    );
  }

  return toAgentAction(await executeApprovedAction(userId, actionId));
}

export async function rejectAgentAction(userId: string, actionId: string) {
  const action = await findAction(userId, actionId);

  if (action.status !== "PROPOSED") {
    throw new HttpError(
      409,
      "That proposal has already been decided.",
      "AGENT_ACTION_NOT_PENDING",
    );
  }

  // Rejection and approval can arrive at the same time. Claim the rejection
  // only while the action is still proposed so it cannot overwrite an
  // operator's approval after the execution worker has already claimed it.
  const rejected = await prisma.agentAction.updateMany({
    where: {
      id: action.id,
      userId,
      brandId: action.brandId,
      status: "PROPOSED",
    },
    data: {
      status: "REJECTED",
      result: {
        executed: false,
        note: "Rejected by a human. No reply was sent.",
      } as Prisma.InputJsonValue,
    },
  });

  if (rejected.count !== 1) {
    throw new HttpError(
      409,
      "That proposal has already been decided.",
      "AGENT_ACTION_NOT_PENDING",
    );
  }

  const updated = await prisma.agentAction.findFirstOrThrow({
    where: { id: action.id, userId, brandId: action.brandId },
  });

  return toAgentAction(updated);
}

export async function triggerAgentTask(
  userId: string,
  kind: "observe" | "analyze" | "discover" | "character",
  reason?: string,
) {
  if (!env.AGENT_RUNTIME_ENABLED) {
    throw new HttpError(
      409,
      "The agent runtime is off. Set AGENT_RUNTIME_ENABLED=true and restart the API.",
      "AGENT_RUNTIME_DISABLED",
    );
  }

  const policy = await getOrCreateAgentPolicy(userId);

  if (!policy.enabled) {
    throw new HttpError(
      409,
      "Turn the agent on before running it manually.",
      "AGENT_DISABLED",
    );
  }

  if (kind === "discover") {
    const listening = await prisma.engagementPolicy.findFirst({
      where: { userId, brandId: policy.brandId, listeningEnabled: true },
      select: { id: true },
    });
    const keywordCount = await prisma.listeningKeyword.count({
      where: { userId, brandId: policy.brandId, isActive: true },
    });
    if (!listening || keywordCount === 0) {
      throw new HttpError(
        409,
        "Turn on listening and add an active keyword before running discovery.",
        "AGENT_DISCOVERY_NOT_CONFIGURED",
      );
    }
  }

  const taskKind = {
    observe: AGENT_TASK_KINDS.observe,
    analyze: AGENT_TASK_KINDS.analyze,
    discover: AGENT_TASK_KINDS.discover,
    character: AGENT_TASK_KINDS.character,
  }[kind];
  const bucket = Math.floor(Date.now() / 60_000);

  const task = await enqueueAgentTask({
    userId,
    brandId: policy.brandId,
    kind: taskKind,
    dedupeKey: `manual:${taskKind}:${policy.brandId}:${bucket}`,
    priority: 20,
    payload: {
      trigger: "manual",
      ...(reason ? { reason } : {}),
    },
  });

  return {
    taskId: task.id,
    kind: task.kind,
    status: task.status as AgentTaskStatus,
  };
}

export async function getAgentCharacter(userId: string) {
  return getCharacterStatus(userId);
}
