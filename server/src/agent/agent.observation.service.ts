import type { Prisma } from "@prisma/client";
import type { Platform } from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import { env } from "../config/env";
import { prisma } from "../infrastructure/database/prisma";
import { logger } from "../infrastructure/logging/logger";
import { getSocialProvider } from "../integrations/social-platforms/platform.registry";
import { resolveAccountCapabilities } from "../integrations/social-platforms/platform.capabilities";
import { isPlatformAllowedForPlan } from "../features/billing/platform-access";
import { getOrCreateAgentPolicy } from "./agent.policy";
import {
  readMetricState,
  readObservationSnapshots,
  pruneMetricState,
} from "./agent.state";
import {
  AGENT_ACCOUNT_METRIC_BUCKET_MS,
  AGENT_INITIAL_LOOKBACK_MS,
  AGENT_METRIC_BUCKET_MS,
  AGENT_TASK_KINDS,
  type AgentAccountMetricSample,
  type AgentMetricState,
  type AgentObservationSnapshot,
  type AgentPostMetricSample,
} from "./agent.types";

const log = logger.child({ module: "agent-observation" });
const MAX_MENTIONS_PER_ACCOUNT = 50;
const MAX_POSTS_PER_ACCOUNT = 50;
const POST_METRIC_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;
const METRIC_RETENTION_MS = 35 * 24 * 60 * 60 * 1000;

export interface AgentObservationStats {
  accounts: number;
  accountsObserved: number;
  mentions: number;
  observationsCreated: number;
  observationsUpdated: number;
  postMetrics: number;
  accountMetrics: number;
  observations: AgentObservationSnapshot[];
  errors: Array<{ platform: string; accountId: string; message: string }>;
}

function toPlatform(value: string): Platform | null {
  return PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : null;
}

function bucketStart(timestamp: number, bucketMs: number): Date {
  return new Date(Math.floor(timestamp / bucketMs) * bucketMs);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Observation failed.";
}

async function loadRecentObservationKeys(
  brandId: string,
  now: Date,
): Promise<Set<string>> {
  const tasks = await prisma.agentTask.findMany({
    where: {
      brandId,
      kind: AGENT_TASK_KINDS.observe,
      status: "SUCCEEDED",
      finishedAt: { gte: new Date(now.getTime() - AGENT_INITIAL_LOOKBACK_MS) },
    },
    orderBy: { finishedAt: "desc" },
    take: 20,
    select: { result: true },
  });

  const keys = new Set<string>();
  for (const task of tasks) {
    for (const observation of readObservationSnapshots(task.result)) {
      keys.add(observation.key);
    }
  }

  return keys;
}

/**
 * Observes the brand's own connected accounts. It only calls endpoints the
 * account's granted scopes and opt-ins actually allow; unsupported platforms are
 * skipped and reported rather than silently treated as empty.
 *
 * Observation snapshots and metric samples are returned to the runner, which
 * stores them on the task result and policy JSON. No separate observation or
 * metric tables are required.
 */
export async function observeBrand(
  userId: string,
  brandId: string,
): Promise<AgentObservationStats> {
  const now = new Date();
  const policy = await getOrCreateAgentPolicy(userId);
  const stats: AgentObservationStats = {
    accounts: 0,
    accountsObserved: 0,
    mentions: 0,
    observationsCreated: 0,
    observationsUpdated: 0,
    postMetrics: 0,
    accountMetrics: 0,
    observations: [],
    errors: [],
  };

  const metricState: AgentMetricState = readMetricState(policy.metrics);
  const observations = new Map<string, AgentObservationSnapshot>();
  const knownObservationKeys = await loadRecentObservationKeys(brandId, now);
  const lastXObservedAt = metricState.platformsObservedAt.x;
  const lastXObservedAtMs = lastXObservedAt
    ? Date.parse(lastXObservedAt)
    : Number.NaN;
  const xObservationDue =
    !Number.isFinite(lastXObservedAtMs) ||
    now.getTime() - lastXObservedAtMs >=
      env.X_OBSERVE_INTERVAL_MINUTES * 60_000 * 0.9;

  const accounts = await prisma.socialAccount.findMany({
    where: { userId, status: "CONNECTED" },
    orderBy: { connectedAt: "asc" },
  });

  stats.accounts = accounts.length;
  const xPlanAllowed = accounts.some((account) => account.platform === "x")
    ? await isPlatformAllowedForPlan(userId, "x")
    : true;

  if (accounts.length === 0) {
    await prisma.agentPolicy.update({
      where: { id: policy.id },
      data: { lastObservedAt: now },
    });
    return stats;
  }

  const earliest = new Date(
    Math.max(
      policy.lastObservedAt?.getTime() ?? 0,
      now.getTime() - AGENT_INITIAL_LOOKBACK_MS,
    ),
  );

  for (const account of accounts) {
    const platform = toPlatform(account.platform);
    if (!platform) {
      stats.errors.push({
        platform: account.platform,
        accountId: account.id,
        message: "This platform is not supported by the agent yet.",
      });
      continue;
    }

    const provider = getSocialProvider(platform);
    if (!provider) {
      stats.errors.push({
        platform,
        accountId: account.id,
        message: `The ${platform} provider is not registered.`,
      });
      continue;
    }

    // X is billed per read and is Pro-only. Skip its paid calls until the slow
    // X cursor is due; Bluesky keeps the user's normal observation cadence.
    if (platform === "x" && (!xPlanAllowed || !xObservationDue)) {
      continue;
    }

    const capabilities = resolveAccountCapabilities(account);
    const mentionLimit =
      platform === "x" ? env.X_OBSERVE_MAX_MENTIONS : MAX_MENTIONS_PER_ACCOUNT;
    const postLimit =
      platform === "x" ? env.X_OBSERVE_MAX_POSTS : MAX_POSTS_PER_ACCOUNT;
    let observed = false;

    if (capabilities.canReadMentions && provider.readOwnMentions) {
      try {
        const result = await provider.readOwnMentions({
          userId,
          accountId: account.id,
          since: earliest,
          maxResults: mentionLimit,
        });

        stats.mentions += result.mentions.length;

        for (const mention of result.mentions) {
          const key = `mention:${platform}:${mention.externalId}`;

          const snapshot: AgentObservationSnapshot = {
            key,
            platform,
            kind: "mention",
            externalId: mention.externalId,
            author: mention.author ?? null,
            authorHandle: mention.authorHandle ?? null,
            text: mention.text ?? null,
            url: mention.url ?? null,
            observedAt: now.toISOString(),
            sourcePublishedAt: mention.postedAt?.toISOString() ?? null,
            metrics: {
              likes: mention.likeCount,
              replies: mention.replyCount,
              reposts: mention.repostCount,
              quotes: mention.quoteCount,
              shares: mention.shareCount,
              language: mention.language,
            },
            payload: (mention.metadata ?? null) as
              | Record<string, unknown>
              | null,
          };

          if (knownObservationKeys.has(key)) {
            stats.observationsUpdated += 1;
          } else {
            knownObservationKeys.add(key);
            stats.observationsCreated += 1;
          }

          observations.set(key, snapshot);
        }

        observed = true;
      } catch (error) {
        stats.errors.push({
          platform,
          accountId: account.id,
          message: errorMessage(error),
        });
        log.warn("Agent could not observe mentions", {
          userId,
          brandId,
          platform,
          error: errorMessage(error),
        });
      }
    }

    if (capabilities.canReadPostMetrics && provider.readPostMetrics) {
      try {
        const publications = await prisma.postPublication.findMany({
          where: {
            socialAccountId: account.id,
            platform,
            status: "PUBLISHED",
            externalPostId: { not: null },
            publishedAt: { gte: new Date(now.getTime() - POST_METRIC_LOOKBACK_MS) },
          },
          select: {
            id: true,
            externalPostId: true,
            bodyOverride: true,
            post: { select: { body: true } },
          },
          orderBy: { publishedAt: "desc" },
          take: postLimit,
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
          const result = await provider.readPostMetrics({
            userId,
            accountId: account.id,
            externalPostIds: externalIds,
          });

          const capturedAt = bucketStart(
            now.getTime(),
            AGENT_METRIC_BUCKET_MS,
          );

          for (const metric of result.metrics) {
            const publication = publicationByExternalId.get(
              metric.externalPostId,
            );
            const engagements =
              metric.likes +
              metric.replies +
              metric.reposts +
              metric.quotes +
              metric.shares;

            const sample: AgentPostMetricSample = {
              platform,
              externalPostId: metric.externalPostId,
              publicationId: publication?.id ?? null,
              body: (
                publication?.bodyOverride ??
                publication?.post.body ??
                ""
              ).trim(),
              capturedAt: capturedAt.toISOString(),
              impressions: metric.impressions,
              likes: metric.likes,
              replies: metric.replies,
              reposts: metric.reposts,
              quotes: metric.quotes,
              shares: metric.shares,
              engagements,
              raw: (metric.raw ?? null) as Record<string, unknown> | null,
            };

            metricState.posts[`${platform}:${metric.externalPostId}`] = sample;
            stats.postMetrics += 1;
          }

          observed = true;
        }
      } catch (error) {
        stats.errors.push({
          platform,
          accountId: account.id,
          message: errorMessage(error),
        });
        log.warn("Agent could not observe post metrics", {
          userId,
          brandId,
          platform,
          error: errorMessage(error),
        });
      }
    }

    if (capabilities.canReadAccountMetrics && provider.readAccountMetrics) {
      try {
        const result = await provider.readAccountMetrics({
          userId,
          accountId: account.id,
        });

        if (result.metric) {
          const capturedAt = bucketStart(
            now.getTime(),
            AGENT_ACCOUNT_METRIC_BUCKET_MS,
          );

          const sample: AgentAccountMetricSample = {
            platform,
            accountHandle: account.handle,
            socialAccountId: account.id,
            capturedAt: capturedAt.toISOString(),
            followers: result.metric.followers,
            following: result.metric.following,
            posts: result.metric.posts,
            raw: (result.metric.raw ?? null) as Record<string, unknown> | null,
          };

          metricState.accounts[`${platform}:${account.handle}`] = sample;
          stats.accountMetrics += 1;
          observed = true;
        }
      } catch (error) {
        stats.errors.push({
          platform,
          accountId: account.id,
          message: errorMessage(error),
        });
        log.warn("Agent could not observe account metrics", {
          userId,
          brandId,
          platform,
          error: errorMessage(error),
        });
      }
    }

    if (platform === "x") {
      metricState.platformsObservedAt.x = now.toISOString();
    }
    if (observed) stats.accountsObserved += 1;
  }

  stats.observations = [...observations.values()];
  const nextMetrics = pruneMetricState(
    metricState,
    now,
    METRIC_RETENTION_MS,
  );

  await prisma.agentPolicy.update({
    where: { id: policy.id },
    data: {
      lastObservedAt: now,
      ...(stats.observationsCreated > 0
        ? { observationCount: { increment: stats.observationsCreated } }
        : {}),
      metrics: nextMetrics as unknown as Prisma.InputJsonValue,
    },
  });

  return stats;
}
