import type { AnalyticsPost } from "@alyph/shared";
import { ArrowRight, ArrowUpRight, CalendarClock } from "lucide-react";
import { Link } from "react-router-dom";
import {
  formatDate,
  formatNumber,
  formatRate,
  platformLabel,
  postPreview,
  relativeTime,
} from "../analytics-ui";

function PostsTable({ posts }: { posts: AnalyticsPost[] }) {
  const topPosts = [...posts]
    .sort(
      (left, right) =>
        right.impressions - left.impressions ||
        right.engagements - left.engagements,
    )
    .slice(0, 10);

  return (
    <div className="overflow-x-auto scrollbar-thin">
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-cream-200 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/35">
            <th className="pb-2 pr-4 font-semibold">Post</th>
            <th className="px-3 pb-2 font-semibold">Platform</th>
            <th className="px-3 pb-2 font-semibold">Published</th>
            <th className="px-3 pb-2 text-right font-semibold">Impressions</th>
            <th className="px-3 pb-2 text-right font-semibold">Engagements</th>
            <th className="px-3 pb-2 text-right font-semibold">Rate</th>
            <th className="pb-2 pl-3" />
          </tr>
        </thead>
        <tbody>
          {topPosts.map((post) => (
            <tr
              key={post.publicationId}
              className="border-b border-cream-100 last:border-0"
            >
              <td className="max-w-[320px] py-3 pr-4 align-top">
                <p className="truncate font-medium text-ink-950">
                  {postPreview(post.body) || "Untitled post"}
                </p>
                <p className="mt-1 text-[11px] text-ink-950/40">
                  @{post.accountHandle}
                  {post.hasMetrics
                    ? ` · metrics ${relativeTime(post.metricsCapturedAt)}`
                    : " · not synced"}
                </p>
              </td>
              <td className="px-3 py-3 align-top text-xs text-ink-950/60">
                {platformLabel(post.platform)}
              </td>
              <td className="px-3 py-3 align-top text-xs text-ink-950/55">
                {formatDate(post.publishedAt)}
              </td>
              <td className="px-3 py-3 text-right align-top text-xs font-semibold text-ink-950">
                {formatNumber(post.impressions)}
              </td>
              <td className="px-3 py-3 text-right align-top text-xs font-semibold text-ink-950">
                {formatNumber(post.engagements)}
              </td>
              <td className="px-3 py-3 text-right align-top text-xs font-semibold text-ink-950">
                {formatRate(post.engagementRate)}
              </td>
              <td className="py-3 pl-3 text-right align-top">
                {post.externalUrl ? (
                  <a
                    href={post.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cream-300 text-ink-950/45 transition hover:border-brand-300 hover:text-brand-600"
                    aria-label="Open post"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span className="text-[10px] text-ink-950/30">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NoPosts() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-cream-300 bg-cream-50 p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-ink-950/50">
          <CalendarClock className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-semibold text-ink-950">
            No published posts in this period
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
            Publish or schedule a post, then refresh after it goes live. Audience
            data still appears above.
          </p>
        </div>
      </div>
      <Link
        to="/dashboard/posts"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-cream-300 bg-white px-3 text-xs font-semibold text-ink-950/70 transition hover:bg-cream-100 hover:text-ink-950"
      >
        Open posts
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

export function TopPosts({ posts }: { posts: AnalyticsPost[] }) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold tracking-[-0.03em]">
            Top posts
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
            Published posts ranked by impressions in this period.
          </p>
        </div>
        <Link
          to="/dashboard/posts"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
        >
          View all posts
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="mt-4">
        {posts.length === 0 ? <NoPosts /> : <PostsTable posts={posts} />}
      </div>
    </section>
  );
}
