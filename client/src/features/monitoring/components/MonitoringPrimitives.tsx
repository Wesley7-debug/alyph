import type { MonitoringStatus } from "@alyph/shared";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  Clock3,
  XCircle,
} from "lucide-react";
import { cn } from "../../../lib/utils";
import { statusDot, statusTone } from "../monitoring-ui";

export function StatusIcon({ status }: { status: MonitoringStatus }) {
  if (status === "HEALTHY") return <CheckCircle2 className="h-4 w-4" />;
  if (status === "DEGRADED") return <AlertTriangle className="h-4 w-4" />;
  if (status === "FAILED") return <XCircle className="h-4 w-4" />;
  if (status === "STOPPED") return <Clock3 className="h-4 w-4" />;
  return <CircleHelp className="h-4 w-4" />;
}

export function StatusBadge({ status }: { status: MonitoringStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]",
        statusTone[status],
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", statusDot[status])} />
      {status}
    </span>
  );
}

export function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-xl bg-cream-50 px-3 py-2.5">
      <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/40">
        {label}
      </dt>
      <dd className="mt-1 truncate text-sm font-semibold text-ink-950">
        {value}
      </dd>
      {detail ? (
        <p className="mt-0.5 truncate text-[11px] text-ink-950/45">{detail}</p>
      ) : null}
    </div>
  );
}

export function SummaryCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = "text-brand-700",
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  detail: string;
  tone?: string;
}) {
  return (
    <div className="rounded-2xl border border-cream-300 bg-white p-4">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "grid h-8 w-8 place-items-center rounded-lg bg-cream-50",
            tone,
          )}
        >
          <Icon className="h-4 w-4" />
        </span>
        <p className="text-xs font-medium text-ink-950/50">{label}</p>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-ink-950">
        {value}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-ink-950/45">{detail}</p>
    </div>
  );
}
