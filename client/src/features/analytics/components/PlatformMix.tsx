import type { AnalyticsPlatformBreakdown } from "@alyph/shared";
import { formatNumber, formatRate } from "../analytics-ui";

interface PlatformMixProps {
  platforms: AnalyticsPlatformBreakdown[];
  totalImpressions: number;
}

export function PlatformMix({ platforms, totalImpressions }: PlatformMixProps) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-5">
      <h2 className="font-display text-lg font-bold tracking-[-0.03em]">
        Platform mix
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
        Normalised performance by platform.
      </p>

      <div className="mt-4 space-y-4">
        {platforms.map((platform) => {
          const share =
            totalImpressions > 0
              ? (platform.impressions / totalImpressions) * 100
              : 0;

          return (
            <div key={platform.platform}>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-ink-950">
                  {platform.label}
                </span>
                <span className="text-ink-950/45">
                  {formatNumber(platform.impressions, true)} impressions
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream-100">
                <div
                  className="h-full rounded-full bg-brand-500"
                  style={{
                    width: `${Math.max(
                      share,
                      platform.postsPublished > 0 ? 3 : 0,
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-1 text-[10px] text-ink-950/40">
                {platform.postsPublished} post
                {platform.postsPublished === 1 ? "" : "s"} ·{" "}
                {formatRate(platform.engagementRate)} engagement rate
                {platform.followers !== null
                  ? ` · ${formatNumber(platform.followers, true)} followers`
                  : ""}
              </p>
            </div>
          );
        })}

        {platforms.length === 0 ? (
          <p className="text-xs text-ink-950/45">No platform data yet.</p>
        ) : null}
      </div>
    </section>
  );
}
