import { useState } from "react";
import { AlertCircle, Sparkles } from "lucide-react";
import { useBrands } from "../../brands/useBrands";
import { useSocialAccountList } from "../../social-accounts/useSocialAccounts";
import { StrategyDetail } from "./components/StrategyDetail";
import { StrategyGenerator } from "./components/StrategyGenerator";
import { StrategyWeekList } from "./components/StrategyWeekList";
import {
  useApproveStrategy,
  useGenerateStrategy,
  usePlanStrategy,
  useStrategies,
} from "./useStrategies";

export function StrategiesPage() {
  const brandsQuery = useBrands().query;
  const accountsQuery = useSocialAccountList();
  const strategiesQuery = useStrategies({ limit: 20 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const approveMutation = useApproveStrategy();
  const planMutation = usePlanStrategy();
  const regenerateMutation = useGenerateStrategy();

  const brand = brandsQuery.data?.[0] ?? null;
  const accounts = accountsQuery.data ?? [];
  const strategies = strategiesQuery.data ?? [];
  const selected =
    strategies.find((strategy) => strategy.id === selectedId) ??
    strategies[0] ??
    null;

  function handleRegenerate() {
    if (!selected) return;

    regenerateMutation.mutate(
      {
        weekOf: selected.weekOf,
        ...(selected.focus ? { focus: selected.focus } : {}),
        postsPerWeek: Math.max(
          1,
          selected.slots.length || selected.recommendedFrequency || 5,
        ),
        platforms: selected.platforms,
        regenerate: true,
      },
      {
        onSuccess: (strategy) => setSelectedId(strategy.id),
      },
    );
  }

  const generatorLoading = brandsQuery.isLoading || accountsQuery.isLoading;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-950/35">
            <Sparkles className="h-3.5 w-3.5" />
            Strategy
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-[-0.045em] sm:text-3xl">
            Weekly intelligence
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-950/50">
            Turn your brand context, library and real delivery outcomes into a
            weekly plan. Review it, approve it, and Alyph creates the posts.
          </p>
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)]">
        <div className="space-y-4">
          {generatorLoading ? (
            <div className="rounded-2xl border border-cream-300 bg-white p-4">
              <div className="h-4 w-36 animate-pulse rounded bg-cream-200" />
              <div className="mt-3 h-10 animate-pulse rounded-lg bg-cream-100" />
              <div className="mt-3 h-24 animate-pulse rounded-lg bg-cream-100" />
            </div>
          ) : (
            <StrategyGenerator
              brandName={brand?.name ?? null}
              accounts={accounts}
              existing={null}
              onGenerated={(strategy) => setSelectedId(strategy.id)}
            />
          )}

          <StrategyWeekList
            strategies={strategies}
            selectedId={selected?.id ?? null}
            loading={strategiesQuery.isLoading}
            error={strategiesQuery.error}
            onSelect={setSelectedId}
            onRetry={() => void strategiesQuery.refetch()}
          />
        </div>

        <div>
          {!selected ? (
            <section className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-cream-300 bg-white p-6 text-center">
              <div>
                <AlertCircle className="mx-auto h-6 w-6 text-ink-950/20" />
                <p className="mt-2 text-sm font-semibold text-ink-950/55">
                  No plan selected
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-950/40">
                  Generate a week and the plan will appear here for review.
                </p>
              </div>
            </section>
          ) : (
            <StrategyDetail
              strategy={selected}
              approving={approveMutation.isPending}
              planning={planMutation.isPending}
              regenerating={regenerateMutation.isPending}
              onApprove={() => approveMutation.mutate(selected.id)}
              onPlan={() => planMutation.mutate(selected.id)}
              onRegenerate={handleRegenerate}
            />
          )}
        </div>
      </div>
    </div>
  );
}
