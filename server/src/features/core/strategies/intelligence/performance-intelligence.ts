import type { Prisma } from "@prisma/client";
import type { Platform } from "@alyph/shared";
import { getOrCreateAgentPolicy } from "../../../../agent/agent.policy";
import { readMetricState } from "../../../../agent/agent.state";
import { prisma } from "../../../../infrastructure/database/prisma";
import type {
  PerformanceContext,
  PerformanceMetrics,
  PerformancePost,
} from "./intelligence.types";

const LOOKBACK_DAYS = 90;
const MAX_PUBLICATIONS = 500;
const TOP_POSTS = 5;
const UNDERPERFORMING_POSTS = 3;

function platformOf(value: string): Platform | null {
  return value === "x" || value === "bluesky" || value === "linkedin"
    ? value
    : null;
}

function preview(body: string): string {
  const text = body.replace(/\s+/g, " ").trim();
  return text.length > 200 ? `${text.slice(0, 197)}…` : text;
}

function emptyMetrics(): PerformanceMetrics {
  return {
    impressions: 0,
    engagements: 0,
    likes: 0,
    replies: 0,
    reposts: 0,
    quotes: 0,
    shares: 0,
    engagementRate: null,
  };
}

function rate(impressions: number, engagements: number): number | null {
  return impressions > 0
    ? Number(((engagements / impressions) * 100).toFixed(2))
    : null;
}

function metricsFromSample(
  sample: ReturnType<typeof readMetricState>["posts"][string] | undefined,
): PerformanceMetrics {
  if (!sample) return emptyMetrics();

  return {
    impressions: sample.impressions,
    engagements: sample.engagements,
    likes: sample.likes,
    replies: sample.replies,
    reposts: sample.reposts,
    quotes: sample.quotes,
    shares: sample.shares,
    engagementRate: rate(sample.impressions, sample.engagements),
  };
}

const publicationSelect = {
  id: true,
  platform: true,
  publishedAt: true,
  externalPostId: true,
  externalUrl: true,
  bodyOverride: true,
  post: {
    select: {
      body: true,
      strategySlot: {
        select: {
          topic: true,
          pillar: true,
          objective: true,
          formatType: true,
        },
      },
    },
  },
} satisfies Prisma.PostPublicationSelect;

/**
 * Loads real, measured performance. Before this pass the strategy context
 * always reported `metricsAvailable: false` even when the observation worker
 * had stored metric samples. It now reads the same samples the Analytics page
 * uses and joins them to planned slot metadata so Alyph can learn which topics,
 * pillars and formats actually worked.
 */
export async function loadPerformanceContext(
  userId: string,
  brandId: string,
  now = new Date(),
): Promise<PerformanceContext> {
  const [groups, recent, policy] = await Promise.all([
    prisma.postPublication.groupBy({
      by: ["platform", "status"],
      where: { post: { userId, brandId } },
      _count: { _all: true },
    }),
    prisma.postPublication.findMany({
      where: {
        post: { userId, brandId },
        status: "PUBLISHED",
        publishedAt: {
          not: null,
          gte: new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000),
        },
      },
      orderBy: { publishedAt: "desc" },
      take: MAX_PUBLICATIONS,
      select: publicationSelect,
    }),
    getOrCreateAgentPolicy(userId),
  ]);

  const metricState = readMetricState(policy.metrics);
  const outcomes = {
    published: 0,
    failed: 0,
    needsReview: 0,
    pending: 0,
    cancelled: 0,
  };
  const platformOutcome = new Map<
    string,
    { platform: Platform; published: number; failed: number }
  >();

  for (const group of groups) {
    const count = group._count._all;
    const platform = platformOf(group.platform);
    const entry = platform
      ? platformOutcome.get(group.platform) ?? {
          platform,
          published: 0,
          failed: 0,
        }
      : null;

    if (group.status === "PUBLISHED") {
      outcomes.published += count;
      if (entry) entry.published += count;
    } else if (group.status === "FAILED") {
      outcomes.failed += count;
      if (entry) entry.failed += count;
    } else if (group.status === "NEEDS_REVIEW") {
      outcomes.needsReview += count;
    } else if (group.status === "CANCELLED") {
      outcomes.cancelled += count;
    } else {
      outcomes.pending += count;
    }

    if (entry) platformOutcome.set(group.platform, entry);
  }

  const totals = emptyMetrics();
  const platformMetrics = new Map<
    Platform,
    { impressions: number; engagements: number }
  >();
  const ranked: PerformancePost[] = [];
  const recentPublished: PerformanceContext["recentPublished"] = [];
  let postsWithMetrics = 0;

  for (const publication of recent) {
    const platform = platformOf(publication.platform);
    if (!platform || !publication.publishedAt) continue;

    const externalId = publication.externalPostId;
    const sample = externalId
      ? metricState.posts[`${platform}:${externalId}`]
      : undefined;
    const metrics = metricsFromSample(sample);
    const slot = publication.post.strategySlot;
    const body = publication.bodyOverride ?? publication.post.body;

    if (sample) {
      postsWithMetrics += 1;
      totals.impressions += metrics.impressions;
      totals.engagements += metrics.engagements;
      totals.likes += metrics.likes;
      totals.replies += metrics.replies;
      totals.reposts += metrics.reposts;
      totals.quotes += metrics.quotes;
      totals.shares += metrics.shares;

      const aggregate = platformMetrics.get(platform) ?? {
        impressions: 0,
        engagements: 0,
      };
      aggregate.impressions += metrics.impressions;
      aggregate.engagements += metrics.engagements;
      platformMetrics.set(platform, aggregate);
    }

    const post: PerformancePost = {
      platform,
      publishedAt: publication.publishedAt.toISOString(),
      bodyPreview: preview(body),
      externalUrl: publication.externalUrl,
      metrics,
      formatType: slot?.formatType ?? null,
      pillar: slot?.pillar ?? null,
      topic: slot?.topic ?? null,
      objective: slot?.objective ?? null,
    };

    if (sample) ranked.push(post);

    if (recentPublished.length < 12) {
      recentPublished.push({
        platform,
        publishedAt: publication.publishedAt.toISOString(),
        bodyPreview: preview(body),
        externalUrl: publication.externalUrl,
        topic: slot?.topic ?? null,
        pillar: slot?.pillar ?? null,
        formatType: slot?.formatType ?? null,
        objective: slot?.objective ?? null,
        engagementRate: metrics.engagementRate,
      });
    }
  }

  totals.engagementRate = rate(totals.impressions, totals.engagements);

  const byPlatform = [...platformOutcome.values()]
    .map((entry) => {
      const measured = platformMetrics.get(entry.platform);
      return {
        ...entry,
        impressions: measured?.impressions ?? 0,
        engagements: measured?.engagements ?? 0,
        engagementRate: rate(
          measured?.impressions ?? 0,
          measured?.engagements ?? 0,
        ),
      };
    })
    .sort(
      (left, right) =>
        right.impressions - left.impressions || right.published - left.published,
    );

  // Ranking uses absolute engagement rate, but a post needs a meaningful
  // impression base before it can teach anything. Otherwise a single impression
  // with one like would dominate the list.
  const meaningful = ranked.filter((post) => post.metrics.impressions >= 20);
  const sorted = [...meaningful].sort(
    (left, right) =>
      (right.metrics.engagementRate ?? 0) -
      (left.metrics.engagementRate ?? 0),
  );

  return {
    metricsAvailable: postsWithMetrics > 0,
    coverage: {
      postsPublished: recent.length,
      postsWithMetrics,
    },
    totals,
    publicationOutcomes: outcomes,
    byPlatform,
    topPosts: sorted.slice(0, TOP_POSTS),
    underperformingPosts:
      sorted.length >= 4
        ? sorted.slice(-UNDERPERFORMING_POSTS).reverse()
        : [],
    recentPublished,
  };
}
