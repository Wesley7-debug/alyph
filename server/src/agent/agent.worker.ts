import { env } from "../config/env";
import { logger } from "../infrastructure/logging/logger";
import { markWorkerStopped } from "../infrastructure/monitoring/worker-monitor";
import { runAgentSweep } from "./agent.runner";

const log = logger.child({ module: "agent-worker" });

/**
 * Runs the agent loop on an interval. It is safe to run in more than one API
 * process because tasks are claimed with a database lease and a per-brand
 * advisory lock. The worker is only started when AGENT_RUNTIME_ENABLED is true.
 */
export function startAgentWorker(): () => Promise<void> {
  let stopped = false;
  let running: Promise<void> | null = null;

  const sweep = (): void => {
    if (stopped || running) return;

    running = (async () => {
      try {
        await runAgentSweep();
      } catch (error) {
        log.error("Agent sweep failed", { error });
      } finally {
        running = null;
      }
    })();
  };

  const timer = setInterval(sweep, env.AGENT_WORKER_INTERVAL_MS);
  timer.unref();
  sweep();

  log.info("Agent worker started", {
    intervalMs: env.AGENT_WORKER_INTERVAL_MS,
    batchSize: env.AGENT_TASK_BATCH_SIZE,
    dryRun: env.AGENT_DRY_RUN,
  });

  return async () => {
    stopped = true;
    clearInterval(timer);
    if (running) await running;

    await Promise.all(
      [
        "agent.runtime",
        "agent.observe",
        "agent.discover",
        "agent.analyze",
      ].map(async (workerKey) => {
        try {
          await markWorkerStopped(workerKey);
        } catch (error) {
          log.warn("Could not mark agent worker stopped", {
            workerKey,
            error,
          });
        }
      }),
    );

    log.info("Agent worker stopped");
  };
}
