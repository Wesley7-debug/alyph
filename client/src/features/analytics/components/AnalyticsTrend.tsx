import type { AnalyticsTrendPoint } from "@alyph/shared";
import { formatNumber } from "../analytics-ui";

function TrendChart({ points }: { points: AnalyticsTrendPoint[] }) {
  const maxImpressions = Math.max(
    1,
    ...points.map((point) => point.impressions),
  );
  const maxEngagements = Math.max(
    1,
    ...points.map((point) => point.engagements),
  );
  const labelEvery = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div className="mt-5 overflow-x-auto pb-1 scrollbar-thin">
      <div className="flex h-48 min-w-[560px] items-end gap-1.5">
        {points.map((point, index) => (
          <div
            key={point.date}
            className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
          >
            <div className="flex h-36 w-full items-end justify-center gap-0.5">
              <div
                className="w-1/2 rounded-t bg-brand-500/90 transition group-hover:bg-brand-600"
                style={{
                  height: `${Math.max(3, (point.impressions / maxImpressions) * 100)}%`,
                }}
                title={`${point.label}: ${formatNumber(point.impressions)} impressions`}
              />
              <div
                className="w-1/2 rounded-t bg-brand-400/90 transition group-hover:bg-brand-500"
                style={{
                  height: `${Math.max(3, (point.engagements / maxEngagements) * 100)}%`,
                }}
                title={`${point.label}: ${formatNumber(point.engagements)} engagements`}
              />
            </div>
            <span className="h-3 text-[9px] font-medium text-ink-950/35">
              {index % labelEvery === 0 || index === points.length - 1
                ? point.label
                : ""}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface AnalyticsTrendProps {
  points: AnalyticsTrendPoint[];
  hasPosts: boolean;
}

export function AnalyticsTrend({ points, hasPosts }: AnalyticsTrendProps) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold tracking-[-0.03em]">
            Performance trend
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
            Daily impressions and engagements for posts published in this
            period.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-medium text-ink-950/45">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-brand-500" />
            Impressions
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-brand-400" />
            Engagements
          </span>
        </div>
      </div>

      {hasPosts ? (
        <TrendChart points={points} />
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-cream-300 bg-cream-50 p-6 text-center text-xs leading-relaxed text-ink-950/45">
          No posts were published in this period, so there is no trend to chart
          yet.
        </div>
      )}
    </section>
  );
}
