import type {
  KeepAlivePing,
  MonitoringCheck as MonitoringCheckRow,
  MonitoringEvent as MonitoringEventRow,
  Prisma,
  WorkerHeartbeat,
} from "@prisma/client";
import type {
  MonitoringAlert,
  MonitoringCheck,
  MonitoringEvent,
  MonitoringKeepAlive,
  MonitoringOverviewResponse,
  MonitoringQueues,
  MonitoringSeverity,
  MonitoringStatus,
  MonitoringWorker,
} from "@alyph/shared";
import { env } from "../../config/env";
import { prisma } from "../../infrastructure/database/prisma";
import { logger } from "../../infrastructure/logging/logger";
import {
  WORKER_DEFINITIONS,
  ensureWorkerDefinitionsExist,
  type WorkerDefinition,
} from "../../infrastructure/monitoring/worker-monitor";

const log = logger.child({ module: "monitoring-service" });

const FAILED_AFTER_FAILURES = 5;
const DEGRADED_AFTER_FAILURES = 1;
const MISSED_PING_WINDOW_MS = 24 * 60 * 60_000;

interface QueueSnapshot {
  posts: {
    /** Every PENDING row, including publications scheduled for later. */
    pending: number;
    publishing: number;
    needsReview: number;
    failed: number;
    oldestPendingAt: Date | null;
    /** Publications the publish loop could claim right now. */
    duePending: number;
    oldestDuePendingAt: Date | null;
  };
  agentTasks: {
    pending: number;
    leased: number;
    failed: number;
    succeeded: number;
    oldestPendingAt: Date | null;
    byKind: Record<
      string,
      {
        pending: number;
        oldestPendingAt: Date | null;
      }
    >;
  };
}

interface WorkerEvaluation {
  status: MonitoringStatus;
  reason: string;
  pendingJobs: number;
  oldestPendingAt: Date | null;
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === "string" ? error : "Unknown monitoring error.";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonValue(
  value: Record<string, unknown> | undefined,
): Prisma.InputJsonValue | undefined {
  return value as Prisma.InputJsonValue | undefined;
}

function formatDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1_000));

  if (seconds < 60) return `${seconds}s`;

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;

  return `${Math.round(hours / 24)}d`;
}

function ageOf(value: Date | null, now: Date): number | null {
  return value ? Math.max(0, now.getTime() - value.getTime()) : null;
}

function statusRank(status: MonitoringStatus): number {
  if (status === "FAILED") return 3;
  if (status === "DEGRADED") return 2;
  if (status === "UNKNOWN") return 1;
  return 0;
}

function worseStatus(
  first: MonitoringStatus,
  second: MonitoringStatus,
): MonitoringStatus {
  return statusRank(second) > statusRank(first) ? second : first;
}

function backlogStatus(
  definition: WorkerDefinition,
  pendingJobs: number,
  oldestPendingAt: Date | null,
  now: Date,
): MonitoringStatus {
  if (pendingJobs <= 0 || !oldestPendingAt) return "HEALTHY";

  const age = now.getTime() - oldestPendingAt.getTime();
  const degradedAfter =
    definition.kind === "queue"
      ? Math.max(definition.expectedIntervalMs * 8, 5 * 60_000)
      : definition.expectedIntervalMs * 2;
  const failedAfter =
    definition.kind === "queue"
      ? Math.max(definition.expectedIntervalMs * 20, 30 * 60_000)
      : definition.expectedIntervalMs * 4;

  if (age > failedAfter) return "FAILED";
  if (age > degradedAfter) return "DEGRADED";
  return "HEALTHY";
}

function queueForDefinition(
  definition: WorkerDefinition,
  queue: QueueSnapshot,
): { pendingJobs: number; oldestPendingAt: Date | null } {
  if (definition.key === "posts.publish") {
    return {
      pendingJobs: queue.posts.duePending,
      oldestPendingAt: queue.posts.oldestDuePendingAt,
    };
  }

  if (definition.queueKind) {
    const entry = queue.agentTasks.byKind[definition.queueKind];

    return {
      pendingJobs: entry?.pending ?? 0,
      oldestPendingAt: entry?.oldestPendingAt ?? null,
    };
  }

  return { pendingJobs: 0, oldestPendingAt: null };
}

function evaluateWorker(
  definition: WorkerDefinition,
  row: WorkerHeartbeat | undefined,
  queue: QueueSnapshot,
  now: Date,
): WorkerEvaluation {
  const { pendingJobs, oldestPendingAt } = queueForDefinition(
    definition,
    queue,
  );

  if (!definition.enabled) {
    return {
      status: "STOPPED",
      reason: definition.disabledReason ?? "Disabled by configuration.",
      pendingJobs,
      oldestPendingAt,
    };
  }

  if (row?.status === "STOPPED") {
    return {
      status: "STOPPED",
      reason: row.statusReason ?? "Worker stopped.",
      pendingJobs,
      oldestPendingAt,
    };
  }

  const lastHeartbeatAt = row?.lastHeartbeatAt ?? row?.startedAt ?? null;
  const heartbeatAge = ageOf(lastHeartbeatAt, now);
  const expected = formatDuration(definition.expectedIntervalMs);

  if (row && row.consecutiveFailures >= FAILED_AFTER_FAILURES) {
    return {
      status: "FAILED",
      reason: `${row.consecutiveFailures} consecutive job failures.`,
      pendingJobs,
      oldestPendingAt,
    };
  }

  if (row && row.consecutiveFailures >= DEGRADED_AFTER_FAILURES) {
    return {
      status: "DEGRADED",
      reason: `${row.consecutiveFailures} consecutive job failure(s).`,
      pendingJobs,
      oldestPendingAt,
    };
  }

  if (!lastHeartbeatAt || heartbeatAge === null) {
    const pendingStatus = backlogStatus(
      definition,
      pendingJobs,
      oldestPendingAt,
      now,
    );

    if (pendingStatus !== "HEALTHY") {
      return {
        status: pendingStatus,
        reason: `${pendingJobs} job(s) waiting; no heartbeat has been recorded yet.`,
        pendingJobs,
        oldestPendingAt,
      };
    }

    return {
      status: "UNKNOWN",
      reason:
        pendingJobs > 0
          ? `${pendingJobs} job(s) queued; no heartbeat has been recorded yet.`
          : "No heartbeat yet and no queued work.",
      pendingJobs,
      oldestPendingAt,
    };
  }

  let status: MonitoringStatus = "HEALTHY";
  let reason = `Heartbeat ${formatDuration(heartbeatAge)} ago; expected every ${expected}.`;

  if (heartbeatAge > definition.expectedIntervalMs * 3) {
    status = "FAILED";
    reason = `No heartbeat for ${formatDuration(heartbeatAge)}; expected every ${expected}.`;
  } else if (heartbeatAge > definition.expectedIntervalMs * 1.5) {
    status = "DEGRADED";
    reason = `Heartbeat is ${formatDuration(heartbeatAge)} old; expected every ${expected}.`;
  }

  const pendingStatus = backlogStatus(
    definition,
    pendingJobs,
    oldestPendingAt,
    now,
  );
  const nextStatus = worseStatus(status, pendingStatus);

  if (nextStatus !== status) {
    const queueAge = ageOf(oldestPendingAt, now);
    const queueMessage =
      pendingJobs > 0 && queueAge !== null
        ? `${pendingJobs} job(s) queued; oldest is ${formatDuration(queueAge)} old.`
        : `${pendingJobs} job(s) queued.`;

    status = nextStatus;
    reason =
      nextStatus === "FAILED"
        ? `${reason} ${queueMessage}`
        : `${queueMessage} ${reason}`;
  } else if (pendingJobs > 0) {
    reason = `${reason} ${pendingJobs} job(s) queued.`;
  }

  return { status, reason, pendingJobs, oldestPendingAt };
}

function overallStatusFromWorkers(workers: MonitoringWorker[]): MonitoringStatus {
  if (workers.some((worker) => worker.status === "FAILED")) return "FAILED";
  if (workers.some((worker) => worker.status === "DEGRADED")) return "DEGRADED";
  if (workers.some((worker) => worker.status === "HEALTHY")) return "HEALTHY";
  if (workers.length > 0 && workers.every((worker) => worker.status === "STOPPED")) {
    return "STOPPED";
  }
  return "UNKNOWN";
}

function countMissedPings(
  pings: Date[],
  now: Date,
  intervalMs: number,
): number {
  if (pings.length === 0) return 0;

  let missed = 0;

  for (let index = 1; index < pings.length; index += 1) {
    const gap = pings[index]!.getTime() - pings[index - 1]!.getTime();

    if (gap > intervalMs * 1.5) {
      missed += Math.max(0, Math.round(gap / intervalMs) - 1);
    }
  }

  const sinceLast = now.getTime() - pings[pings.length - 1]!.getTime();

  if (sinceLast > intervalMs * 1.5) {
    missed += Math.max(1, Math.floor(sinceLast / intervalMs) - 1);
  }

  return missed;
}

/**
 * Publications the publish loop could claim right now. A post scheduled for
 * tomorrow, or one waiting on retry backoff, is legitimately pending, so only
 * due work may age into a DEGRADED/FAILED backlog.
 */
function duePublications(now: Date): Prisma.PostPublicationWhereInput {
  return {
    status: "PENDING",
    socialAccountId: { not: null },
    OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
    post: {
      status: { notIn: ["DRAFT", "CANCELLED", "PUBLISHED"] },
      scheduledFor: { lte: now },
    },
  };
}

async function getQueueSnapshot(): Promise<QueueSnapshot> {
  const now = new Date();

  const [
    postPending,
    postPublishing,
    postNeedsReview,
    postFailed,
    oldestPost,
    postDuePending,
    oldestDuePost,
    agentPending,
    agentLeased,
    agentFailed,
    agentSucceeded,
    oldestAgent,
    agentByKind,
  ] = await Promise.all([
    prisma.postPublication.count({ where: { status: "PENDING" } }),
    prisma.postPublication.count({ where: { status: "PUBLISHING" } }),
    prisma.postPublication.count({ where: { status: "NEEDS_REVIEW" } }),
    prisma.postPublication.count({ where: { status: "FAILED" } }),
    prisma.postPublication.findFirst({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.postPublication.count({ where: duePublications(now) }),
    prisma.postPublication.findFirst({
      where: duePublications(now),
      orderBy: [{ nextAttemptAt: "asc" }, { createdAt: "asc" }],
      select: { createdAt: true },
    }),
    // Agent tasks are only work once runAfter has passed.
    prisma.agentTask.count({
      where: { status: "PENDING", runAfter: { lte: now } },
    }),
    prisma.agentTask.count({ where: { status: "LEASED" } }),
    prisma.agentTask.count({ where: { status: "FAILED" } }),
    prisma.agentTask.count({ where: { status: "SUCCEEDED" } }),
    prisma.agentTask.findFirst({
      where: { status: "PENDING", runAfter: { lte: now } },
      orderBy: { runAfter: "asc" },
      select: { createdAt: true },
    }),
    prisma.agentTask.groupBy({
      by: ["kind"],
      where: { status: "PENDING", runAfter: { lte: now } },
      _count: { _all: true },
      _min: { createdAt: true },
    }),
  ]);

  const byKind: QueueSnapshot["agentTasks"]["byKind"] = {};

  for (const group of agentByKind) {
    byKind[group.kind] = {
      pending: group._count._all,
      oldestPendingAt: group._min.createdAt ?? null,
    };
  }

  return {
    posts: {
      pending: postPending,
      publishing: postPublishing,
      needsReview: postNeedsReview,
      failed: postFailed,
      oldestPendingAt: oldestPost?.createdAt ?? null,
      duePending: postDuePending,
      oldestDuePendingAt: oldestDuePost?.createdAt ?? null,
    },
    agentTasks: {
      pending: agentPending,
      leased: agentLeased,
      failed: agentFailed,
      succeeded: agentSucceeded,
      oldestPendingAt: oldestAgent?.createdAt ?? null,
      byKind,
    },
  };
}

function toQueues(queue: QueueSnapshot): MonitoringQueues {
  const byKind: MonitoringQueues["agentTasks"]["byKind"] = {};

  for (const [kind, entry] of Object.entries(queue.agentTasks.byKind)) {
    byKind[kind] = {
      pending: entry.pending,
      oldestPendingAt: entry.oldestPendingAt?.toISOString() ?? null,
    };
  }

  return {
    posts: {
      pending: queue.posts.pending,
      publishing: queue.posts.publishing,
      needsReview: queue.posts.needsReview,
      failed: queue.posts.failed,
      oldestPendingAt: queue.posts.oldestPendingAt?.toISOString() ?? null,
    },
    agentTasks: {
      pending: queue.agentTasks.pending,
      leased: queue.agentTasks.leased,
      failed: queue.agentTasks.failed,
      succeeded: queue.agentTasks.succeeded,
      oldestPendingAt: queue.agentTasks.oldestPendingAt?.toISOString() ?? null,
      byKind,
    },
  };
}

function toWorker(
  definition: WorkerDefinition,
  row: WorkerHeartbeat | undefined,
  evaluation: WorkerEvaluation,
  now: Date,
): MonitoringWorker {
  const totalRuns = row?.totalRuns ?? 0;
  const totalFailures = row?.totalFailures ?? 0;
  const startedAt = row?.startedAt ?? null;
  const stoppedAt = row?.stoppedAt ?? null;
  const uptimeEnd = stoppedAt ?? now;

  return {
    key: definition.key,
    name: definition.name,
    description: definition.description,
    kind: definition.kind,
    enabled: definition.enabled,
    status: evaluation.status,
    statusReason: evaluation.reason,
    expectedIntervalMs: definition.expectedIntervalMs,
    lastHeartbeatAt: row?.lastHeartbeatAt?.toISOString() ?? null,
    lastExecutionAt: row?.lastExecutionAt?.toISOString() ?? null,
    lastSuccessAt: row?.lastSuccessAt?.toISOString() ?? null,
    lastFailureAt: row?.lastFailureAt?.toISOString() ?? null,
    lastJobName: row?.lastJobName ?? null,
    currentJob: row?.currentJob ?? null,
    lastError: row?.lastError ?? null,
    consecutiveFailures: row?.consecutiveFailures ?? 0,
    totalRuns,
    totalFailures,
    averageDurationMs: row?.averageDurationMs ?? null,
    successRate:
      totalRuns > 0
        ? Math.round(((totalRuns - totalFailures) / totalRuns) * 1_000) / 10
        : null,
    pendingJobs: evaluation.pendingJobs,
    oldestPendingAt: evaluation.oldestPendingAt?.toISOString() ?? null,
    startedAt: startedAt?.toISOString() ?? null,
    stoppedAt: stoppedAt?.toISOString() ?? null,
    uptimeMs: startedAt ? Math.max(0, uptimeEnd.getTime() - startedAt.getTime()) : null,
  };
}

function toEvent(row: MonitoringEventRow): MonitoringEvent {
  return {
    id: row.id,
    type: row.type,
    severity:
      row.severity === "error" || row.severity === "warning"
        ? row.severity
        : "info",
    workerKey: row.workerKey,
    message: row.message,
    metadata: isRecord(row.metadata) ? row.metadata : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toCheck(row: MonitoringCheckRow): MonitoringCheck {
  return {
    id: row.id,
    source: row.source,
    status:
      row.status === "RUNNING"
        ? "UNKNOWN"
        : (row.status as MonitoringStatus),
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    summary: row.summary,
    counts: {
      workers: row.workerCount,
      healthy: row.healthyCount,
      degraded: row.degradedCount,
      failed: row.failedCount,
      stopped: row.stoppedCount,
      unknown: row.unknownCount,
    },
    error: row.error,
  };
}

function buildAlerts(
  workers: MonitoringWorker[],
  keepAlive: MonitoringKeepAlive,
  queue: QueueSnapshot,
  latestCheck: MonitoringCheck | null,
  now: Date,
): MonitoringAlert[] {
  const alerts = new Map<string, MonitoringAlert>();

  for (const worker of workers) {
    if (worker.status !== "FAILED" && worker.status !== "DEGRADED") continue;

    alerts.set(`worker:${worker.key}`, {
      id: `worker:${worker.key}`,
      severity: worker.status === "FAILED" ? "error" : "warning",
      title: `${worker.name} is ${worker.status.toLowerCase()}`,
      message: worker.statusReason ?? "The worker needs attention.",
      workerKey: worker.key,
      createdAt:
        worker.lastFailureAt ?? worker.lastHeartbeatAt ?? now.toISOString(),
    });
  }

  // Only due work counts: posts scheduled for later are not a backlog.
  const postBacklogAge = ageOf(queue.posts.oldestDuePendingAt, now);
  if (
    queue.posts.duePending > 0 &&
    postBacklogAge !== null &&
    postBacklogAge > 5 * 60_000
  ) {
    alerts.set("queue:posts", {
      id: "queue:posts",
      severity: postBacklogAge > 30 * 60_000 ? "error" : "warning",
      title: "Publishing queue is backing up",
      message: `${queue.posts.duePending} due post delivery job(s) pending; oldest is ${formatDuration(postBacklogAge)} old.`,
      workerKey: "posts.publish",
      createdAt: queue.posts.oldestDuePendingAt!.toISOString(),
    });
  }

  const agentBacklogAge = ageOf(queue.agentTasks.oldestPendingAt, now);
  if (
    queue.agentTasks.pending > 0 &&
    agentBacklogAge !== null &&
    agentBacklogAge > 15 * 60_000
  ) {
    alerts.set("queue:agent", {
      id: "queue:agent",
      severity: agentBacklogAge > 60 * 60_000 ? "error" : "warning",
      title: "Agent task queue is backing up",
      message: `${queue.agentTasks.pending} agent task(s) pending; oldest is ${formatDuration(agentBacklogAge)} old.`,
      workerKey: "agent.runtime",
      createdAt: queue.agentTasks.oldestPendingAt!.toISOString(),
    });
  }

  if (!keepAlive.latestPingAt) {
    alerts.set("keep-alive:missing", {
      id: "keep-alive:missing",
      severity: "warning",
      title: "External keep-alive has not reported yet",
      message:
        "Configure the external scheduler to call /api/health/keep-alive with KEEP_ALIVE_TOKEN.",
      workerKey: null,
      createdAt: now.toISOString(),
    });
  } else if (
    keepAlive.msSinceLastPing !== null &&
    keepAlive.msSinceLastPing > keepAlive.expectedIntervalMs * 2.5
  ) {
    alerts.set("keep-alive:stale", {
      id: "keep-alive:stale",
      severity:
        keepAlive.msSinceLastPing > keepAlive.expectedIntervalMs * 5
          ? "error"
          : "warning",
      title: "External keep-alive is late",
      message: `Last ping was ${formatDuration(keepAlive.msSinceLastPing)} ago; expected every ${formatDuration(keepAlive.expectedIntervalMs)}.`,
      workerKey: null,
      createdAt: keepAlive.latestPingAt,
    });
  }

  if (latestCheck?.status === "FAILED") {
    alerts.set("check:failed", {
      id: "check:failed",
      severity: "error",
      title: "The latest health verification failed",
      message: latestCheck.error ?? latestCheck.summary,
      workerKey: null,
      createdAt: latestCheck.finishedAt ?? latestCheck.startedAt,
    });
  }

  return [...alerts.values()].sort((first, second) => {
    if (first.severity !== second.severity) {
      return first.severity === "error" ? -1 : 1;
    }

    return second.createdAt.localeCompare(first.createdAt);
  });
}

/**
 * Verifies every registered logical worker against its durable heartbeat and
 * the live queue state. This writes a MonitoringCheck row and updates the
 * current WorkerHeartbeat rows; it never restarts a worker or duplicates a job.
 */
export async function runWorkerHealthCheck(input: {
  source: string;
  pingId?: string;
}): Promise<MonitoringCheck> {
  await ensureWorkerDefinitionsExist();

  const check = await prisma.monitoringCheck.create({
    data: {
      source: input.source,
      status: "RUNNING",
    },
  });

  try {
    const now = new Date();
    const queue = await getQueueSnapshot();
    const rows = await prisma.workerHeartbeat.findMany();
    const rowsByKey = new Map(rows.map((row) => [row.workerKey, row]));
    const counts: Record<MonitoringStatus, number> = {
      HEALTHY: 0,
      DEGRADED: 0,
      FAILED: 0,
      STOPPED: 0,
      UNKNOWN: 0,
    };

    for (const definition of WORKER_DEFINITIONS) {
      const row = rowsByKey.get(definition.key);
      const evaluation = evaluateWorker(definition, row, queue, now);
      const previousStatus = (row?.status ?? "UNKNOWN") as MonitoringStatus;

      counts[evaluation.status] += 1;

      await prisma.workerHeartbeat.update({
        where: { workerKey: definition.key },
        data: {
          status: evaluation.status,
          statusReason: evaluation.reason,
          enabled: definition.enabled,
          pendingJobs: evaluation.pendingJobs,
          oldestPendingAt: evaluation.oldestPendingAt,
        },
      });

      if (previousStatus === evaluation.status) continue;

      const recovered =
        (previousStatus === "FAILED" || previousStatus === "DEGRADED") &&
        evaluation.status === "HEALTHY";
      const severity: MonitoringSeverity =
        evaluation.status === "FAILED"
          ? "error"
          : evaluation.status === "DEGRADED"
            ? "warning"
            : "info";

      await prisma.monitoringEvent.create({
        data: {
          type: recovered
            ? "RECOVERY"
            : evaluation.status === "FAILED" || evaluation.status === "DEGRADED"
              ? "ALERT"
              : "STATUS_CHANGED",
          severity,
          workerKey: definition.key,
          message: recovered
            ? `${definition.name} recovered.`
            : `${definition.name} is ${evaluation.status.toLowerCase()}: ${evaluation.reason}`,
          metadata: jsonValue({
            previousStatus,
            status: evaluation.status,
            pendingJobs: evaluation.pendingJobs,
          }),
        },
      });
    }

    const status: MonitoringStatus =
      counts.FAILED > 0
        ? "FAILED"
        : counts.DEGRADED > 0
          ? "DEGRADED"
          : counts.HEALTHY > 0
            ? "HEALTHY"
            : counts.STOPPED === WORKER_DEFINITIONS.length
              ? "STOPPED"
              : "UNKNOWN";
    const summary = `${WORKER_DEFINITIONS.length} workers: ${counts.HEALTHY} healthy, ${counts.DEGRADED} degraded, ${counts.FAILED} failed, ${counts.STOPPED} stopped, ${counts.UNKNOWN} unknown.`;

    const updated = await prisma.monitoringCheck.update({
      where: { id: check.id },
      data: {
        status,
        finishedAt: new Date(),
        workerCount: WORKER_DEFINITIONS.length,
        healthyCount: counts.HEALTHY,
        degradedCount: counts.DEGRADED,
        failedCount: counts.FAILED,
        stoppedCount: counts.STOPPED,
        unknownCount: counts.UNKNOWN,
        summary,
      },
    });

    if (input.pingId) {
      await prisma.keepAlivePing.update({
        where: { id: input.pingId },
        data: {
          verificationId: check.id,
          verificationStatus: status,
          verifiedAt: new Date(),
          error: null,
        },
      });
    }

    await prisma.monitoringEvent.create({
      data: {
        type: "HEALTH_CHECK",
        severity:
          status === "FAILED"
            ? "error"
            : status === "DEGRADED"
              ? "warning"
              : "info",
        workerKey: null,
        message: summary,
        metadata: jsonValue({
          source: input.source,
          checkId: check.id,
          ...counts,
        }),
      },
    });

    return toCheck(updated);
  } catch (error) {
    const message = messageOf(error).slice(0, 2_000);
    log.error("Worker health verification failed", {
      source: input.source,
      error: message,
    });

    const updated = await prisma.monitoringCheck.update({
      where: { id: check.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        summary: "Worker health verification could not complete.",
        error: message,
      },
    });

    if (input.pingId) {
      await prisma.keepAlivePing
        .update({
          where: { id: input.pingId },
          data: {
            verificationId: check.id,
            verificationStatus: "FAILED",
            verifiedAt: new Date(),
            error: message,
          },
        })
        .catch(() => undefined);
    }

    await prisma.monitoringEvent
      .create({
        data: {
          type: "HEALTH_CHECK",
          severity: "error",
          workerKey: null,
          message: `Worker health verification failed: ${message}`,
          metadata: jsonValue({ source: input.source, checkId: check.id }),
        },
      })
      .catch(() => undefined);

    return toCheck(updated);
  }
}

/** Lightweight ping record used by the external scheduler endpoint. */
export async function recordKeepAlivePing(input: {
  source?: string;
  responseMs?: number;
  userAgent?: string | null;
  ipHash?: string | null;
}): Promise<KeepAlivePing> {
  return prisma.keepAlivePing.create({
    data: {
      source: input.source ?? "external",
      status: "SUCCESS",
      responseMs: input.responseMs,
      userAgent: input.userAgent?.slice(0, 500) ?? null,
      ipHash: input.ipHash ?? null,
    },
  });
}

/** Full admin view. Computes live status so a stale heartbeat is never hidden. */
export async function getMonitoringOverview(): Promise<MonitoringOverviewResponse> {
  await ensureWorkerDefinitionsExist();

  const now = new Date();
  const since = new Date(now.getTime() - MISSED_PING_WINDOW_MS);

  const [
    rows,
    queue,
    latestPing,
    totalPings,
    failedPings,
    recentPings,
    latestCheckRow,
    events,
  ] = await Promise.all([
    prisma.workerHeartbeat.findMany(),
    getQueueSnapshot(),
    prisma.keepAlivePing.findFirst({
      orderBy: { receivedAt: "desc" },
    }),
    prisma.keepAlivePing.count(),
    prisma.keepAlivePing.count({
      where: {
        OR: [{ status: "FAILED" }, { verificationStatus: "FAILED" }],
      },
    }),
    prisma.keepAlivePing.findMany({
      where: { receivedAt: { gte: since } },
      orderBy: { receivedAt: "asc" },
      select: { receivedAt: true },
    }),
    prisma.monitoringCheck.findFirst({
      orderBy: { startedAt: "desc" },
    }),
    prisma.monitoringEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
  ]);

  const rowsByKey = new Map(rows.map((row) => [row.workerKey, row]));
  const workers = WORKER_DEFINITIONS.map((definition) => {
    const row = rowsByKey.get(definition.key);
    const evaluation = evaluateWorker(definition, row, queue, now);

    return toWorker(definition, row, evaluation, now);
  });

  let systemStatus = overallStatusFromWorkers(workers);
  const latestPingAt = latestPing?.receivedAt ?? null;
  const msSinceLastPing = latestPingAt
    ? Math.max(0, now.getTime() - latestPingAt.getTime())
    : null;

  if (systemStatus === "HEALTHY" && !latestPingAt) {
    systemStatus = "DEGRADED";
  } else if (
    systemStatus === "HEALTHY" &&
    msSinceLastPing !== null &&
    msSinceLastPing > env.KEEP_ALIVE_INTERVAL_MS * 2.5
  ) {
    systemStatus = "DEGRADED";
  }

  const keepAlive: MonitoringKeepAlive = {
    latestPingAt: latestPingAt?.toISOString() ?? null,
    msSinceLastPing,
    successfulPings: totalPings,
    failedPings,
    missedPings: countMissedPings(
      recentPings.map((ping) => ping.receivedAt),
      now,
      env.KEEP_ALIVE_INTERVAL_MS,
    ),
    expectedIntervalMs: env.KEEP_ALIVE_INTERVAL_MS,
    lastHealthCheckAt:
      latestCheckRow?.finishedAt?.toISOString() ??
      latestCheckRow?.startedAt.toISOString() ??
      null,
    lastHealthCheckStatus: latestCheckRow
      ? latestCheckRow.status === "RUNNING"
        ? "UNKNOWN"
        : (latestCheckRow.status as MonitoringStatus)
      : null,
  };

  const latestCheck = latestCheckRow ? toCheck(latestCheckRow) : null;

  return {
    generatedAt: now.toISOString(),
    systemStatus,
    keepAlive,
    workers,
    queues: toQueues(queue),
    alerts: buildAlerts(workers, keepAlive, queue, latestCheck, now),
    timeline: events.map(toEvent),
    latestCheck,
  };
}
