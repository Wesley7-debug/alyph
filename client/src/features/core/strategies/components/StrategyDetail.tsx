import type { WeeklyStrategy } from "@alyph/shared";
import { Check, ListChecks, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { StrategySlotCard } from "./StrategySlotCard";
import {
  DAY_LABELS,
  STRATEGY_STATUS_LABELS,
  STRATEGY_STATUS_STYLES,
  platformLabel,
  weekLabel,
} from "../strategies-ui";

function groupByDay(strategy: WeeklyStrategy) {
  return DAY_LABELS.map((label, index) => ({
    label,
    slots: strategy.slots.filter((slot) => slot.dayOfWeek === index + 1),
  })).filter((group) => group.slots.length > 0);
}

export function StrategyDetail({
  strategy,
  approving,
  planning,
  regenerating,
  onApprove,
  onPlan,
  onRegenerate,
}: {
  strategy: WeeklyStrategy;
  approving: boolean;
  planning: boolean;
  regenerating: boolean;
  onApprove: () => void;
  onPlan: () => void;
  onRegenerate: () => void;
}) {
  const groups = groupByDay(strategy);
  const hasUnplannedSlots = strategy.slots.some(
    (slot) => !slot.postId && slot.status !== "SKIPPED",
  );
  const canApprove = strategy.status === "PROPOSED";
  const canPlan =
    (strategy.status === "APPROVED" || strategy.status === "PLANNED") &&
    hasUnplannedSlots;
  const plannedCount = strategy.slots.filter((slot) => slot.postId).length;
  const canRegenerate =
    plannedCount === 0 &&
    (strategy.status === "PROPOSED" || strategy.status === "APPROVED");

  return (
    <section className="rounded-2xl border border-cream-300 bg-white">
      <header className="border-b border-cream-200 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950/35">
              Week of
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-[-0.04em]">
              {weekLabel(strategy.weekOf)}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-ink-950/45">
              <span className="rounded-full border border-cream-300 bg-cream-50 px-2 py-0.5 font-semibold">
                {strategy.slots.length} slot
                {strategy.slots.length === 1 ? "" : "s"}
              </span>
              <span className="rounded-full border border-cream-300 bg-cream-50 px-2 py-0.5 font-semibold">
                {strategy.recommendedFrequency}/week recommended
              </span>
              {strategy.platforms.map((platform) => (
                <span
                  key={platform}
                  className="rounded-full border border-cream-300 bg-cream-50 px-2 py-0.5 font-semibold"
                >
                  {platformLabel(platform)}
                </span>
              ))}
            </div>
          </div>

          <span
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${STRATEGY_STATUS_STYLES[strategy.status]}`}
          >
            {STRATEGY_STATUS_LABELS[strategy.status]}
          </span>
        </div>

        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-950/60">
          {strategy.summary}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {canApprove ? (
            <Button
              type="button"
              size="sm"
              loading={approving}
              disabled={planning}
              onClick={onApprove}
            >
              <Check className="h-4 w-4" />
              Approve &amp; create posts
            </Button>
          ) : null}

          {canPlan ? (
            <Button
              type="button"
              size="sm"
              variant={canApprove ? "outline" : "primary"}
              loading={planning}
              disabled={approving}
              onClick={onPlan}
            >
              <ListChecks className="h-4 w-4" />
              {plannedCount > 0 ? "Create remaining posts" : "Create posts"}
            </Button>
          ) : null}

          {canRegenerate ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={regenerating}
              disabled={approving || planning}
              onClick={onRegenerate}
            >
              <RefreshCw className="h-4 w-4" />
              Regenerate
            </Button>
          ) : null}

          {strategy.aiProvider ? (
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-ink-950/30">
              <Sparkles className="h-3 w-3" />
              {strategy.aiProvider} · {strategy.aiModel ?? "model"}
            </span>
          ) : null}
        </div>
      </header>

      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)]">
        <div className="space-y-4">
          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950/35">
              Objectives
            </h3>
            <ul className="mt-2 space-y-1.5">
              {strategy.objectives.map((objective) => (
                <li
                  key={objective}
                  className="flex gap-2 text-xs leading-relaxed text-ink-950/60"
                >
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-500" />
                  {objective}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950/35">
              Content pillars
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {strategy.pillars.map((pillar) => (
                <span
                  key={pillar}
                  className="rounded-full bg-cream-100 px-2.5 py-1 text-[11px] font-medium text-ink-950/60"
                >
                  {pillar}
                </span>
              ))}
            </div>
          </div>

          {strategy.focus ? (
            <div className="rounded-xl bg-cream-50 p-3">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950/35">
                Your focus
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-950/60">
                {strategy.focus}
              </p>
            </div>
          ) : null}

          <div className="rounded-xl border border-cream-200 p-3 text-[11px] leading-relaxed text-ink-950/45">
            <p>
              {plannedCount}/{strategy.slots.length} slots have posts.
              {strategy.approvedAt
                ? ` Approved ${new Date(strategy.approvedAt).toLocaleDateString()}.`
                : ""}
              {strategy.plannedAt
                ? ` Posts created ${new Date(strategy.plannedAt).toLocaleDateString()}.`
                : ""}
            </p>
            <p className="mt-1.5">
              Slots become drafts when an account is not ready or the planned
              time has passed. Nothing is published until the scheduled time and
              the publishing worker confirms it.
            </p>
          </div>
        </div>

        <div className="space-y-5">
          {groups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-cream-300 p-6 text-center text-xs text-ink-950/40">
              No slots in this strategy.
            </p>
          ) : (
            groups.map((group) => (
              <div key={group.label}>
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950/35">
                  {group.label}
                </h3>
                <div className="mt-2 grid gap-2.5">
                  {group.slots.map((slot) => (
                    <StrategySlotCard key={slot.id} slot={slot} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
