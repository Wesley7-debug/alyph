/* ------------------------------------------------------------------ */
/* Monitoring                                                          */
/* ------------------------------------------------------------------ */

/**
 * Health state for a logical background worker or the whole system.
 *
 * - HEALTHY: recent heartbeat or job execution, no repeated failures.
 * - DEGRADED: stale heartbeat, recent failures, or a growing queue backlog.
 * - FAILED: heartbeat expired well past its interval or repeated failures.
 * - STOPPED: intentionally disabled or shut down.
 * - UNKNOWN: not enough evidence yet (for example a task worker that has never
 *   run and has no queued work).
 */
export type MonitoringStatus =
  | "HEALTHY"
  | "DEGRADED"
  | "FAILED"
  | "STOPPED"
  | "UNKNOWN";

export type MonitoringSeverity = "info" | "warning" | "error";

export interface MonitoringWorker {
  key: string;
  name: string;
  description: string;
  kind: "interval" | "queue" | "task" | "job";
  enabled: boolean;
  status: MonitoringStatus;
  statusReason: string | null;
  expectedIntervalMs: number;
  lastHeartbeatAt: string | null;
  lastExecutionAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastJobName: string | null;
  currentJob: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  totalRuns: number;
  totalFailures: number;
  averageDurationMs: number | null;
  successRate: number | null;
  pendingJobs: number;
  oldestPendingAt: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
  uptimeMs: number | null;
}

export interface MonitoringKeepAlive {
  latestPingAt: string | null;
  msSinceLastPing: number | null;
  successfulPings: number;
  failedPings: number;
  missedPings: number;
  expectedIntervalMs: number;
  lastHealthCheckAt: string | null;
  lastHealthCheckStatus: MonitoringStatus | null;
}

export interface MonitoringPostQueue {
  pending: number;
  publishing: number;
  needsReview: number;
  failed: number;
  oldestPendingAt: string | null;
}

export interface MonitoringAgentTaskQueue {
  pending: number;
  leased: number;
  failed: number;
  succeeded: number;
  oldestPendingAt: string | null;
  byKind: Record<
    string,
    {
      pending: number;
      oldestPendingAt: string | null;
    }
  >;
}

export interface MonitoringQueues {
  posts: MonitoringPostQueue;
  agentTasks: MonitoringAgentTaskQueue;
}

export interface MonitoringAlert {
  id: string;
  severity: Exclude<MonitoringSeverity, "info">;
  title: string;
  message: string;
  workerKey: string | null;
  createdAt: string;
}

export interface MonitoringEvent {
  id: string;
  type: string;
  severity: MonitoringSeverity;
  workerKey: string | null;
  message: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface MonitoringCheck {
  id: string;
  source: string;
  status: MonitoringStatus;
  startedAt: string;
  finishedAt: string | null;
  summary: string;
  counts: Record<string, number>;
  error: string | null;
}

export interface MonitoringOverviewResponse {
  generatedAt: string;
  systemStatus: MonitoringStatus;
  keepAlive: MonitoringKeepAlive;
  workers: MonitoringWorker[];
  queues: MonitoringQueues;
  alerts: MonitoringAlert[];
  timeline: MonitoringEvent[];
  latestCheck: MonitoringCheck | null;
}

export interface KeepAlivePingResponse {
  status: "ok";
  service: string;
  timestamp: string;
  pingId: string;
  uptimeSeconds: number;
}
