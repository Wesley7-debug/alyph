import { env } from "../config/env";
import { prisma } from "../infrastructure/database/prisma";
import { logger } from "../infrastructure/logging/logger";
import {
  markWorkerStopped,
  runMonitoredJob,
} from "../infrastructure/monitoring/worker-monitor";
import { runListeningForBrand } from "../features/core/listening/listening.service";
import { syncEngagement } from "../features/core/engagement/engagement.service";

const log = logger.child({ module: "listening-worker" });

export interface ListeningSweepResult {
  brands: number;
  synced: number;
  skipped: number;
  created: number;
  analyzed: number;
  failed: number;
}

function isDue(lastSync: Date | null): boolean {
  if (!lastSync) return true;
  return (
    Date.now() - lastSync.getTime() >= env.LISTENING_WORKER_INTERVAL_MS * 0.9
  );
}

/**
 * Runs social listening for opted-in brands. Listening is never started for a
 * brand until the business turns it on. Once on, this sweep keeps polling and
 * lets the engagement policy auto-reply to safe, relevant conversations.
 */
export async function runListeningSweep(): Promise<ListeningSweepResult> {
  return runMonitoredJob(
    "social.listening",
    "listening-sweep",
    async () => {
  const policies = await prisma.engagementPolicy.findMany({
    where: { listeningEnabled: true },
    select: {
      userId: true,
      brandId: true,
      lastListeningSyncAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const agentManaged = env.AGENT_RUNTIME_ENABLED
    ? new Set(
        (
          await prisma.agentPolicy.findMany({
            where: {
              enabled: true,
              brandId: { in: policies.map((policy) => policy.brandId) },
            },
            select: { brandId: true },
          })
        ).map((policy) => policy.brandId),
      )
    : new Set<string>();

  const result: ListeningSweepResult = {
    brands: policies.length,
    synced: 0,
    skipped: 0,
    created: 0,
    analyzed: 0,
    failed: 0,
  };

  for (const policy of policies) {
    try {
      // Agent-enabled brands use the durable, leased discovery task instead
      // of being polled a second time by this legacy interval worker.
      if (agentManaged.has(policy.brandId)) {
        result.skipped += 1;
        continue;
      }
      if (!isDue(policy.lastListeningSyncAt)) {
        result.skipped += 1;
        continue;
      }

      const inFlight = await prisma.listeningSyncRun.findFirst({
        where: {
          userId: policy.userId,
          brandId: policy.brandId,
          status: "RUNNING",
          startedAt: { gte: new Date(Date.now() - 10 * 60_000) },
        },
        select: { id: true },
      });

      if (inFlight) {
        result.skipped += 1;
        continue;
      }

      const synced = await runListeningForBrand(
        policy.userId,
        policy.brandId,
        5,
      );

      if (!synced) {
        result.skipped += 1;
        continue;
      }

      result.synced += 1;
      result.created += synced.created;
      result.analyzed += synced.analyzed;
    } catch (error) {
      result.failed += 1;
      log.error("Listening sweep failed for brand", {
        brandId: policy.brandId,
        userId: policy.userId,
        error: error instanceof Error ? error.message : error,
      });
    }
  }

  return result;
    },
    {
      classify: (result) => ({
        status: result.failed > 0 ? "DEGRADED" : "HEALTHY",
        error:
          result.failed > 0
            ? `${result.failed} brand(s) failed during the listening sweep.`
            : undefined,
        metadata: { ...result },
      }),
      emitEvent: false,
    },
  );
}

export interface EngagementSweepResult {
  brands: number;
  synced: number;
  imported: number;
  failed: number;
}

/** Imports already-analyzed actionable conversations into the inbox. */
export async function runEngagementSweep(): Promise<EngagementSweepResult> {
  return runMonitoredJob(
    "social.engagement",
    "engagement-sweep",
    async () => {
  const policies = await prisma.engagementPolicy.findMany({
    where: { listeningEnabled: true },
    select: { userId: true, brandId: true },
    orderBy: { createdAt: "asc" },
  });

  const result: EngagementSweepResult = {
    brands: policies.length,
    synced: 0,
    imported: 0,
    failed: 0,
  };

  for (const policy of policies) {
    try {
      const synced = await syncEngagement(policy.userId, {
        brandId: policy.brandId,
        limit: 10,
      });
      result.synced += 1;
      result.imported += synced.created;
    } catch (error) {
      result.failed += 1;
      log.warn("Engagement sweep failed for brand", {
        brandId: policy.brandId,
        userId: policy.userId,
        error: error instanceof Error ? error.message : error,
      });
    }
  }

  return result;
    },
    {
      classify: (result) => ({
        status: result.failed > 0 ? "DEGRADED" : "HEALTHY",
        error:
          result.failed > 0
            ? `${result.failed} brand(s) failed during the engagement sweep.`
            : undefined,
        metadata: { ...result },
      }),
      emitEvent: false,
    },
  );
}

export function startListeningWorker(): () => Promise<void> {
  let stopped = false;
  let running: Promise<void> | null = null;

  const sweep = (): void => {
    if (stopped || running) return;

    running = (async () => {
      try {
        const result = await runListeningSweep();
        if (result.synced > 0 || result.failed > 0) {
          log.info("Listening sweep completed", { ...result });
        }
      } catch (error) {
        log.error("Listening sweep failed", { error });
      } finally {
        running = null;
      }
    })();
  };

  const timer = setInterval(sweep, env.LISTENING_WORKER_INTERVAL_MS);
  timer.unref();
  sweep();

  log.info("Listening worker started", {
    intervalMs: env.LISTENING_WORKER_INTERVAL_MS,
  });

  return async () => {
    stopped = true;
    clearInterval(timer);
    if (running) await running;

    try {
      await markWorkerStopped("social.listening");
    } catch (error) {
      log.warn("Could not mark listening worker stopped", { error });
    }

    log.info("Listening worker stopped");
  };
}
