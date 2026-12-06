import type { MonitoringWorker } from "@alyph/shared";
import { cn } from "../../../lib/utils";
import {
  formatDateTime,
  formatDuration,
  relativeTime,
  statusTone,
} from "../monitoring-ui";
import { Metric, StatusBadge, StatusIcon } from "./MonitoringPrimitives";

export function WorkerCard({ worker }: { worker: MonitoringWorker }) {
  return (
    <article className="rounded-2xl border border-cream-300 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-xl border",
              statusTone[worker.status],
            )}
          >
            <StatusIcon status={worker.status} />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink-950">{worker.name}</h3>
            <p className="mt-0.5 font-mono text-[10px] text-ink-950/40">
              {worker.key}
            </p>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-ink-950/50">
              {worker.description}
            </p>
          </div>
        </div>
        <StatusBadge status={worker.status} />
      </div>

      <p
        className={cn(
          "mt-3 rounded-xl px-3 py-2 text-xs leading-relaxed",
          worker.status === "FAILED"
            ? "bg-red-50 text-red-700"
            : worker.status === "DEGRADED"
              ? "bg-amber-50 text-amber-800"
              : "bg-cream-50 text-ink-950/55",
        )}
      >
        {worker.statusReason ?? "No status detail recorded."}
      </p>

      <dl className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Last heartbeat"
          value={relativeTime(worker.lastHeartbeatAt)}
          detail={formatDateTime(worker.lastHeartbeatAt)}
        />
        <Metric
          label="Last success"
          value={relativeTime(worker.lastSuccessAt)}
          detail={formatDateTime(worker.lastSuccessAt)}
        />
        <Metric
          label="Last failure"
          value={relativeTime(worker.lastFailureAt)}
          detail={formatDateTime(worker.lastFailureAt)}
        />
        <Metric
          label="Consecutive failures"
          value={String(worker.consecutiveFailures)}
          detail={`${worker.totalFailures} total failure(s)`}
        />
        <Metric
          label="Last job"
          value={worker.lastJobName ?? "None"}
          detail={`Expected every ${formatDuration(worker.expectedIntervalMs)}`}
        />
        <Metric
          label="Current job"
          value={worker.currentJob ?? "Idle"}
          detail={worker.currentJob ? "In progress" : "No leased job"}
        />
        <Metric
          label="Average duration"
          value={formatDuration(worker.averageDurationMs)}
          detail={`${worker.totalRuns} run(s) recorded`}
        />
        <Metric
          label="Success rate"
          value={worker.successRate === null ? "—" : `${worker.successRate}%`}
          detail={`${worker.pendingJobs} pending job(s)`}
        />
        <Metric
          label="Worker uptime"
          value={formatDuration(worker.uptimeMs)}
          detail={
            worker.startedAt
              ? `Since ${formatDateTime(worker.startedAt)}`
              : "Not started"
          }
        />
        <Metric
          label="Oldest pending"
          value={relativeTime(worker.oldestPendingAt)}
          detail={
            worker.oldestPendingAt
              ? formatDateTime(worker.oldestPendingAt)
              : "No backlog"
          }
        />
      </dl>

      {worker.lastError ? (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-red-500">
            Last error
          </p>
          <p className="mt-1 break-words text-xs leading-relaxed text-red-700">
            {worker.lastError}
          </p>
        </div>
      ) : null}
    </article>
  );
}
