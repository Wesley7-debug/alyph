import type { MonitoringStatus } from "@alyph/shared";

export const statusTone: Record<MonitoringStatus, string> = {
  HEALTHY: "border-emerald-200 bg-emerald-50 text-emerald-700",
  DEGRADED: "border-amber-200 bg-amber-50 text-amber-800",
  FAILED: "border-red-200 bg-red-50 text-red-700",
  STOPPED: "border-slate-200 bg-slate-100 text-slate-600",
  UNKNOWN: "border-brand-200 bg-brand-50 text-brand-700",
};

export const statusDot: Record<MonitoringStatus, string> = {
  HEALTHY: "bg-emerald-500",
  DEGRADED: "bg-amber-500",
  FAILED: "bg-red-500",
  STOPPED: "bg-slate-400",
  UNKNOWN: "bg-brand-500",
};

export function relativeTime(value: string | null): string {
  if (!value) return "Never";

  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Unknown";

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1_000));
  if (seconds < 5) return "Just now";
  if (seconds < 60) return `${seconds}s ago`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  return `${Math.floor(hours / 24)}d ago`;
}

export function formatDuration(milliseconds: number | null): string {
  if (milliseconds === null || !Number.isFinite(milliseconds)) return "—";

  if (milliseconds < 1_000) {
    return `${Math.max(0, Math.round(milliseconds))}ms`;
  }

  const seconds = milliseconds / 1_000;
  if (seconds < 60) {
    return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)}s`;
  }

  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.round(minutes)}m`;

  const hours = minutes / 60;
  if (hours < 48) return `${Math.round(hours)}h`;

  return `${Math.round(hours / 24)}d`;
}

export function formatDateTime(value: string | null): string {
  if (!value) return "Not recorded";

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Not recorded";

  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
