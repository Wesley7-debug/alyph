import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import type { AgentTask, Prisma } from "@prisma/client";
import { prisma } from "../infrastructure/database/prisma";
import { logger } from "../infrastructure/logging/logger";
import {
  AGENT_LEASE_MS,
  AGENT_RETRY_BASE_MS,
  AGENT_RETRY_MAX_MS,
  type AgentTaskKind,
} from "./agent.types";

const log = logger.child({ module: "agent-tasks" });

export const AGENT_WORKER_ID = `${hostname()}:${process.pid}:${randomUUID()}`;

export interface EnqueueAgentTaskInput {
  userId: string;
  brandId: string;
  kind: AgentTaskKind | string;
  /** Stable key; re-enqueuing the same unit of work is a no-op. */
  dedupeKey: string;
  priority?: number;
  runAfter?: Date;
  payload?: Record<string, unknown>;
  maxAttempts?: number;
}

/**
 * Adds a task to the durable queue. `dedupeKey` makes scheduling idempotent:
 * the scheduler may run every minute, but a task is only created once per
 * interval bucket.
 */
export async function enqueueAgentTask(
  input: EnqueueAgentTaskInput,
): Promise<AgentTask> {
  return prisma.agentTask.upsert({
    where: { dedupeKey: input.dedupeKey },
    create: {
      userId: input.userId,
      brandId: input.brandId,
      kind: input.kind,
      dedupeKey: input.dedupeKey,
      concurrencyKey: input.brandId,
      priority: input.priority ?? 0,
      runAfter: input.runAfter ?? new Date(),
      payload: input.payload as Prisma.InputJsonValue | undefined,
      maxAttempts: input.maxAttempts ?? 3,
    },
    update: {},
  });
}

export async function hasActiveTask(
  brandId: string,
  kind: string,
): Promise<boolean> {
  const active = await prisma.agentTask.findFirst({
    where: {
      brandId,
      kind,
      status: { in: ["PENDING", "LEASED"] },
    },
    select: { id: true },
  });

  return active !== null;
}

/**
 * Returns tasks whose worker died or overran its lease. Exhausted tasks fail
 * permanently instead of looping forever.
 */
export async function recoverExpiredLeases(
  now: Date = new Date(),
): Promise<number> {
  const expired = await prisma.agentTask.findMany({
    where: {
      status: "LEASED",
      leaseExpiresAt: { lt: now },
    },
    select: { id: true, attempts: true, maxAttempts: true },
  });

  let recovered = 0;

  for (const task of expired) {
    const exhausted = task.attempts >= task.maxAttempts;
    const updated = await prisma.agentTask.updateMany({
      where: {
        id: task.id,
        status: "LEASED",
        leaseExpiresAt: { lt: now },
      },
      data: exhausted
        ? {
            status: "FAILED",
            leaseOwner: null,
            leaseExpiresAt: null,
            finishedAt: now,
            lastError:
              "The worker lease expired after the final attempt. The task will not retry.",
          }
        : {
            status: "PENDING",
            leaseOwner: null,
            leaseExpiresAt: null,
            runAfter: now,
            lastError:
              "The worker lease expired. The task was returned to the queue.",
          },
    });

    if (updated.count > 0) {
      recovered += updated.count;
      log.warn("Recovered an expired agent task lease", {
        taskId: task.id,
        exhausted,
      });
    }
  }

  return recovered;
}

/**
 * Claims one task inside a transaction holding a PostgreSQL advisory lock for
 * the brand. That serialises agent work per brand across API processes without
 * introducing Redis or another queue.
 */
async function claimOne(
  taskId: string,
  concurrencyKey: string,
  now: Date,
): Promise<AgentTask | null> {
  return prisma.$transaction(
    async (tx) => {
      const locks = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(hashtext(${concurrencyKey})::bigint) AS "locked"
      `;

      if (!locks[0]?.locked) return null;

      const active = await tx.agentTask.count({
        where: {
          concurrencyKey,
          status: "LEASED",
          id: { not: taskId },
          leaseExpiresAt: { gt: now },
        },
      });

      if (active > 0) return null;

      const updated = await tx.agentTask.updateMany({
        where: {
          id: taskId,
          status: "PENDING",
          runAfter: { lte: now },
        },
        data: {
          status: "LEASED",
          leaseOwner: AGENT_WORKER_ID,
          leaseExpiresAt: new Date(now.getTime() + AGENT_LEASE_MS),
          startedAt: now,
          attempts: { increment: 1 },
          lastError: null,
        },
      });

      if (updated.count === 0) return null;

      return tx.agentTask.findUnique({ where: { id: taskId } });
    },
    { maxWait: 5_000, timeout: 15_000 },
  );
}

export async function claimAgentTasks(
  limit: number,
  now: Date = new Date(),
): Promise<AgentTask[]> {
  await recoverExpiredLeases(now);

  const candidates = await prisma.agentTask.findMany({
    where: {
      status: "PENDING",
      runAfter: { lte: now },
    },
    orderBy: [{ priority: "desc" }, { runAfter: "asc" }, { createdAt: "asc" }],
    take: Math.max(limit * 4, limit),
  });

  const claimed: AgentTask[] = [];

  for (const candidate of candidates) {
    if (claimed.length >= limit) break;

    if (candidate.attempts >= candidate.maxAttempts) {
      await prisma.agentTask.updateMany({
        where: { id: candidate.id, status: "PENDING" },
        data: {
          status: "FAILED",
          finishedAt: now,
          lastError: "This task used all of its attempts.",
        },
      });
      continue;
    }

    const task = await claimOne(candidate.id, candidate.concurrencyKey, now);
    if (task) claimed.push(task);
  }

  return claimed;
}

export async function completeAgentTask(
  taskId: string,
  result: Record<string, unknown>,
): Promise<void> {
  await prisma.agentTask.updateMany({
    where: { id: taskId, status: "LEASED" },
    data: {
      status: "SUCCEEDED",
      result: result as Prisma.InputJsonValue,
      leaseOwner: null,
      leaseExpiresAt: null,
      finishedAt: new Date(),
      lastError: null,
    },
  });
}

export async function failAgentTask(
  taskId: string,
  message: string,
): Promise<{ retrying: boolean }> {
  const task = await prisma.agentTask.findUnique({
    where: { id: taskId },
    select: { attempts: true, maxAttempts: true },
  });

  if (!task) return { retrying: false };

  const now = new Date();
  const retrying = task.attempts < task.maxAttempts;
  const delay = Math.min(
    AGENT_RETRY_BASE_MS * 2 ** Math.max(task.attempts - 1, 0),
    AGENT_RETRY_MAX_MS,
  );
  const error = message.slice(0, 2_000);

  await prisma.agentTask.updateMany({
    where: { id: taskId, status: "LEASED" },
    data: retrying
      ? {
          status: "PENDING",
          runAfter: new Date(now.getTime() + delay),
          leaseOwner: null,
          leaseExpiresAt: null,
          finishedAt: null,
          lastError: error,
        }
      : {
          status: "FAILED",
          leaseOwner: null,
          leaseExpiresAt: null,
          finishedAt: now,
          lastError: error,
        },
  });

  return { retrying };
}
