import type { AnalyticsOverviewResponse } from "@alyph/shared";
import { Eye, Heart, Send, TrendingUp, Users } from "lucide-react";
import { cn } from "../../../lib/utils";
import { formatDate, formatNumber, formatRate } from "../analytics-ui";

interface AnalyticsStatsProps {
  data: AnalyticsOverviewResponse;
  connectedAccounts: number;
}

export function AnalyticsStats({
  data,
  connectedAccounts,
}: AnalyticsStatsProps) {
  const stats = [
    {
      label: "Impressions",
      value: formatNumber(data.totals.impressions, true),
      detail: `${data.totals.postsPublished} published post${data.totals.postsPublished === 1 ? "" : "s"}`,
      icon: Eye,
      tone: "bg-brand-50 text-brand-700",
    },
    {
      label: "Engagements",
      value: formatNumber(data.totals.engagements, true),
      detail: "Likes, replies, reposts and shares",
      icon: Heart,
      tone: "bg-rose-50 text-rose-700",
    },
    {
      label: "Engagement rate",
      value: formatRate(data.totals.engagementRate),
      detail:
        data.totals.impressions > 0
          ? "Engagements ÷ impressions"
          : "Waiting for impression data",
      icon: TrendingUp,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Followers",
      value:
        data.totals.followers === null
          ? "—"
          : formatNumber(data.totals.followers, true),
      detail:
        data.totals.followers === null
          ? "Sync an account to load audience data"
          : `Across ${connectedAccounts} connected account${connectedAccounts === 1 ? "" : "s"}`,
      icon: Users,
      tone: "bg-brand-50 text-brand-700",
    },
    {
      label: "Posts published",
      value: formatNumber(data.totals.postsPublished),
      detail: `${formatDate(data.periodStart)} – ${formatDate(data.periodEnd)}`,
      icon: Send,
      tone: "bg-cream-100 text-ink-950/65",
    },
  ];

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {stats.map(({ label, value, detail, icon: Icon, tone }) => (
        <div
          key={label}
          className="rounded-2xl border border-cream-300 bg-white p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-950/45">{label}</p>
            <span
              className={cn(
                "grid h-7 w-7 place-items-center rounded-lg",
                tone,
              )}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-[-0.04em]">
            {value}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-950/40">
            {detail}
          </p>
        </div>
      ))}
    </section>
  );
}
