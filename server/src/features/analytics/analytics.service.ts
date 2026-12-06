import type { Prisma, SocialAccount } from "@prisma/client";
import type {
  AnalyticsAccountBreakdown,
  AnalyticsCapability,
  AnalyticsInsight,
  AnalyticsMetrics,
  AnalyticsOverviewResponse,
  AnalyticsPeriod,
  AnalyticsPlatformBreakdown,
  AnalyticsPost,
  AnalyticsRefreshResponse,
  AnalyticsTotals,
  AnalyticsTrendPoint,
  Platform,
} from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import {
  AGENT_ACCOUNT_METRIC_BUCKET_MS,
  AGENT_METRIC_BUCKET_MS,
  type AgentAccountMetricSample,
  type AgentMetricState,
  type AgentPostMetricSample,
} from "../../agent/agent.types";
import { getOrCreateAgentPolicy } from "../../agent/agent.policy";
import { pruneMetricState, readMetricState } from "../../agent/agent.state";
import { prisma } from "../../infrastructure/database/prisma";
import { logger } from "../../infrastructure/logging/logger";
import type { AccountCapabilities } from "../../integrations/social-platforms/platform.types";
import { resolveAccountCapabilities } from "../../integrations/social-platforms/platform.capabilities";
import { getSocialProvider } from "../../integrations/social-platforms/platform.registry";

const log = logger.child({ module: "analytics" });

const PERIOD_DAYS: Record<AnalyticsPeriod, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

const MAX_PUBLICATIONS = 500;
const MAX_POSTS_PER_ACCOUNT = 50;
const METRIC_RETENTION_MS = 35 * 24 * 60 * 60 * 1000;
const CACHE_TTL_MS = 30 * 60 * 1000;

const PLATFORM_LABELS: Record<Platform, string> = {
  x: "X",
  bluesky: "Bluesky",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
};

const publicationSelect = {
  id: true,
  postId: true,
  socialAccountId: true,
  platform: true,
  accountHandle: true,
  bodyOverride: true,
  externalPostId: true,
  externalUrl: true,
  publishedAt: true,
  post: { select: { body: true } },
} satisfies Prisma.PostPublicationSelect;

type MetricAccumulator = Omit<AnalyticsMetrics, "engagementRate">;

interface PlatformAggregate extends MetricAccumulator {
  platform: Platform;
  accounts: number;
  postsPublished: number;
  followers: number;
  followerSamples: number;
}

interface AccountAggregate extends MetricAccumulator {
  socialAccountId: string | null;
  platform: Platform;
  handle: string;
  connected: boolean;
  canReadPostMetrics: boolean;
  canReadAccountMetrics: boolean;
  reason: string | null;
  followers: number | null;
  following: number | null;
  postsPublished: number;
}

interface PeriodWindow {
  start: Date;
  end: Date;
}

function toPlatform(value: string): Platform | null {
  return PLATFORMS.includes(value as Platform) ? (value as Platform) : null;
}

function platformLabel(platform: Platform): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

function periodWindow(period: AnalyticsPeriod, now: Date): PeriodWindow {
  return {
    start: new Date(now.getTime() - PERIOD_DAYS[period] * 24 * 60 * 60 * 1000),
    end: now,
  };
}

function emptyAccumulator(): MetricAccumulator {
  return {
    impressions: 0,
    engagements: 0,
    likes: 0,
    replies: 0,
    reposts: 0,
    quotes: 0,
    shares: 0,
  };
}

function addMetrics(
  target: MetricAccumulator,
  metrics: Pick<
    MetricAccumulator,
    "impressions" | "engagements" | "likes" | "replies" | "reposts" | "quotes" | "shares"
  >,
): void {
  target.impressions += metrics.impressions;
  target.engagements += metrics.engagements;
  target.likes += metrics.likes;
  target.replies += metrics.replies;
  target.reposts += metrics.reposts;
  target.quotes += metrics.quotes;
  target.shares += metrics.shares;
}

function engagementRate(impressions: number, engagements: number): number | null {
  if (impressions <= 0) return null;
  return Number(((engagements / impressions) * 100).toFixed(2));
}

function finalizeMetrics(accumulator: MetricAccumulator): AnalyticsMetrics {
  return {
    ...accumulator,
    engagementRate: engagementRate(
      accumulator.impressions,
      accumulator.engagements,
    ),
  };
}

function metricsFromSample(
  sample: AgentPostMetricSample | undefined,
): AnalyticsMetrics {
  if (!sample) return finalizeMetrics(emptyAccumulator());

  return finalizeMetrics({
    impressions: sample.impressions,
    engagements: sample.engagements,
    likes: sample.likes,
    replies: sample.replies,
    reposts: sample.reposts,
    quotes: sample.quotes,
    shares: sample.shares,
  });
}

function findAccountSample(
  state: AgentMetricState,
  platform: Platform,
  handle: string,
  socialAccountId: string | null,
): AgentAccountMetricSample | null {
  const direct = state.accounts[`${platform}:${handle}`];
  if (direct) return direct;

  if (!socialAccountId) return null;

  for (const sample of Object.values(state.accounts)) {
    if (sample.socialAccountId === socialAccountId) return sample;
  }

  return null;
}

function accountCanRefresh(
  account: SocialAccount,
  capabilities: AccountCapabilities,
): boolean {
  const platform = toPlatform(account.platform);
  if (!platform || account.status !== "CONNECTED") return false;

  const provider = getSocialProvider(platform);
  if (!provider) return false;

  return (
    (capabilities.canReadPostMetrics && Boolean(provider.readPostMetrics)) ||
    (capabilities.canReadAccountMetrics && Boolean(provider.readAccountMetrics))
  );
}

function bucketDay(value: Date): string {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  )
    .toISOString()
    .slice(0, 10);
}

function dayLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function countLabel(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
    notation: value >= 10_000 ? "compact" : "standard",
  }).format(value);
}

function buildTrend(
  window: PeriodWindow,
  posts: AnalyticsPost[],
): AnalyticsTrendPoint[] {
  const start = new Date(
    Date.UTC(
      window.start.getUTCFullYear(),
      window.start.getUTCMonth(),
      window.start.getUTCDate(),
    ),
  );
  const end = new Date(
    Date.UTC(
      window.end.getUTCFullYear(),
      window.end.getUTCMonth(),
      window.end.getUTCDate(),
    ),
  );

  const buckets = new Map<
    string,
    { postsPublished: number; impressions: number; engagements: number }
  >();

  for (
    let day = start;
    day.getTime() <= end.getTime();
    day = new Date(day.getTime() + 24 * 60 * 60 * 1000)
  ) {
    buckets.set(bucketDay(day), {
      postsPublished: 0,
      impressions: 0,
      engagements: 0,
    });
  }

  for (const post of posts) {
    if (!post.publishedAt) continue;
    const date = new Date(post.publishedAt);
    if (!Number.isFinite(date.getTime())) continue;

    const bucket = buckets.get(bucketDay(date));
    if (!bucket) continue;

    bucket.postsPublished += 1;
    bucket.impressions += post.impressions;
    bucket.engagements += post.engagements;
  }

  return [...buckets.entries()].map(([date, bucket]) => ({
    date,
    label: dayLabel(new Date(`${date}T00:00:00.000Z`)),
    ...bucket,
  }));
}

function buildInsights(
  totals: AnalyticsTotals,
  platforms: AnalyticsPlatformBreakdown[],
  accounts: AnalyticsAccountBreakdown[],
  posts: AnalyticsPost[],
): AnalyticsInsight[] {
  const insights: AnalyticsInsight[] = [];
  const topPlatform = [...platforms]
    .filter((platform) => platform.postsPublished > 0)
    .sort(
      (left, right) =>
        right.impressions - left.impressions ||
        right.engagements - left.engagements,
    )[0];

  if (topPlatform) {
    insights.push({
      key: "top_platform",
      label: "Top platform",
      value: topPlatform.label,
      detail: `${countLabel(topPlatform.impressions)} impressions from ${topPlatform.postsPublished} post${topPlatform.postsPublished === 1 ? "" : "s"}.`,
    });
  }

  const dayStats = new Map<string, { posts: number; engagements: number }>();
  for (const post of posts) {
    if (!post.publishedAt) continue;

    const day = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      timeZone: "UTC",
    }).format(new Date(post.publishedAt));
    const current = dayStats.get(day) ?? { posts: 0, engagements: 0 };
    current.posts += 1;
    current.engagements += post.engagements;
    dayStats.set(day, current);
  }

  const bestDay = [...dayStats.entries()]
    .filter(([, value]) => value.posts > 0)
    .sort(
      (left, right) =>
        right[1].engagements / right[1].posts -
        left[1].engagements / left[1].posts,
    )[0];

  if (bestDay) {
    const [day, value] = bestDay;
    insights.push({
      key: "best_day",
      label: "Best day",
      value: day,
      detail: `${(value.engagements / value.posts).toFixed(1)} average engagements per post across ${value.posts} post${value.posts === 1 ? "" : "s"}.`,
    });
  }

  if (totals.followers !== null) {
    const reportingAccounts = accounts.filter(
      (account) => account.followers !== null,
    ).length;
    insights.push({
      key: "audience",
      label: "Audience",
      value: countLabel(totals.followers),
      detail: `${reportingAccounts} connected account${reportingAccounts === 1 ? "" : "s"} reporting follower counts.`,
    });
  }

  if (posts.length > 0) {
    const synced = posts.filter((post) => post.hasMetrics).length;
    insights.push({
      key: "coverage",
      label: "Metric coverage",
      value: `${synced}/${posts.length}`,
      detail: "Published posts with platform metrics in this period.",
    });
  }

  return insights;
}

function buildNotices(
  accounts: SocialAccount[],
  capabilities: Map<string, AccountCapabilities>,
  posts: AnalyticsPost[],
  skippedPlatforms: Set<string>,
): string[] {
  const notices = new Set<string>();
  const connected = accounts.filter((account) => account.status === "CONNECTED");

  if (connected.length === 0) {
    notices.add(
      "Connect an X or Bluesky account to start collecting analytics.",
    );
  }

  for (const account of accounts) {
    const caps = capabilities.get(account.id);
    if (!caps) continue;

    if (account.status !== "CONNECTED") {
      notices.add(
        `@${account.handle} is disconnected. Reconnect it to restore analytics.`,
      );
      continue;
    }

    if (!caps.canReadPostMetrics) {
      notices.add(
        `@${account.handle}: ${caps.reasons.canReadPostMetrics ?? caps.reasons.canReadAccountMetrics ?? "Turn on Analytics for this account to fetch performance metrics."}`,
      );
    }
  }

  if (posts.length === 0) {
    notices.add("No posts were published in this period.");
  } else if (posts.some((post) => !post.hasMetrics)) {
    notices.add(
      "Some posts have not been synced yet. Refresh analytics to fetch their latest metrics.",
    );
  }

  if (skippedPlatforms.size > 0) {
    notices.add(
      `Analytics is not available for ${[...skippedPlatforms].join(", ")} yet.`,
    );
  }

  return [...notices];
}

function metricBucketStart(timestamp: number, bucketMs: number): Date {
  return new Date(Math.floor(timestamp / bucketMs) * bucketMs);
}

async function buildAnalyticsOverview(
  userId: string,
  period: AnalyticsPeriod,
  now: Date,
): Promise<AnalyticsOverviewResponse> {
  const policy = await getOrCreateAgentPolicy(userId);
  const window = periodWindow(period, now);
  const metricState = readMetricState(policy.metrics);

  const accounts = await prisma.socialAccount.findMany({
    where: { userId },
    orderBy: { connectedAt: "asc" },
  });

  const capabilities = new Map<string, AccountCapabilities>();
  for (const account of accounts) {
    capabilities.set(account.id, resolveAccountCapabilities(account));
  }

  const publications = await prisma.postPublication.findMany({
    where: {
      post: { brandId: policy.brandId, userId },
      status: "PUBLISHED",
      externalPostId: { not: null },
      publishedAt: { gte: window.start, lte: window.end },
    },
    select: publicationSelect,
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: MAX_PUBLICATIONS,
  });

  const skippedPlatforms = new Set<string>();
  const posts: AnalyticsPost[] = [];

  for (const publication of publications) {
    const platform = toPlatform(publication.platform);
    if (!platform || !publication.externalPostId) {
      skippedPlatforms.add(publication.platform);
      continue;
    }

    const sample =
      metricState.posts[`${platform}:${publication.externalPostId}`];
    const metrics = metricsFromSample(sample);
    const body = (publication.bodyOverride ?? publication.post.body).trim();

    posts.push({
      publicationId: publication.id,
      postId: publication.postId,
      platform,
      socialAccountId: publication.socialAccountId,
      accountHandle: publication.accountHandle,
      externalPostId: publication.externalPostId,
      externalUrl: publication.externalUrl,
      body,
      publishedAt: publication.publishedAt?.toISOString() ?? null,
      impressions: metrics.impressions,
      likes: metrics.likes,
      replies: metrics.replies,
      reposts: metrics.reposts,
      quotes: metrics.quotes,
      shares: metrics.shares,
      engagements: metrics.engagements,
      engagementRate: metrics.engagementRate,
      hasMetrics: Boolean(sample),
      metricsCapturedAt: sample?.capturedAt ?? null,
    });
  }

  const totalsAccumulator = emptyAccumulator();
  for (const post of posts) {
    addMetrics(totalsAccumulator, post);
  }

  let followerTotal = 0;
  let followingTotal = 0;
  let followerSamples = 0;
  let followingSamples = 0;

  for (const account of accounts) {
    const platform = toPlatform(account.platform);
    if (!platform || account.status !== "CONNECTED") continue;

    const sample = findAccountSample(
      metricState,
      platform,
      account.handle,
      account.id,
    );
    if (!sample) continue;

    followerTotal += sample.followers;
    followingTotal += sample.following;
    followerSamples += 1;
    followingSamples += 1;
  }

  const totals: AnalyticsTotals = {
    ...finalizeMetrics(totalsAccumulator),
    postsPublished: posts.length,
    followers: followerSamples > 0 ? followerTotal : null,
    following: followingSamples > 0 ? followingTotal : null,
  };

  const platformMap = new Map<Platform, PlatformAggregate>();
  const platformAggregate = (platform: Platform): PlatformAggregate => {
    const existing = platformMap.get(platform);
    if (existing) return existing;

    const aggregate: PlatformAggregate = {
      platform,
      ...emptyAccumulator(),
      accounts: 0,
      postsPublished: 0,
      followers: 0,
      followerSamples: 0,
    };
    platformMap.set(platform, aggregate);
    return aggregate;
  };

  for (const account of accounts) {
    const platform = toPlatform(account.platform);
    if (!platform) continue;

    const aggregate = platformAggregate(platform);
    aggregate.accounts += 1;

    const sample = findAccountSample(
      metricState,
      platform,
      account.handle,
      account.id,
    );
    if (sample && account.status === "CONNECTED") {
      aggregate.followers += sample.followers;
      aggregate.followerSamples += 1;
    }
  }

  for (const post of posts) {
    const aggregate = platformAggregate(post.platform);
    aggregate.postsPublished += 1;
    addMetrics(aggregate, post);
  }

  const platforms: AnalyticsPlatformBreakdown[] = [...platformMap.values()]
    .map((aggregate) => ({
      platform: aggregate.platform,
      label: platformLabel(aggregate.platform),
      accounts: aggregate.accounts,
      postsPublished: aggregate.postsPublished,
      ...finalizeMetrics(aggregate),
      followers:
        aggregate.followerSamples > 0 ? aggregate.followers : null,
    }))
    .sort(
      (left, right) =>
        right.impressions - left.impressions ||
        right.postsPublished - left.postsPublished,
    );

  const accountMap = new Map<string, AccountAggregate>();
  const accountIdByHandle = new Map(
    accounts.map((account) => [
      `${account.platform}:${account.handle}`,
      account.id,
    ]),
  );
  const accountKey = (
    socialAccountId: string | null,
    platform: Platform,
    handle: string,
  ) =>
    socialAccountId ??
    accountIdByHandle.get(`${platform}:${handle}`) ??
    `unlinked:${platform}:${handle}`;

  for (const account of accounts) {
    const platform = toPlatform(account.platform);
    if (!platform) continue;

    const caps = capabilities.get(account.id);
    const sample = findAccountSample(
      metricState,
      platform,
      account.handle,
      account.id,
    );

    accountMap.set(account.id, {
      socialAccountId: account.id,
      platform,
      handle: account.handle,
      connected: account.status === "CONNECTED",
      canReadPostMetrics: caps?.canReadPostMetrics ?? false,
      canReadAccountMetrics: caps?.canReadAccountMetrics ?? false,
      reason:
        caps?.canReadPostMetrics
          ? null
          : caps?.reasons.canReadPostMetrics ??
            caps?.reasons.canReadAccountMetrics ??
            "Analytics is unavailable for this account.",
      followers: sample?.followers ?? null,
      following: sample?.following ?? null,
      postsPublished: 0,
      ...emptyAccumulator(),
    });
  }

  for (const post of posts) {
    const key = accountKey(
      post.socialAccountId,
      post.platform,
      post.accountHandle,
    );
    let aggregate = accountMap.get(key);

    if (!aggregate) {
      const caps = post.socialAccountId
        ? capabilities.get(post.socialAccountId)
        : undefined;

      aggregate = {
        socialAccountId: post.socialAccountId,
        platform: post.platform,
        handle: post.accountHandle,
        connected: false,
        canReadPostMetrics: caps?.canReadPostMetrics ?? false,
        canReadAccountMetrics: caps?.canReadAccountMetrics ?? false,
        reason: caps?.reasons.canReadPostMetrics ?? "This account is no longer connected.",
        followers: null,
        following: null,
        postsPublished: 0,
        ...emptyAccumulator(),
      };
      accountMap.set(key, aggregate);
    }

    aggregate.postsPublished += 1;
    addMetrics(aggregate, post);
  }

  const accountBreakdown: AnalyticsAccountBreakdown[] = [
    ...accountMap.values(),
  ]
    .map((aggregate) => ({
      socialAccountId: aggregate.socialAccountId,
      platform: aggregate.platform,
      handle: aggregate.handle,
      connected: aggregate.connected,
      canReadPostMetrics: aggregate.canReadPostMetrics,
      canReadAccountMetrics: aggregate.canReadAccountMetrics,
      reason: aggregate.reason,
      followers: aggregate.followers,
      following: aggregate.following,
      postsPublished: aggregate.postsPublished,
      ...finalizeMetrics(aggregate),
    }))
    .sort(
      (left, right) =>
        right.impressions - left.impressions ||
        right.postsPublished - left.postsPublished ||
        left.handle.localeCompare(right.handle),
    );

  const trend = buildTrend(window, posts);

  const capabilityRows: AnalyticsCapability[] = accounts.flatMap((account) => {
    const platform = toPlatform(account.platform);
    if (!platform) return [];

    const caps = capabilities.get(account.id);
    if (!caps) return [];

    return [{
      socialAccountId: account.id,
      platform,
      handle: account.handle,
      connected: account.status === "CONNECTED",
      canReadPostMetrics: caps.canReadPostMetrics,
      canReadAccountMetrics: caps.canReadAccountMetrics,
      reason: caps.canReadPostMetrics
        ? null
        : caps.reasons.canReadPostMetrics ??
          caps.reasons.canReadAccountMetrics ??
          "Analytics is unavailable for this account.",
    }];
  });

  const canRefresh = accounts.some((account) => {
    const caps = capabilities.get(account.id);
    return caps ? accountCanRefresh(account, caps) : false;
  });

  const capturedTimes = [
    ...posts.flatMap((post) =>
      post.metricsCapturedAt ? [post.metricsCapturedAt] : []
    ),
    ...accounts.flatMap((account) => {
      const platform = toPlatform(account.platform);
      if (!platform) return [];

      const sample = findAccountSample(
        metricState,
        platform,
        account.handle,
        account.id,
      );
      return sample ? [sample.capturedAt] : [];
    }),
  ];

  const capturedTimestamps = capturedTimes
    .map((value) => Date.parse(value))
    .filter((value) => Number.isFinite(value));
  const lastSyncedAt =
    capturedTimestamps.length > 0
      ? new Date(Math.max(...capturedTimestamps)).toISOString()
      : null;

  const hasPostMetrics = posts.some((post) => post.hasMetrics);
  const hasAccountMetrics = accounts.some((account) => {
    const platform = toPlatform(account.platform);
    return Boolean(
      platform &&
        findAccountSample(metricState, platform, account.handle, account.id),
    );
  });
  const hasMetrics = hasPostMetrics || hasAccountMetrics;
  const missesPostMetrics = posts.length > 0 && !hasPostMetrics;
  const partiallySynced =
    posts.length > 0 && posts.some((post) => !post.hasMetrics);

  const cacheStatus: AnalyticsOverviewResponse["cacheStatus"] =
    !hasMetrics || missesPostMetrics
      ? "empty"
      : partiallySynced ||
          !lastSyncedAt ||
          now.getTime() - Date.parse(lastSyncedAt) > CACHE_TTL_MS
        ? "stale"
        : "fresh";

  return {
    period,
    periodStart: window.start.toISOString(),
    periodEnd: window.end.toISOString(),
    generatedAt: now.toISOString(),
    lastSyncedAt,
    cacheStatus,
    totals,
    platforms,
    accounts: accountBreakdown,
    posts,
    trend,
    capabilities: capabilityRows,
    insights: buildInsights(totals, platforms, accountBreakdown, posts),
    notices: buildNotices(accounts, capabilities, posts, skippedPlatforms),
    canRefresh,
  };
}

/**
 * Reads the analytics overview from the database and the metric JSON already
 * stored on `AgentPolicy`. It never calls a provider, so the page stays fast
 * and a failed platform API cannot block the whole dashboard.
 */
export function getAnalyticsOverview(
  userId: string,
  period: AnalyticsPeriod,
): Promise<AnalyticsOverviewResponse> {
  return buildAnalyticsOverview(userId, period, new Date());
}

/**
 * Refreshes post/account metrics for the selected period from each provider
 * that the account has opted into and is actually allowed to call. Results are
 * merged into `AgentPolicy.metrics`; no analytics-specific table is created.
 */
export async function refreshAnalytics(
  userId: string,
  period: AnalyticsPeriod,
): Promise<AnalyticsRefreshResponse> {
  const now = new Date();
  const window = periodWindow(period, now);
  const policy = await getOrCreateAgentPolicy(userId);
  const metricState = readMetricState(policy.metrics);

  const accounts = await prisma.socialAccount.findMany({
    where: { userId, status: "CONNECTED" },
    orderBy: { connectedAt: "asc" },
  });

  let postsUpdated = 0;
  let accountsUpdated = 0;
  const errors: string[] = [];
  const notices: string[] = [];

  for (const account of accounts) {
    const platform = toPlatform(account.platform);
    if (!platform) continue;

    const provider = getSocialProvider(platform);
    if (!provider) continue;

    const capabilities = resolveAccountCapabilities(account);

    if (capabilities.canReadPostMetrics && provider.readPostMetrics) {
      const publications = await prisma.postPublication.findMany({
        where: {
          socialAccountId: account.id,
          platform,
          status: "PUBLISHED",
          externalPostId: { not: null },
          publishedAt: { gte: window.start, lte: window.end },
        },
        select: {
          id: true,
          externalPostId: true,
          bodyOverride: true,
          post: { select: { body: true } },
        },
        orderBy: { publishedAt: "desc" },
        take: MAX_POSTS_PER_ACCOUNT,
      });

      const publicationByExternalId = new Map<
        string,
        (typeof publications)[number]
      >();
      for (const publication of publications) {
        if (publication.externalPostId) {
          publicationByExternalId.set(
            publication.externalPostId,
            publication,
          );
        }
      }

      const externalIds = [...publicationByExternalId.keys()];

      if (externalIds.length > 0) {
        try {
          const result = await provider.readPostMetrics({
            userId,
            accountId: account.id,
            externalPostIds: externalIds,
          });
          const capturedAt = metricBucketStart(
            now.getTime(),
            AGENT_METRIC_BUCKET_MS,
          );

          for (const metric of result.metrics) {
            const publication = publicationByExternalId.get(
              metric.externalPostId,
            );
            if (!publication) continue;

            metricState.posts[`${platform}:${metric.externalPostId}`] = {
              platform,
              externalPostId: metric.externalPostId,
              publicationId: publication.id,
              body: (
                publication.bodyOverride ??
                publication.post.body ??
                ""
              ).trim(),
              capturedAt: capturedAt.toISOString(),
              impressions: metric.impressions,
              likes: metric.likes,
              replies: metric.replies,
              reposts: metric.reposts,
              quotes: metric.quotes,
              shares: metric.shares,
              engagements:
                metric.likes +
                metric.replies +
                metric.reposts +
                metric.quotes +
                metric.shares,
              raw: (metric.raw ?? null) as Record<string, unknown> | null,
            };
            postsUpdated += 1;
          }

          if (result.notice) {
            notices.push(
              `${platformLabel(platform)} (@${account.handle}): ${result.notice}`,
            );
          }
        } catch (error) {
          log.warn("Analytics could not refresh post metrics", {
            userId,
            accountId: account.id,
            platform,
            error: error instanceof Error ? error.message : error,
          });
          errors.push(
            `${platformLabel(platform)} (@${account.handle}) post metrics could not be refreshed.`,
          );
        }
      }
    }

    if (capabilities.canReadAccountMetrics && provider.readAccountMetrics) {
      try {
        const result = await provider.readAccountMetrics({
          userId,
          accountId: account.id,
        });

        if (result.metric) {
          const capturedAt = metricBucketStart(
            now.getTime(),
            AGENT_ACCOUNT_METRIC_BUCKET_MS,
          );

          metricState.accounts[`${platform}:${account.handle}`] = {
            platform,
            accountHandle: account.handle,
            socialAccountId: account.id,
            capturedAt: capturedAt.toISOString(),
            followers: result.metric.followers,
            following: result.metric.following,
            posts: result.metric.posts,
            raw: (result.metric.raw ?? null) as Record<string, unknown> | null,
          };
          accountsUpdated += 1;
        }

        if (result.notice) {
          notices.push(
            `${platformLabel(platform)} (@${account.handle}): ${result.notice}`,
          );
        }
      } catch (error) {
        log.warn("Analytics could not refresh account metrics", {
          userId,
          accountId: account.id,
          platform,
          error: error instanceof Error ? error.message : error,
        });
        errors.push(
          `${platformLabel(platform)} (@${account.handle}) account metrics could not be refreshed.`,
        );
      }
    }
  }

  const nextMetrics = pruneMetricState(
    metricState,
    now,
    METRIC_RETENTION_MS,
  );

  await prisma.agentPolicy.update({
    where: { id: policy.id },
    data: {
      metrics: nextMetrics as unknown as Prisma.InputJsonValue,
    },
  });

  const overview = await buildAnalyticsOverview(userId, period, now);

  return {
    ...overview,
    notices: [...new Set([...overview.notices, ...notices])],
    refresh: {
      postsUpdated,
      accountsUpdated,
      errors,
    },
  };
}
