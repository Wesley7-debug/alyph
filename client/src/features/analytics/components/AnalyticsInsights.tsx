import type { AnalyticsInsight } from "@alyph/shared";
import { Sparkles } from "lucide-react";

export function AnalyticsInsights({
  insights,
}: {
  insights: AnalyticsInsight[];
}) {
  if (insights.length === 0) return null;

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {insights.map((insight) => (
        <div
          key={insight.key}
          className="rounded-xl border border-cream-300 bg-gradient-to-br from-white to-cream-50 p-4"
        >
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/35">
            <Sparkles className="h-3 w-3" />
            {insight.label}
          </div>
          <p className="mt-2 text-sm font-semibold text-ink-950">
            {insight.value}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-950/45">
            {insight.detail}
          </p>
        </div>
      ))}
    </section>
  );
}
