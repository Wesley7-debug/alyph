import type {
  MonitoringCheck,
  MonitoringOverviewResponse,
} from "@alyph/shared";
import {
  Activity,
  Database,
  HeartPulse,
  Server,
  Timer,
  Wifi,
} from "lucide-react";
import { cn } from "../../../lib/utils";
import {
  formatDateTime,
  formatDuration,
  relativeTime,
  statusTone,
} from "../monitoring-ui";
import { Metric, StatusBadge, SummaryCard } from "./MonitoringPrimitives";

function LatestCheck({ check }: { check: MonitoringCheck | null }) {
  if (!check) {
    return (
      <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
        No health verification has completed yet.
      </p>
    );
  }

  return (
    <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
      {check.status} · {relativeTime(check.finishedAt ?? check.startedAt)} ·{" "}
      {check.summary}
    </p>
  );
}

export function MonitoringHealthCards({
  data,
  healthyWorkers,
  enabledWorkers,
}: {
  data: MonitoringOverviewResponse;
  healthyWorkers: number;
  enabledWorkers: number;
}) {
  return (
    <>
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-cream-300 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-ink-950/45">
                Overall system health
              </p>
              <div className="mt-2 flex items-center gap-3">
                <StatusBadge status={data.systemStatus} />
                <span className="text-sm font-semibold text-ink-950">
                  {data.latestCheck?.summary ??
                    "Waiting for the first worker health verification."}
                </span>
              </div>
            </div>
            <span
              className={cn(
                "grid h-12 w-12 place-items-center rounded-2xl border",
                statusTone[data.systemStatus],
              )}
            >
              <Server className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 border-t border-cream-200 pt-3">
            <p className="text-xs font-medium text-ink-950/45">
              Last API health check
            </p>
            <LatestCheck check={data.latestCheck} />
          </div>
        </div>

        <div className="rounded-2xl border border-cream-300 bg-white p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Wifi className="h-4 w-4 text-brand-700" />
            <h2 className="text-sm font-semibold text-ink-950">
              External keep-alive
            </h2>
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink-950">
            {relativeTime(data.keepAlive.latestPingAt)}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
            {data.keepAlive.latestPingAt
              ? `Last ping ${formatDateTime(data.keepAlive.latestPingAt)}. Expected every ${formatDuration(data.keepAlive.expectedIntervalMs)}.`
              : "The external scheduler has not called /api/health/keep-alive yet."}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <Metric
              label="Successful"
              value={String(data.keepAlive.successfulPings)}
            />
            <Metric
              label="Failed"
              value={String(data.keepAlive.failedPings)}
            />
            <Metric
              label="Missed 24h"
              value={String(data.keepAlive.missedPings)}
            />
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          icon={HeartPulse}
          label="Keep-alive pings"
          value={String(data.keepAlive.successfulPings)}
          detail={`${data.keepAlive.failedPings} failed verification(s)`}
        />
        <SummaryCard
          icon={Timer}
          label="Missed pings"
          value={String(data.keepAlive.missedPings)}
          detail="Gaps over the last 24 hours"
          tone="text-amber-700"
        />
        <SummaryCard
          icon={Activity}
          label="Enabled workers"
          value={`${healthyWorkers}/${enabledWorkers}`}
          detail="Healthy / enabled"
        />
        <SummaryCard
          icon={Database}
          label="Queued jobs"
          value={String(
            data.queues.posts.pending + data.queues.agentTasks.pending,
          )}
          detail="Publishing + agent tasks"
        />
      </section>
    </>
  );
}
