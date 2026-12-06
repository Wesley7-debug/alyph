import type { MonitoringOverviewResponse } from "@alyph/shared";
import { CalendarClock, Database } from "lucide-react";
import { formatDateTime, relativeTime } from "../monitoring-ui";
import { Metric } from "./MonitoringPrimitives";

export function QueuePanel({ data }: { data: MonitoringOverviewResponse }) {
  const posts = data.queues.posts;
  const tasks = data.queues.agentTasks;

  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-cream-300 bg-white p-5">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-brand-700" />
          <h2 className="text-sm font-semibold text-ink-950">
            Publishing queue
          </h2>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric label="Pending" value={String(posts.pending)} />
          <Metric label="Publishing" value={String(posts.publishing)} />
          <Metric label="Needs review" value={String(posts.needsReview)} />
          <Metric label="Failed" value={String(posts.failed)} />
        </dl>
        <p className="mt-3 text-xs text-ink-950/45">
          Oldest pending: {relativeTime(posts.oldestPendingAt)}
          {posts.oldestPendingAt
            ? ` (${formatDateTime(posts.oldestPendingAt)})`
            : ""}
        </p>
      </div>

      <div className="rounded-2xl border border-cream-300 bg-white p-5">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-brand-700" />
          <h2 className="text-sm font-semibold text-ink-950">
            Agent task queue
          </h2>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric label="Pending" value={String(tasks.pending)} />
          <Metric label="Leased" value={String(tasks.leased)} />
          <Metric label="Failed" value={String(tasks.failed)} />
          <Metric label="Succeeded" value={String(tasks.succeeded)} />
        </dl>
        <p className="mt-3 text-xs text-ink-950/45">
          Oldest pending: {relativeTime(tasks.oldestPendingAt)}
          {tasks.oldestPendingAt
            ? ` (${formatDateTime(tasks.oldestPendingAt)})`
            : ""}
        </p>
        {Object.keys(tasks.byKind).length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.entries(tasks.byKind).map(([kind, entry]) => (
              <span
                key={kind}
                className="rounded-full bg-cream-50 px-2.5 py-1 font-mono text-[10px] text-ink-950/55"
              >
                {kind}: {entry.pending}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
