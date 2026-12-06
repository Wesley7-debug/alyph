import type { AnalyticsOverviewResponse } from "@alyph/shared";
import { AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "../../../lib/utils";

export function AnalyticsNotices({ notices }: { notices: string[] }) {
  if (notices.length === 0) return null;

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="space-y-1">
          {notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      </div>
    </section>
  );
}

interface AnalyticsSyncBannerProps {
  cacheStatus: AnalyticsOverviewResponse["cacheStatus"];
  canRefresh: boolean;
  pending: boolean;
}

export function AnalyticsSyncBanner({
  cacheStatus,
  canRefresh,
  pending,
}: AnalyticsSyncBannerProps) {
  if (cacheStatus !== "empty" || !canRefresh) return null;

  return (
    <section className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-xs font-medium text-brand-800">
      <RefreshCw className={cn("h-4 w-4", pending && "animate-spin")} />
      {pending
        ? "Fetching the latest metrics from your connected accounts…"
        : "Metrics will sync automatically. You can also refresh now."}
    </section>
  );
}
