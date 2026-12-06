/**
 * Background jobs Alyph will run. Names are stable queue identifiers.
 *
 * Planned execution: a hosted scheduler/cron calls a worker entry point, or a
 * long-running worker process subscribes to these jobs. No scheduler is
 * started in this scaffold.
 */
export const WORKER_JOBS = [
  "agent.runtime",
  "strategies.weekly",
  "content.recycle",
  "posts.publish",
  "listening.sync",
  "engagement.sync",
  "analytics.refresh",
] as const;

export type WorkerJobName = (typeof WORKER_JOBS)[number];

export type JobHandler = (payload: unknown) => Promise<void>;

export interface WorkerJobDefinition {
  name: WorkerJobName;
  description: string;
  /** Set when the job is implemented. */
  handler?: JobHandler;
}
