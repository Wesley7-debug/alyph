import type { WeeklyStrategy } from "@alyph/shared";
import { Sparkles } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { cn } from "../../../../lib/utils";
import {
  STRATEGY_STATUS_LABELS,
  STRATEGY_STATUS_STYLES,
  platformLabel,
  strategyErrorMessage,
  weekLabel,
} from "../strategies-ui";

interface StrategyWeekListProps {
  strategies: WeeklyStrategy[];
  selectedId: string | null;
  loading: boolean;
  error: unknown;
  onSelect: (id: string) => void;
  onRetry: () => void;
}

export function StrategyWeekList({
  strategies,
  selectedId,
  loading,
  error,
  onSelect,
  onRetry,
}: StrategyWeekListProps) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950/35">
          Recent weeks
        </h2>
        {strategies.length > 0 ? (
          <span className="text-[10px] text-ink-950/30">
            {strategies.length} plan{strategies.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>

      {loading ? (
        <div className="mt-3 space-y-2">
          <div className="h-16 animate-pulse rounded-xl bg-cream-100" />
          <div className="h-16 animate-pulse rounded-xl bg-cream-100" />
        </div>
      ) : error ? (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <p>{strategyErrorMessage(error)}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={onRetry}
          >
            Try again
          </Button>
        </div>
      ) : strategies.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-cream-300 p-5 text-center">
          <Sparkles className="mx-auto h-5 w-5 text-ink-950/25" />
          <p className="mt-2 text-xs font-semibold text-ink-950/55">
            No weekly plans yet
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-950/40">
            Generate the first plan above. It will stay a proposal until you
            approve it.
          </p>
        </div>
      ) : (
        <div className="mt-2 space-y-1.5">
          {strategies.map((strategy) => {
            const active = selectedId === strategy.id;

            return (
              <button
                key={strategy.id}
                type="button"
                onClick={() => onSelect(strategy.id)}
                className={cn(
                  "w-full rounded-xl border p-3 text-left transition",
                  active
                    ? "border-brand-400 bg-brand-50/50"
                    : "border-transparent hover:border-cream-300 hover:bg-cream-50",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-950">
                    {weekLabel(strategy.weekOf)}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${STRATEGY_STATUS_STYLES[strategy.status]}`}
                  >
                    {STRATEGY_STATUS_LABELS[strategy.status]}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-950/45">
                  {strategy.summary}
                </p>
                <p className="mt-1.5 text-[10px] text-ink-950/35">
                  {strategy.slots.length} slot
                  {strategy.slots.length === 1 ? "" : "s"}
                  {strategy.platforms.length > 0
                    ? ` · ${strategy.platforms.map(platformLabel).join(", ")}`
                    : ""}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
