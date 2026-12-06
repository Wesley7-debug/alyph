import type { MonitoringAlert } from "@alyph/shared";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { cn } from "../../../lib/utils";
import { relativeTime } from "../monitoring-ui";

export function AlertsPanel({ alerts }: { alerts: MonitoringAlert[] }) {
  if (alerts.length === 0) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800">
        <ShieldCheck className="h-5 w-5 shrink-0" />
        No active monitoring alerts. All enabled workers are reporting normally.
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink-950">Active alerts</h2>
          <p className="mt-1 text-xs text-ink-950/45">
            Repeated failures, stale heartbeats and queue backlog.
          </p>
        </div>
        <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
          {alerts.length}
        </span>
      </div>
      <div className="mt-4 space-y-2">
        {alerts.map((alert) => (
          <div
            key={alert.id}
            className={cn(
              "flex items-start gap-3 rounded-xl border px-3.5 py-3",
              alert.severity === "error"
                ? "border-red-200 bg-red-50"
                : "border-amber-200 bg-amber-50",
            )}
          >
            <AlertTriangle
              className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                alert.severity === "error" ? "text-red-600" : "text-amber-600",
              )}
            />
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "text-sm font-semibold",
                  alert.severity === "error"
                    ? "text-red-800"
                    : "text-amber-900",
                )}
              >
                {alert.title}
              </p>
              <p
                className={cn(
                  "mt-1 text-xs leading-relaxed",
                  alert.severity === "error"
                    ? "text-red-700"
                    : "text-amber-800",
                )}
              >
                {alert.message}
              </p>
            </div>
            <span className="shrink-0 text-[11px] text-ink-950/40">
              {relativeTime(alert.createdAt)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
