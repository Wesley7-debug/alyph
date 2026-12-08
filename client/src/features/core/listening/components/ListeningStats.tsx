import type { ListeningSummary } from "@alyph/shared";
import { cn } from "../../../../lib/utils";

function statTone(
  tone: "total" | "positive" | "neutral" | "negative" | "action" | "human",
): string {
  switch (tone) {
    case "positive":
      return "bg-emerald-50 text-emerald-700";
    case "neutral":
      return "bg-cream-100 text-ink-950/60";
    case "negative":
      return "bg-red-50 text-red-700";
    case "action":
      return "bg-brand-50 text-brand-700";
    case "human":
      return "bg-amber-50 text-amber-700";
    default:
      return "bg-brand-50 text-brand-700";
  }
}

export function ListeningStats({ summary }: { summary?: ListeningSummary }) {
  const stats = [
    { key: "total", label: "All mentions", value: summary?.total ?? 0 },
    { key: "positive", label: "Positive", value: summary?.positive ?? 0 },
    { key: "neutral", label: "Neutral", value: summary?.neutral ?? 0 },
    { key: "negative", label: "Negative", value: summary?.negative ?? 0 },
    { key: "action", label: "Actionable", value: summary?.actionable ?? 0 },
    { key: "human", label: "Need a human", value: summary?.needsHuman ?? 0 },
  ] as const;

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      {stats.map((item) => (
        <div
          key={item.key}
          className="rounded-2xl border border-cream-300 bg-white p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/40">
              {item.label}
            </p>
            <span
              className={cn(
                "grid h-7 w-7 place-items-center rounded-lg text-[10px] font-bold",
                statTone(item.key),
              )}
            >
              {item.value}
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-[-0.04em]">
            {item.value}
          </p>
        </div>
      ))}
    </section>
  );
}
