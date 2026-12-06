import { runPublishSweep } from "./posts-publish.worker";
import { runAutopilotSweep } from "./autopilot.worker";
import { runEngagementSweep, runListeningSweep } from "./listening.worker";
import { runAgentSweep } from "../agent/agent.runner";
import type { WorkerJobDefinition } from "./worker.types";

/**
 * Operational job catalogue. Entries with handlers call existing sweeps;
 * entries without handlers are visible placeholders and are not runnable.
 * Durable agent/post tasks are persisted separately in PostgreSQL.
 */
export const workerJobs: WorkerJobDefinition[] = [
  {
    name: "agent.runtime",
    description: "Observe connected accounts, analyze signals and propose useful actions.",
    handler: async () => {
      await runAgentSweep();
    },
  },
  {
    name: "strategies.weekly",
    description: "Generate next week's strategy for every active brand.",
    handler: async () => {
      await runAutopilotSweep();
    },
  },
  {
    name: "content.recycle",
    description: "Select reusable library assets for upcoming strategy slots.",
  },
  {
    name: "posts.publish",
    description: "Publish due posts through the platform registry.",
    handler: async () => {
      await runPublishSweep();
    },
  },
  {
    name: "listening.sync",
    description: "Pull new brand mentions from connected platforms.",
    handler: async () => {
      await runListeningSweep();
    },
  },
  {
    name: "engagement.sync",
    description: "Refresh comments, mentions and DMs awaiting a response.",
    handler: async () => {
      await runEngagementSweep();
    },
  },
  {
    name: "analytics.refresh",
    description: "Refresh per-post and per-account performance metrics.",
  },
];
