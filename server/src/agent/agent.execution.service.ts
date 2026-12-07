import type { Prisma } from "@prisma/client";
import type { AgentAction as AgentActionRow, AgentPolicy as AgentPolicyRow, ListeningMention } from "@prisma/client";
import type { Platform } from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import { env } from "../config/env";
import { prisma } from "../infrastructure/database/prisma";
import { HttpError } from "../infrastructure/errors/http-error";
import { logger } from "../infrastructure/logging/logger";
import { getOrCreatePolicy } from "../features/core/engagement/engagement.policy.service";
import {
  importMentionToInbox,
  upsertRecommendation,
} from "../features/core/engagement/engagement.recommendation.service";
import { generateReply } from "../features/core/engagement/engagement.reply.service";
import { publishReply } from "../features/core/engagement/engagement.publishing.service";
import { analyzeMention } from "../features/core/listening/listening.analysis.service";
import { resolveAccountCapabilities } from "../integrations/social-platforms/platform.capabilities";
import { getSocialProvider } from "../integrations/social-platforms/platform.registry";
import { getOrCreateAgentPolicy, toAgentMode } from "./agent.policy";

const log = logger.child({ module: "agent-execution" });

/**
 * The two hands of the agent live in one module:
 *
 * - `executeEligibleActions` is the Autopilot hand. On a brand with Autopilot
 *   it sends low and medium-risk replies on its own. Only the very important
 *   proposals (high or critical risk) are held back for a human.
 * - `executeApprovedAction` is the approval hand: a human pressed Approve, so
 *   the reply actually goes out.
 *
 * Both hands reuse the engagement pipeline, so platform capabilities, the
 * atomic publish claim and the idempotency keys stay exactly as they are.
 */
const HELD_FOR_HUMAN_RISKS = new Set(["high", "critical"]);

/** A retried proposal is given up on after this many attempts. */
const MAX_ATTEMPTS = 3;
/** How many proposals one analysis run may try to send. */
const AUTO_BATCH = 3;
/** Failures where the outcome is unknown and a retry is the safe move. */
const RETRYABLE_CODES = new Set([
  "ENGAGEMENT_PUBLISH_IN_PROGRESS",
  "ENGAGEMENT_PUBLISH_OUTCOME_UNKNOWN",
]);

const GENERIC_RETRY_NOTE = "The platform is having trouble right now. Alyph will retry this reply.";
const GENERIC_HELD_NOTE = "The platform refused this reply, so it was left for review.";

type Outcome =
  | { kind: "executed"; detail: Record<string, unknown> }
  | { kind: "held"; note: string }
  | { kind: "wait"; note: string }
  | { kind: "failed"; note: string };

export interface AgentExecutionSummary {
  evaluated: number;
  executed: number;
  held: number;
  retried: number;
  failed: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.trunc(value)
    : 0;
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function toPlatform(value: string | null): Platform | null {
  return value && PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : null;
}

function attemptsOf(payload: unknown): number {
  const execution = asRecord(asRecord(payload)?.execution);
  return typeof execution?.attempts === "number" ? execution.attempts : 0;
}

function inQuietHours(policy: AgentPolicyRow, timeZone: string): boolean {
  const start = policy.quietHoursStart;
  const end = policy.quietHoursEnd;
  if (!start || !end) return false;

  try {
    const now = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone,
    }).format(new Date());

    return start <= end
      ? now >= start && now < end
      : now >= start || now < end;
  } catch {
    return false;
  }
}

/** How many automatic replies the hourly and daily caps still allow. */
async function actionBudget(
  userId: string,
  brandId: string,
  policy: AgentPolicyRow,
): Promise<number> {
  const now = Date.now();
  const [hour, day] = await Promise.all([
    prisma.agentAction.count({
      where: {
        userId,
        brandId,
        status: "EXECUTED",
        executedAt: { gte: new Date(now - 60 * 60_000) },
      },
    }),
    prisma.agentAction.count({
      where: {
        userId,
        brandId,
        status: "EXECUTED",
        executedAt: { gte: new Date(now - 24 * 60 * 60_000) },
      },
    }),
  ]);

  return Math.min(policy.maxActionsPerHour - hour, policy.maxActionsPerDay - day);
}

/**
 * Atomically moves a proposal to APPROVED, which is the in-flight claim. Only
 * one caller can win, so a worker sweep and an operator click can never both
 * send the same reply.
 */
export async function claimAction(
  actionId: string,
  source: "autopilot" | "operator",
): Promise<boolean> {
  const updated = await prisma.agentAction.updateMany({
    where: { id: actionId, status: "PROPOSED" },
    data: {
      status: "APPROVED",
      approvedAt: new Date(),
      policyDecision: source === "autopilot" ? "auto" : "approve",
      policyReason:
        source === "autopilot"
          ? "Auto-approved: brand Autopilot is on and the reply policy allows this reply."
          : "Approved by an operator.",
    },
  });

  return updated.count === 1;
}

/** Finds or records the conversation this proposal wants to answer. */
async function ensureMention(
  action: AgentActionRow,
  observation: Record<string, unknown>,
  text: string,
  platform: Platform,
  externalId: string,
): Promise<ListeningMention> {
  const where = {
    userId_platform_externalId: { userId: action.userId, platform, externalId },
  };

  const existing = await prisma.listeningMention.findUnique({ where });
  if (existing) return existing;

  const metrics = asRecord(observation.metrics);
  const postedAt =
    asString(observation.sourcePublishedAt) ?? asString(observation.observedAt);

  try {
    return await prisma.listeningMention.create({
      data: {
        userId: action.userId,
        brandId: action.brandId,
        keywordId: null,
        matchedKeyword: "direct mention",
        matchedKeywordKind: "brand",
        platform,
        externalId,
        author:
          asString(observation.author) ??
          asString(observation.authorHandle) ??
          "Unknown account",
        authorHandle: asString(observation.authorHandle),
        text,
        url: asString(observation.url),
        postedAt: postedAt ? new Date(postedAt) : new Date(),
        likeCount: asCount(metrics?.likes),
        replyCount: asCount(metrics?.replies),
        repostCount: asCount(metrics?.reposts),
        quoteCount: asCount(metrics?.quotes),
        shareCount: asCount(metrics?.shares),
        language: asString(metrics?.language),
      },
    });
  } catch (error) {
    // A parallel sweep may have won the unique(userId, platform, externalId).
    const raced = await prisma.listeningMention.findUnique({ where });
    if (raced) return raced;
    throw error;
  }
}

/**
 * Provider failures are logged raw and reported generically: raw provider
 * errors never reach the client. Only the copy Alyph writes itself is reused.
 */
function classifyError(error: unknown): Outcome {
  if (error instanceof HttpError) {
    const code = error.code ?? "";

    if (RETRYABLE_CODES.has(code)) {
      return { kind: "wait", note: GENERIC_RETRY_NOTE };
    }

    const ourCopy =
      code.startsWith("ENGAGEMENT_") && code !== "ENGAGEMENT_PUBLISH_FAILED";
    if (ourCopy) {
      return { kind: "held", note: error.message };
    }

    if (error.status >= 500 || error.status === 429 || error.status === 408) {
      return { kind: "wait", note: GENERIC_RETRY_NOTE };
    }

    return { kind: "held", note: GENERIC_HELD_NOTE };
  }

  log.warn("Agent reply execution failed", {
    error: error instanceof Error ? error.message : error,
  });

  return { kind: "wait", note: GENERIC_RETRY_NOTE };
}

/**
 * Drafts and sends one reply. It never throws: every path becomes an Outcome
 * so the action row always ends in a documented state.
 */
async function runReply(
  action: AgentActionRow,
  approvedByHuman: boolean,
): Promise<Outcome> {
  try {
    if (action.actionType !== "reply") {
      return { kind: "failed", note: "This action type cannot be executed yet." };
    }

    const platform = toPlatform(action.targetPlatform);
    const targetId = asString(action.targetExternalId);
    if (!platform || !targetId) {
      return { kind: "failed", note: "This proposal has no post to reply to." };
    }

    if (!getSocialProvider(platform)?.replyToMention) {
      return {
        kind: "held",
        note: `Replies on ${platform} are not available through Alyph yet.`,
      };
    }

    const account = await prisma.socialAccount.findFirst({
      where: { userId: action.userId, platform, status: "CONNECTED" },
      orderBy: { connectedAt: "asc" },
    });
    if (!account) {
      return {
        kind: "held",
        note: `Connect a ${platform} account before the agent can reply there.`,
      };
    }

    const capabilities = resolveAccountCapabilities(account);
    if (!capabilities.canReply) {
      return {
        kind: "held",
        note:
          capabilities.reasons.canReply ??
          `This ${platform} account is not allowed to reply.`,
      };
    }

    const observation = asRecord(action.observation);
    const text = asString(observation?.text);
    if (!text) {
      return { kind: "held", note: "There is no message text to answer." };
    }

    const brand = await prisma.brand.findFirst({
      where: { id: action.brandId, userId: action.userId },
    });
    if (!brand) {
      return { kind: "failed", note: "The brand for this proposal no longer exists." };
    }

    const mention = await ensureMention(action, observation ?? {}, text, platform, targetId);

    const analysis =
      (await prisma.mentionAnalysis.findUnique({ where: { mentionId: mention.id } })) ??
      (await analyzeMention(action.userId, mention, brand)).saved;

    const engagementPolicy = await getOrCreatePolicy(action.userId, brand.id);
    const recommendation = await upsertRecommendation(
      action.userId,
      mention,
      analysis,
      engagementPolicy,
      brand,
    );
    const itemId = await importMentionToInbox(
      action.userId,
      mention,
      analysis,
      recommendation.id,
      recommendation.decision,
    );

    if (!itemId) {
      return {
        kind: "held",
        note: "The reply policy does not recommend answering this conversation.",
      };
    }

    if (approvedByHuman) {
      // A human approval is the approval the policy asks for, so the reply
      // goes out through the human path: same claim, same provider call.
      const draft = await generateReply(action.userId, itemId);
      const latest = await prisma.engagementReply.findFirst({
        where: { engagementItemId: itemId },
        orderBy: { version: "desc" },
      });
      if (!latest) {
        return { kind: "held", note: "A reply draft could not be created." };
      }

      await prisma.engagementItem.updateMany({
        where: { id: itemId, status: { notIn: ["REPLIED", "IGNORED"] } },
        data: { status: "APPROVED" },
      });
      await prisma.engagementReply.update({
        where: { id: latest.id },
        data: {
          status: "APPROVED",
          approvalState: "APPROVED",
          approvedAt: new Date(),
        },
      });
      await publishReply(action.userId, itemId, { replyId: latest.id });
      log.info("Agent reply published after approval", {
        actionId: action.id,
        itemId,
        version: draft.version,
      });
    } else {
      if (
        recommendation.decision.autonomyDecision !== "auto_publish" ||
        recommendation.decision.requiresHuman
      ) {
        const reason =
          recommendation.decision.policyReason ??
          "The reply policy wants a human to review this conversation first.";
        return {
          kind: "held",
          note: `${reason} It is waiting in the engagement inbox.`,
        };
      }

      await generateReply(action.userId, itemId);
      await publishReply(action.userId, itemId, {}, { automatic: true });
    }

    const reply = await prisma.engagementReply.findFirst({
      where: { engagementItemId: itemId, status: "PUBLISHED" },
      orderBy: { version: "desc" },
    });

    return {
      kind: "executed",
      detail: {
        platform,
        engagementItemId: itemId,
        externalReplyId: reply?.externalReplyId ?? null,
        url: reply?.externalUrl ?? null,
        publishedAt: reply?.publishedAt?.toISOString() ?? null,
        authorizedBy: approvedByHuman ? "operator" : "autopilot",
      },
    };
  } catch (error) {
    return classifyError(error);
  }
}

/** Writes the outcome back onto the action row. */
async function applyOutcome(
  action: AgentActionRow,
  outcome: Outcome,
  approvedByHuman: boolean,
): Promise<AgentActionRow> {
  const previous = asRecord(action.payload) ?? {};
  const isRetry = outcome.kind === "wait";
  const attempts = attemptsOf(action.payload) + (isRetry ? 1 : 0);
  const exhausted = isRetry && attempts >= MAX_ATTEMPTS;
  const note = outcome.kind === "executed" ? null : outcome.note;

  const payload = toJson({
    ...previous,
    execution: {
      attempts,
      lastAttemptAt: new Date().toISOString(),
      outcome: outcome.kind,
      authorizedBy: approvedByHuman ? "operator" : "autopilot",
      ...(note ? { lastNote: note } : {}),
    },
  });
  const result = toJson(
    outcome.kind === "executed"
      ? { executed: true, ...outcome.detail }
      : { executed: false, note },
  );

  const data = (
    extra: Prisma.AgentActionUpdateManyMutationInput,
  ): Prisma.AgentActionUpdateManyMutationInput => ({ payload, result, ...extra });

  // The operator path keeps the approval on any non-success so the human can
  // read why it did not send. The Autopilot path always documents its own state.
  if (outcome.kind === "executed") {
    return prisma.agentAction.update({
      where: { id: action.id },
      data: data({ status: "EXECUTED", executedAt: new Date() }),
    });
  }

  if (approvedByHuman) {
    return prisma.agentAction.update({
      where: { id: action.id },
      data: data({ status: "APPROVED" }),
    });
  }

  if (outcome.kind === "held") {
    return prisma.agentAction.update({
      where: { id: action.id },
      data: data({
        status: "BLOCKED",
        policyDecision: "blocked",
        policyReason: outcome.note,
      }),
    });
  }

  if (outcome.kind === "failed") {
    return prisma.agentAction.update({
      where: { id: action.id },
      data: data({ status: "FAILED" }),
    });
  }

  if (exhausted) {
    return prisma.agentAction.update({
      where: { id: action.id },
      data: data({
        status: "FAILED",
        policyReason: `Gave up after ${attempts} attempts. ${outcome.note}`,
      }),
    });
  }

  return prisma.agentAction.update({
    where: { id: action.id },
    data: data({
      status: "PROPOSED",
      approvedAt: null,
      policyDecision: "approve",
      policyReason: `Waiting to retry: ${outcome.note}`,
    }),
  });
}

/**
 * Autopilot hand: runs after every analysis. Returns null when the agent is
 * not allowed to act, so callers can stay silent instead of logging noise.
 */
export async function executeEligibleActions(
  userId: string,
  brandId: string,
): Promise<AgentExecutionSummary | null> {
  const summary: AgentExecutionSummary = {
    evaluated: 0,
    executed: 0,
    held: 0,
    retried: 0,
    failed: 0,
  };

  if (!env.AGENT_RUNTIME_ENABLED || env.AGENT_DRY_RUN) return null;

  const agentPolicy = await getOrCreateAgentPolicy(userId);
  if (!agentPolicy.enabled || toAgentMode(agentPolicy.mode) !== "autopilot") {
    return null;
  }
  if (
    agentPolicy.allowedActions.length > 0 &&
    !agentPolicy.allowedActions.includes("reply")
  ) {
    return null;
  }

  const brand = await prisma.brand.findFirst({
    where: { id: brandId, userId },
    select: { autonomyMode: true, user: { select: { timezone: true } } },
  });
  if (!brand || brand.autonomyMode !== "autopilot") return null;
  if (inQuietHours(agentPolicy, brand.user.timezone)) return null;

  const budget = await actionBudget(userId, brandId, agentPolicy);
  if (budget <= 0) return null;

  const candidates = await prisma.agentAction.findMany({
    where: { userId, brandId, status: "PROPOSED", actionType: "reply" },
    orderBy: { createdAt: "asc" },
    take: Math.min(budget, AUTO_BATCH),
    select: { id: true, risk: true },
  });

  for (const candidate of candidates) {
    // Very important work stays a proposal until a human says yes.
    if (HELD_FOR_HUMAN_RISKS.has(candidate.risk)) {
      summary.held += 1;
      continue;
    }

    if (!(await claimAction(candidate.id, "autopilot"))) continue;

    const action = await prisma.agentAction.findUnique({
      where: { id: candidate.id },
    });
    if (!action) continue;

    summary.evaluated += 1;
    const outcome = await runReply(action, false);
    await applyOutcome(action, outcome, false);

    if (outcome.kind === "executed") summary.executed += 1;
    else if (outcome.kind === "held") summary.held += 1;
    else if (outcome.kind === "failed") summary.failed += 1;
    else summary.retried += 1;
  }

  return summary;
}

/** Approval hand: the operator already said yes, so send it. */
export async function executeApprovedAction(
  userId: string,
  actionId: string,
): Promise<AgentActionRow> {
  const action = await prisma.agentAction.findFirst({
    where: { id: actionId, userId },
  });
  if (!action) {
    throw new HttpError(
      404,
      "That agent action no longer exists.",
      "AGENT_ACTION_NOT_FOUND",
    );
  }
  if (action.status !== "APPROVED") return action;

  const outcome = await runReply(action, true);
  return applyOutcome(action, outcome, true);
}
