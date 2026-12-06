import type { EngagementSummary } from "@alyph/shared";

export function EngagementStats({
  summary,
}: {
  summary?: EngagementSummary;
}) {
  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-2xl border border-cream-300 bg-white p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/40">
          Inbox
        </p>
        <p className="mt-2 font-display text-2xl font-bold">
          {summary?.total ?? 0}
        </p>
      </div>
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-700/70">
          Need a human
        </p>
        <p className="mt-2 font-display text-2xl font-bold text-amber-800">
          {summary?.needsHuman ?? 0}
        </p>
      </div>
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-700/70">
          Autopilot eligible
        </p>
        <p className="mt-2 font-display text-2xl font-bold text-emerald-800">
          {summary?.autoPublishEligible ?? 0}
        </p>
      </div>
      <div className="rounded-2xl border border-cream-300 bg-white p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/40">
          Analyzed
        </p>
        <p className="mt-2 font-display text-2xl font-bold">
          {summary?.analyzed ?? 0}
        </p>
      </div>
    </section>
  );
}
