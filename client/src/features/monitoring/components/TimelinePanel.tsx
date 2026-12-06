import type { MonitoringEvent } from "@alyph/shared";
import { Activity } from "lucide-react";
import { cn } from "../../../lib/utils";
import { relativeTime } from "../monitoring-ui";

export function TimelinePanel({ events }: { events: MonitoringEvent[] }) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink-950">
            Monitoring timeline
          </h2>
          <p className="mt-1 text-xs text-ink-950/45">
            Keep-alive requests, heartbeats, executions, failures and
            recoveries.
          </p>
        </div>
        <Activity className="h-4 w-4 text-ink-950/30" />
      </div>

      {events.length === 0 ? (
        <p className="mt-4 rounded-xl bg-cream-50 px-3.5 py-3 text-sm text-ink-950/50">
          No monitoring events recorded yet. The first keep-alive ping will
          start the timeline.
        </p>
      ) : (
        <ol className="mt-4 space-y-1">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex items-start gap-3 rounded-xl px-2 py-2.5 transition hover:bg-cream-50"
            >
              <span
                className={cn(
                  "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                  event.severity === "error"
                    ? "bg-red-500"
                    : event.severity === "warning"
                      ? "bg-amber-500"
                      : "bg-emerald-500",
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-950/45">
                    {event.type}
                  </span>
                  {event.workerKey ? (
                    <span className="rounded bg-cream-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-950/45">
                      {event.workerKey}
                    </span>
                  ) : null}
                  <span className="text-[11px] text-ink-950/35">
                    {relativeTime(event.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-950/70">
                  {event.message}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
