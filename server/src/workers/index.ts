import { env } from "../config/env";
import { logger } from "../infrastructure/logging/logger";
import { registerWorkerDefinitions } from "../infrastructure/monitoring/worker-monitor";
import { startPublishWorker } from "./posts-publish.worker";
import { startAutopilotWorker } from "./autopilot.worker";
import { startListeningWorker } from "./listening.worker";
import { startAgentWorker } from "../agent/agent.worker";
import { workerJobs } from "./worker.registry";

const log = logger.child({ module: "workers" });

let stopPublishWorker: (() => Promise<void>) | null = null;
let stopAutopilotWorker: (() => Promise<void>) | null = null;
let stopListeningWorker: (() => Promise<void>) | null = null;
let stopAgentWorker: (() => Promise<void>) | null = null;

/**
 * Starts the in-process background workers. The publishing worker polls the
 * durable `PostPublication` queue; it is safe to run more than one API process
 * because claims are atomic and leased. Listening only polls brands that have
 * explicitly opted in.
 */
export function startWorkers(): void {
  void registerWorkerDefinitions().catch((error: unknown) => {
    log.error("Could not register worker definitions", {
      error: error instanceof Error ? error.message : error,
    });
  });

  if (env.PUBLISH_WORKER_ENABLED) {
    stopPublishWorker = startPublishWorker();
    stopAutopilotWorker = startAutopilotWorker();
  }
  if (env.LISTENING_WORKER_ENABLED) stopListeningWorker = startListeningWorker();

  // The continuous agent has its own opt-in switch and does not require the
  // scheduled-post publisher to be enabled.
  if (env.AGENT_RUNTIME_ENABLED) stopAgentWorker = startAgentWorker();

  if (
    !env.PUBLISH_WORKER_ENABLED &&
    !env.LISTENING_WORKER_ENABLED &&
    !env.AGENT_RUNTIME_ENABLED
  ) {
    log.info("Background workers registered but disabled", {
      jobs: workerJobs.map((job) => job.name),
    });
    return;
  }

  log.info("Background workers started", {
    jobs: workerJobs.map((job) => job.name),
  });
}

export async function stopWorkers(): Promise<void> {
  const stops = [
    stopPublishWorker,
    stopAutopilotWorker,
    stopListeningWorker,
    stopAgentWorker,
  ].filter((stop): stop is () => Promise<void> => stop !== null);
  stopPublishWorker = null;
  stopAutopilotWorker = null;
  stopListeningWorker = null;
  stopAgentWorker = null;
  await Promise.all(stops.map((stop) => stop()));
}
