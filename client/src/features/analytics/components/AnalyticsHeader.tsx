import type { AnalyticsPeriod } from "@alyph/shared";
import {
  ANALYTICS_PERIODS,
  ANALYTICS_PERIOD_LABELS,
} from "@alyph/shared";
import { BarChart3, RefreshCw } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";

interface AnalyticsHeaderProps {
  period: AnalyticsPeriod;
  refreshing: boolean;
  canRefresh: boolean;
  onPeriodChange: (period: AnalyticsPeriod) => void;
  onRefresh: () => void;
}

export function AnalyticsHeader({
  period,
  refreshing,
  canRefresh,
  onPeriodChange,
  onRefresh,
}: AnalyticsHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-950/35">
          <BarChart3 className="h-3.5 w-3.5" />
          Grow
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.04em]">
          Performance analytics
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-950/55">
          See which posts, platforms and publishing days are working. Alyph
          normalises the numbers, keeps the latest snapshot and feeds the result
          back into your strategy.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1 shadow-sm">
          {ANALYTICS_PERIODS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onPeriodChange(value)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                period === value
                  ? "bg-brand-600 text-white"
                  : "text-ink-950/55 hover:bg-cream-100 hover:text-ink-950",
              )}
            >
              {ANALYTICS_PERIOD_LABELS[value]}
            </button>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10"
          loading={refreshing}
          disabled={!canRefresh || refreshing}
          onClick={onRefresh}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>
    </header>
  );
}
