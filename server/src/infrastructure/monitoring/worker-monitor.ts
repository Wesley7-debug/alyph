import type { Prisma } from "@prisma/client";
import type { MonitoringStatus } from "@alyph/shared";
import { env } from "../../config/env";
import { prisma } from "../database/prisma";
import { logger } from "../logging/logger";

const log = logger.child({ module: "worker-monitor" });

/** A worker is failed after this many consecutive failed jobs. */
const FAILED_AFTER_FAILURES = 5;
/** Emit a routine heartbeat event at most this often. */
const HEARTBEAT_EVENT_INTERVAL_MS = 30 * 60_000;

export type WorkerKind = "interval" | "queue" | "task" | "job";

export interface WorkerDefinition {
  key: string;
  name: string;
  description: string;
  kind: WorkerKind;
  expectedIntervalMs: number;
  enabled: boolean;
  /** Agent task kind or queue name used to calculate pending work. */
  queueKind?: string;
  /** Human-readable reason shown when a worker is intentionally stopped. */
  disabledReason?: string;
}

/**
 * The complete catalogue of logical workers. These are not separate processes:
 * publishing/autopilot/listening/agent all run inside the API process, and the
 * agent task kinds are leased rows in the same PostgreSQL queue.
 *
 * Keeping the definitions here (rather than importing every worker module)
 * avoids circular dependencies and lets the admin panel show disabled or
 * not-yet-implemented jobs honestly.
 */
export const WORKER_DEFINITIONS: WorkerDefinition[] = [
  {
    key: "posts.publish",
    name: "Scheduled publishing & durable queue",
    description:
      "Polls due PostPublication rows, claims them with a lease and calls the platform provider.",
    kind: "queue",
    expectedIntervalMs: env.PUBLISH_WORKER_INTERVAL_MS,
    enabled: env.PUBLISH_WORKER_ENABLED,
    queueKind: "posts.publish",
  },
  {
    key: "strategies.autopilot",
    name: "Autopilot strategy worker",
    description:
      "Generates, approves and plans next week's strategy for brands in autopilot mode.",
    kind: "interval",
    expectedIntervalMs: env.AUTONOMY_WORKER_INTERVAL_MS,
    enabled: env.PUBLISH_WORKER_ENABLED,
  },
  {
    key: "social.listening",
    name: "Social listening worker",
    description:
      "Polls opted-in brands for new mentions and runs the configured engagement policy.",
    kind: "interval",
    expectedIntervalMs: env.LISTENING_WORKER_INTERVAL_MS,
    enabled: env.LISTENING_WORKER_ENABLED,
  },
  {
    key: "agent.runtime",
    name: "Autonomous AI agent worker",
    description:
      "Schedules and claims durable observe, discover and analyze tasks for enabled brands.",
    kind: "interval",
    expectedIntervalMs: env.AGENT_WORKER_INTERVAL_MS,
    enabled: env.AGENT_RUNTIME_ENABLED,
  },
  {
    key: "agent.observe",
    name: "Observation worker",
    description:
      "Observes connected accounts, captures post/account metrics and records new signals.",
    kind: "task",
    expectedIntervalMs: Math.max(15 * 60_000, env.AGENT_WORKER_INTERVAL_MS * 3),
    enabled: env.AGENT_RUNTIME_ENABLED,
    queueKind: "agent.observe",
  },
  {
    key: "agent.discover",
    name: "Research worker",
    description:
      "Searches opted-in keywords, stores conversations and hands safe replies to the engagement policy.",
    kind: "task",
    expectedIntervalMs: Math.max(
      30 * 60_000,
      env.LISTENING_WORKER_INTERVAL_MS * 2,
    ),
    enabled: env.AGENT_RUNTIME_ENABLED,
    queueKind: "agent.discover",
  },
  {
    key: "agent.analyze",
    name: "Content analysis worker",
    description:
      "Analyzes observations, creates proposals and writes performance snapshots and memory.",
    kind: "task",
    expectedIntervalMs: 6 * 60 * 60_000,
    enabled: env.AGENT_RUNTIME_ENABLED,
    queueKind: "agent.analyze",
  },
  {
    key: "social.engagement",
    name: "Engagement sync worker",
    description:
      "Imports already-analyzed actionable conversations into the engagement inbox.",
    kind: "job",
    expectedIntervalMs: env.LISTENING_WORKER_INTERVAL_MS,
    enabled: false,
    disabledReason:
      "Implemented as a sweep but not scheduled by the current worker loop.",
  },
  {
    key: "content.recycle",
    name: "Content recycling worker",
    description:
      "Selects reusable library assets for upcoming strategy slots.",
    kind: "job",
    expectedIntervalMs: 24 * 60 * 60_000,
    enabled: false,
    disabledReason: "Not implemented yet.",
  },
  {
    key: "analytics.refresh",
    name: "Analytics refresh worker",
    description: "Refreshes per-post and per-account performance metrics.",
    kind: "job",
    expectedIntervalMs: 24 * 60 * 60_000,
    enabled: false,
    disabledReason: "Not implemented yet.",
  },
];

const lastHeartbeatEventAt = new Map<string, number>();

function definitionFor(workerKey: string): WorkerDefinition {
  return (
    WORKER_DEFINITIONS.find((definition) => definition.key === workerKey) ?? {
      key: workerKey,
      name: workerKey,
      description: "Worker registered at runtime.",
      kind: "job",
      expectedIntervalMs: 15 * 60_000,
      enabled: true,
    }
  );
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === "string" ? error : "Unknown worker error.";
}

function jsonValue(
  value: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  return value as Prisma.InputJsonValue | undefined;
}

async function createEvent(input: {
  type: string;
  severity: "info" | "warning" | "error";
  workerKey?: string | null;
  message: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.monitoringEvent.create({
      data: {
        type: input.type,
        severity: input.severity,
        workerKey: input.workerKey ?? null,
        message: input.message.slice(0, 2_000),
        metadata: jsonValue(input.metadata),
      },
    });
  } catch (error) {
    log.warn("Could not write monitoring event", {
      type: input.type,
      workerKey: input.workerKey,
      error: messageOf(error),
    });
  }
}

async function ensureWorkerRow(workerKey: string) {
  const definition = definitionFor(workerKey);

  return prisma.workerHeartbeat.upsert({
    where: { workerKey },
    create: {
      workerKey,
      name: definition.name,
      description: definition.description,
      kind: definition.kind,
      status: definition.enabled ? "UNKNOWN" : "STOPPED",
      statusReason: definition.enabled
        ? "Waiting for the first heartbeat."
        : definition.disabledReason ?? "Disabled by configuration.",
      enabled: definition.enabled,
      expectedIntervalMs: definition.expectedIntervalMs,
      stoppedAt: definition.enabled ? null : new Date(),
    },
    update: {
      name: definition.name,
      description: definition.description,
      kind: definition.kind,
      expectedIntervalMs: definition.expectedIntervalMs,
      enabled: definition.enabled,
    },
  });
}

/**
 * Creates rows for any worker definition that has never been registered. Unlike
 * `registerWorkerDefinitions`, this does not reset an intentionally stopped row.
 */
export async function ensureWorkerDefinitionsExist(): Promise<void> {
  const existing = await prisma.workerHeartbeat.findMany({
    select: { workerKey: true },
  });
  const existingKeys = new Set(existing.map((row) => row.workerKey));
  const now = new Date();

  for (const definition of WORKER_DEFINITIONS) {
    if (existingKeys.has(definition.key)) continue;

    await prisma.workerHeartbeat.create({
      data: {
        workerKey: definition.key,
        name: definition.name,
        description: definition.description,
        kind: definition.kind,
        status: definition.enabled ? "UNKNOWN" : "STOPPED",
        statusReason: definition.enabled
          ? "Waiting for the first heartbeat."
          : definition.disabledReason ?? "Disabled by configuration.",
        enabled: definition.enabled,
        expectedIntervalMs: definition.expectedIntervalMs,
        stoppedAt: definition.enabled ? null : now,
      },
    });
  }
}

/**
 * Creates or refreshes the durable rows for every known worker. Called once at
 * startup so disabled workers are visible even though they never heartbeat.
 */
export async function registerWorkerDefinitions(): Promise<void> {
  const now = new Date();

  for (const definition of WORKER_DEFINITIONS) {
    const existing = await prisma.workerHeartbeat.findUnique({
      where: { workerKey: definition.key },
    });

    if (!existing) {
      await prisma.workerHeartbeat.create({
        data: {
          workerKey: definition.key,
          name: definition.name,
          description: definition.description,
          kind: definition.kind,
          status: definition.enabled ? "UNKNOWN" : "STOPPED",
          statusReason: definition.enabled
            ? "Waiting for the first heartbeat."
            : definition.disabledReason ?? "Disabled by configuration.",
          enabled: definition.enabled,
          expectedIntervalMs: definition.expectedIntervalMs,
          stoppedAt: definition.enabled ? null : now,
        },
      });
      continue;
    }

    const wasStopped = existing.status === "STOPPED";

    await prisma.workerHeartbeat.update({
      where: { workerKey: definition.key },
      data: {
        name: definition.name,
        description: definition.description,
        kind: definition.kind,
        expectedIntervalMs: definition.expectedIntervalMs,
        enabled: definition.enabled,
        ...(definition.enabled
          ? wasStopped
            ? {
                status: "UNKNOWN",
                statusReason: "Waiting for the first heartbeat.",
                stoppedAt: null,
                currentJob: null,
              }
            : {}
          : {
              status: "STOPPED",
              statusReason:
                definition.disabledReason ?? "Disabled by configuration.",
              stoppedAt: existing.stoppedAt ?? now,
              currentJob: null,
            }),
      },
    });
  }
}

export async function markWorkerStarted(workerKey: string): Promise<void> {
  const definition = definitionFor(workerKey);
  await ensureWorkerRow(workerKey);

  const now = new Date();

  await prisma.workerHeartbeat.update({
    where: { workerKey },
    data: {
      status: "UNKNOWN",
      statusReason: "Worker started; waiting for the first heartbeat.",
      startedAt: now,
      stoppedAt: null,
      currentJob: null,
    },
  });

  await createEvent({
    type: "WORKER_STARTED",
    severity: "info",
    workerKey,
    message: `${definition.name} started.`,
  });
}

export async function markWorkerStopped(workerKey: string): Promise<void> {
  const definition = definitionFor(workerKey);
  await ensureWorkerRow(workerKey);

  const now = new Date();

  await prisma.workerHeartbeat.update({
    where: { workerKey },
    data: {
      status: "STOPPED",
      statusReason: "Worker stopped.",
      stoppedAt: now,
      currentJob: null,
    },
  });

  await createEvent({
    type: "WORKER_STOPPED",
    severity: "info",
    workerKey,
    message: `${definition.name} stopped.`,
  });
}

export async function recordJobStarted(
  workerKey: string,
  jobName: string,
  currentJob?: string,
): Promise<void> {
  const row = await ensureWorkerRow(workerKey);
  const now = new Date();

  await prisma.workerHeartbeat.update({
    where: { workerKey },
    data: {
      lastHeartbeatAt: now,
      lastExecutionAt: now,
      lastJobName: jobName,
      currentJob: currentJob ?? jobName,
      startedAt: row.startedAt ?? now,
      stoppedAt: null,
      ...(row.status === "STOPPED"
        ? {
            status: "UNKNOWN",
            statusReason: "Job started; waiting for the result.",
          }
        : {}),
    },
  });
}

export async function recordJobSucceeded(
  workerKey: string,
  jobName: string,
  durationMs: number,
  options: {
    status?: "HEALTHY" | "DEGRADED";
    error?: string;
    metadata?: Record<string, unknown>;
    emitEvent?: boolean;
  } = {},
): Promise<void> {
  const definition = definitionFor(workerKey);
  const row = await ensureWorkerRow(workerKey);
  const now = new Date();
  const totalRuns = row.totalRuns + 1;
  const safeDuration = Math.max(0, Math.round(durationMs));
  const averageDurationMs =
    row.averageDurationMs === null
      ? safeDuration
      : Math.round(
          (row.averageDurationMs * row.totalRuns + safeDuration) / totalRuns,
        );
  const status = options.status ?? "HEALTHY";
  const recovered =
    (row.status === "FAILED" || row.status === "DEGRADED") &&
    status === "HEALTHY";

  await prisma.workerHeartbeat.update({
    where: { workerKey },
    data: {
      status,
      statusReason:
        status === "HEALTHY"
          ? `Last ${jobName} completed successfully.`
          : options.error ?? `Last ${jobName} completed with warnings.`,
      lastHeartbeatAt: now,
      lastExecutionAt: now,
      lastSuccessAt: now,
      lastJobName: jobName,
      currentJob: null,
      lastError: options.error ?? null,
      consecutiveFailures: 0,
      totalRuns,
      averageDurationMs,
      startedAt: row.startedAt ?? now,
      stoppedAt: null,
    },
  });

  const lastEventAt = lastHeartbeatEventAt.get(workerKey) ?? 0;
  const heartbeatDue = now.getTime() - lastEventAt >= HEARTBEAT_EVENT_INTERVAL_MS;
  const shouldEmit =
    options.emitEvent !== false || recovered || status === "DEGRADED";

  if (shouldEmit || heartbeatDue) {
    lastHeartbeatEventAt.set(workerKey, now.getTime());

    if (recovered) {
      await createEvent({
        type: "RECOVERY",
        severity: "info",
        workerKey,
        message: `${definition.name} recovered and completed ${jobName}.`,
        metadata: { jobName, durationMs: safeDuration, ...options.metadata },
      });
    } else if (status === "DEGRADED") {
      await createEvent({
        type: "JOB_DEGRADED",
        severity: "warning",
        workerKey,
        message:
          options.error ??
          `${definition.name} completed ${jobName} with warnings.`,
        metadata: { jobName, durationMs: safeDuration, ...options.metadata },
      });
    } else if (shouldEmit) {
      await createEvent({
        type: "JOB_SUCCEEDED",
        severity: "info",
        workerKey,
        message: `${definition.name} completed ${jobName}.`,
        metadata: { jobName, durationMs: safeDuration, ...options.metadata },
      });
    } else {
      await createEvent({
        type: "HEARTBEAT",
        severity: "info",
        workerKey,
        message: `${definition.name} is alive; last job ${jobName} succeeded.`,
        metadata: { jobName, durationMs: safeDuration, ...options.metadata },
      });
    }
  }
}

export async function recordJobFailed(
  workerKey: string,
  jobName: string,
  error: unknown,
  durationMs: number,
  options: {
    metadata?: Record<string, unknown>;
  } = {},
): Promise<void> {
  const definition = definitionFor(workerKey);
  const row = await ensureWorkerRow(workerKey);
  const now = new Date();
  const message = messageOf(error).slice(0, 2_000);
  const consecutiveFailures = row.consecutiveFailures + 1;
  const totalRuns = row.totalRuns + 1;
  const totalFailures = row.totalFailures + 1;
  const safeDuration = Math.max(0, Math.round(durationMs));
  const averageDurationMs =
    row.averageDurationMs === null
      ? safeDuration
      : Math.round(
          (row.averageDurationMs * row.totalRuns + safeDuration) / totalRuns,
        );
  const status: MonitoringStatus =
    consecutiveFailures >= FAILED_AFTER_FAILURES ? "FAILED" : "DEGRADED";

  await prisma.workerHeartbeat.update({
    where: { workerKey },
    data: {
      status,
      statusReason: `Last ${jobName} failed: ${message}`,
      lastHeartbeatAt: now,
      lastExecutionAt: now,
      lastFailureAt: now,
      lastJobName: jobName,
      currentJob: null,
      lastError: message,
      consecutiveFailures,
      totalRuns,
      totalFailures,
      averageDurationMs,
      startedAt: row.startedAt ?? now,
      stoppedAt: null,
    },
  });

  await createEvent({
    type: "JOB_FAILED",
    severity: "warning",
    workerKey,
    message: `${definition.name} failed ${jobName}: ${message}`,
    metadata: {
      jobName,
      durationMs: safeDuration,
      consecutiveFailures,
      ...options.metadata,
    },
  });

  if (consecutiveFailures >= 3) {
    await createEvent({
      type: "ALERT",
      severity: "error",
      workerKey,
      message: `${definition.name} has failed ${consecutiveFailures} jobs in a row.`,
      metadata: {
        jobName,
        consecutiveFailures,
        lastError: message,
        ...options.metadata,
      },
    });
  }
}

/**
 * Runs one unit of work and records its lifecycle. Monitoring failures never
 * break the underlying job.
 */
export async function runMonitoredJob<T>(
  workerKey: string,
  jobName: string,
  task: () => Promise<T>,
  options: {
    currentJob?: string;
    classify?: (result: T) => {
      status?: "HEALTHY" | "DEGRADED";
      error?: string;
      metadata?: Record<string, unknown>;
    };
    emitEvent?: boolean;
  } = {},
): Promise<T> {
  const startedAt = Date.now();

  try {
    await recordJobStarted(workerKey, jobName, options.currentJob);
  } catch (error) {
    log.warn("Could not record worker job start", {
      workerKey,
      jobName,
      error: messageOf(error),
    });
  }

  try {
    const result = await task();
    const classified = options.classify?.(result) ?? {};

    try {
      await recordJobSucceeded(workerKey, jobName, Date.now() - startedAt, {
        ...classified,
        emitEvent: options.emitEvent,
      });
    } catch (error) {
      log.warn("Could not record worker job success", {
        workerKey,
        jobName,
        error: messageOf(error),
      });
    }

    return result;
  } catch (error) {
    try {
      await recordJobFailed(
        workerKey,
        jobName,
        error,
        Date.now() - startedAt,
      );
    } catch (monitorError) {
      log.warn("Could not record worker job failure", {
        workerKey,
        jobName,
        error: messageOf(monitorError),
      });
    }

    throw error;
  }
}
