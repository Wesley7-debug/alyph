import type { Platform } from "@alyph/shared";
import { logger } from "../infrastructure/logging/logger";
import { prisma } from "../infrastructure/database/prisma";
import { nextMondayDateKey } from "../infrastructure/time/timezone";
import { supportedStrategyPlatforms } from "../features/core/strategies/intelligence/platform-intelligence";
import { listSocialAccounts } from "../features/social-accounts/social-accounts.service";
import {
  approveStrategy,
  generateStrategy,
  listStrategies,
  planStrategy,
} from "../features/core/strategies/strategies.service";
import { env } from "../config/env";
import {
  markWorkerStopped,
  runMonitoredJob,
} from "../infrastructure/monitoring/worker-monitor";

const log = logger.child({ module: "autopilot-worker" });

export interface AutopilotSweepResult {
  accounts: number;
  generated: number;
  planned: number;
  skipped: number;
  failed: number;
}

export async function runAutopilotSweep(): Promise<AutopilotSweepResult> {
  return runMonitoredJob(
    "strategies.autopilot",
    "autopilot-sweep",
    async () => {
  const brands = await prisma.brand.findMany({
    where: { autonomyMode: "autopilot" },
    select: {
      id: true,
      userId: true,
      user: { select: { timezone: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const result: AutopilotSweepResult = {
    accounts: brands.length,
    generated: 0,
    planned: 0,
    skipped: 0,
    failed: 0,
  };
  const supported = new Set(supportedStrategyPlatforms());

  for (const brand of brands) {
    try {
      const accounts = await listSocialAccounts(brand.userId);
      const platforms = [
        ...new Set(
          accounts
            .filter((account) => account.canPublish && supported.has(account.platform))
            .map((account) => account.platform),
        ),
      ] as Platform[];

      if (platforms.length === 0) {
        result.skipped += 1;
        continue;
      }

      const weekOf = nextMondayDateKey(brand.user.timezone);
      let strategy = (await listStrategies(brand.userId, { weekOf, limit: 1 }))[0];

      if (!strategy) {
        strategy = await generateStrategy(brand.userId, {
          weekOf,
          platforms,
          postsPerWeek: 5,
        });
        result.generated += 1;
      }

      const stillAutonomous = await prisma.brand.findFirst({
        where: {
          id: brand.id,
          userId: brand.userId,
          autonomyMode: "autopilot",
        },
        select: { id: true },
      });
      if (!stillAutonomous) {
        result.skipped += 1;
        continue;
      }

      if (strategy.status === "PROPOSED") {
        const approved = await approveStrategy(brand.userId, strategy.id);
        if (approved.planning.created > 0) result.planned += approved.planning.created;
      } else if (strategy.status === "APPROVED" || strategy.status === "PLANNED") {
        const planned = await planStrategy(brand.userId, strategy.id);
        if (planned.created > 0) result.planned += planned.created;
      } else {
        result.skipped += 1;
      }
    } catch (error) {
      result.failed += 1;
      log.error("Autopilot could not prepare the next week's posts", {
        brandId: brand.id,
        userId: brand.userId,
        error,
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
            ? `${result.failed} brand(s) failed during the autopilot sweep.`
            : undefined,
        metadata: { ...result },
      }),
      emitEvent: false,
    },
  );
}

export function startAutopilotWorker(): () => Promise<void> {
  let stopped = false;
  let running: Promise<void> | null = null;

  const sweep = (): void => {
    if (stopped || running) return;

    running = (async () => {
      try {
        const result = await runAutopilotSweep();
        if (result.generated > 0 || result.planned > 0 || result.failed > 0) {
          log.info("Autopilot sweep completed", { ...result });
        }
      } catch (error) {
        log.error("Autopilot sweep failed", { error });
      } finally {
        running = null;
      }
    })();
  };

  const timer = setInterval(sweep, env.AUTONOMY_WORKER_INTERVAL_MS);
  timer.unref();
  sweep();

  log.info("Autopilot worker started", {
    intervalMs: env.AUTONOMY_WORKER_INTERVAL_MS,
  });

  return async () => {
    stopped = true;
    clearInterval(timer);
    if (running) await running;

    try {
      await markWorkerStopped("strategies.autopilot");
    } catch (error) {
      log.warn("Could not mark autopilot worker stopped", { error });
    }

    log.info("Autopilot worker stopped");
  };
}
