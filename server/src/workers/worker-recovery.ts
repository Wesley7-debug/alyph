import type { Prisma } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../infrastructure/database/prisma";
import { logger } from "../infrastructure/logging/logger";
import {
  WORKER_DEFINITIONS,
  ensureWorkerDefinitionsExist,
} from "../infrastructure/monitoring/worker-monitor";
import { restartWorkers } from "./index";

const log = logger.child({ module: "worker-recovery" });

/**
 * Only the loops that must heartbeat on their own interval are recovery
 * candidates. Licensed task rows (agent.observe/discover/analyze) legitimately
 * go quiet when there is no work, so a stale task heartbeat alone must not
 * restart the process.
 */
const RECOVERABLE_WORKER_KEYS = new Set([
  "posts.publish",
  "strategies.autopilot",
  "social.listening",
  "agent.runtime",
]);

/** Gives boot-time registration time to write fresh heartbeat rows. */
const STARTUP_GRACE_MS = 60_000;
const PROCESS_STARTED_AT = Date.now();

interface StalledWorker {
  key: string;
  name: string;
  reason: string;
}

function formatDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1_000));

  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3_600) return `${Math.round(seconds / 60)}m`;

  return `${Math.round(seconds / 3_600)}h`;
}

/**
 * Finds enabled interval loops that stopped proving they run: a stopped row, a
 * missing row, or no heartbeat far past three expected intervals while no job
 * is currently in flight.
 */
async function findStalledWorkers(now: Date): Promise<StalledWorker[]> {
  await ensureWorkerDefinitionsExist();

  const definitions = WORKER_DEFINITIONS.filter(
    (definition) =>
      definition.enabled && RECOVERABLE_WORKER_KEYS.has(definition.key),
  );

  if (definitions.length === 0) return [];

  const rows = await prisma.workerHeartbeat.findMany({
    where: { workerKey: { in: definitions.map((item) => item.key) } },
  });
  const rowsByKey = new Map(rows.map((row) => [row.workerKey, row]));
  const stalled: StalledWorker[] = [];

  for (const definition of definitions) {
    const row = rowsByKey.get(definition.key);
    const entry = {
      key: definition.key,
      name: definition.name,
    };

    if (!row) {
      stalled.push({
        ...entry,
        reason: "No heartbeat row exists for this enabled worker.",
      });
      continue;
    }

    if (row.status === "STOPPED") {
      stalled.push({
        ...entry,
        reason: row.statusReason ?? "Worker is stopped.",
      });
      continue;
    }

    // A long-running job is evidence the loop is alive; queue leases handle
    // the ambiguous case instead of restarting underneath an active call.
    if (row.currentJob) continue;

    const stalledAfterMs = definition.expectedIntervalMs * 3;
    const lastActivityAt =
      row.lastHeartbeatAt ?? row.startedAt ?? row.stoppedAt ?? null;

    if (lastActivityAt) {
      const ageMs = now.getTime() - lastActivityAt.getTime();

      if (ageMs > stalledAfterMs) {
        stalled.push({
          ...entry,
          reason: `No heartbeat for ${formatDuration(ageMs)}; expected every ${formatDuration(
            definition.expectedIntervalMs,
          )}.`,
        });
      }

      continue;
    }

    const pendingAgeMs = row.oldestPendingAt
      ? now.getTime() - row.oldestPendingAt.getTime()
      : null;

    if (
      row.pendingJobs > 0 &&
      pendingAgeMs !== null &&
      pendingAgeMs > stalledAfterMs
    ) {
      stalled.push({
        ...entry,
        reason: `${row.pendingJobs} queued job(s) with no heartbeat.`,
      });
    }
  }

  return stalled;
}

async function lastRestartAt(): Promise<Date | null> {
  const event = await prisma.monitoringEvent.findFirst({
    where: { type: "WORKER_RESTART" },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });

  return event?.createdAt ?? null;
}

/**
 * Keep-alive recovery: verify the in-process loops, and if one proves stalled,
 * restart all loops once per keep-alive interval. The cooldown is stored as a
 * monitoring event so a process restart cannot bypass it.
 */
export async function recoverStalledWorkers(source: string): Promise<void> {
  if (Date.now() - PROCESS_STARTED_AT < STARTUP_GRACE_MS) return;

  const now = new Date();
  const stalled = await findStalledWorkers(now);

  if (stalled.length === 0) return;

  const previousRestartAt = await lastRestartAt();

  if (
    previousRestartAt &&
    now.getTime() - previousRestartAt.getTime() < env.KEEP_ALIVE_INTERVAL_MS
  ) {
    log.warn("Stalled workers detected; restart deferred by cooldown", {
      source,
      workers: stalled,
    });
    return;
  }

  log.warn("Stalled workers detected; restarting background workers", {
    source,
    workers: stalled,
  });

  await prisma.monitoringEvent
    .create({
      data: {
        type: "WORKER_RESTART",
        severity: "warning",
        workerKey: null,
        message: `Restarting background workers: ${stalled
          .map((item) => item.name)
          .join(", ")} appear stalled.`,
        metadata: {
          source,
          workers: stalled,
        } as unknown as Prisma.InputJsonValue,
      },
    })
    .catch((error: unknown) => {
      log.warn("Could not record worker restart event", {
        error: error instanceof Error ? error.message : error,
      });
    });

  await restartWorkers(
    `${source} found ${stalled.length} stalled worker(s): ${stalled
      .map((item) => item.key)
      .join(", ")}`,
  );
}
