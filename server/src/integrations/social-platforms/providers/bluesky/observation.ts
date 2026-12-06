import type { SocialAccount } from "@prisma/client";
import type {
  NormalizedAccountMetric,
  NormalizedPostMetric,
  ReadAccountMetricsInput,
  ReadAccountMetricsResult,
  ReadOwnMentionsInput,
  ReadPostMetricsInput,
  ReadPostMetricsResult,
  SearchMentionsResult,
} from "../../platform.types";
import { prisma } from "../../../../infrastructure/database/prisma";
import { HttpError } from "../../../../infrastructure/errors/http-error";
import { parseBlueskyPost } from "./listening";

const PUBLIC_APPVIEW = "https://public.api.bsky.app/xrpc";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_URIS_PER_REQUEST = 25;

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.trunc(value))
    : 0;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

async function loadAccount(
  userId: string,
  accountId: string,
): Promise<SocialAccount> {
  const account = await prisma.socialAccount.findFirst({
    where: { id: accountId, userId, platform: "bluesky" },
  });

  if (!account) {
    throw new HttpError(
      404,
      "Connect a Bluesky account before the agent can observe it.",
      "BLUESKY_NOT_CONNECTED",
      { platform: "bluesky" },
    );
  }

  if (account.status !== "CONNECTED") {
    throw new HttpError(
      409,
      "Reconnect your Bluesky account so the agent can observe it.",
      "BLUESKY_RECONNECT_REQUIRED",
      { platform: "bluesky" },
    );
  }

  return account;
}

async function fetchJson(
  url: URL,
  action: string,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(
      502,
      `Bluesky could not be reached while the agent was ${action}.`,
      "BLUESKY_OBSERVATION_PROVIDER_UNAVAILABLE",
      { platform: "bluesky" },
    );
  }

  if (response.status === 429) {
    throw new HttpError(
      429,
      "Bluesky is rate limiting the agent right now. It will try again later.",
      "BLUESKY_OBSERVATION_RATE_LIMITED",
      { platform: "bluesky" },
    );
  }

  if (!response.ok) {
    throw new HttpError(
      502,
      `Bluesky rejected the ${action} request.`,
      "BLUESKY_OBSERVATION_PROVIDER_ERROR",
      { platform: "bluesky", status: response.status },
    );
  }

  try {
    const payload = await response.json();
    return asRecord(payload) ?? {};
  } catch {
    throw new HttpError(
      502,
      `Bluesky returned an unreadable ${action} response.`,
      "BLUESKY_OBSERVATION_PROVIDER_ERROR",
      { platform: "bluesky" },
    );
  }
}

/**
 * Reads posts that mention the connected Bluesky account. The public AppView
 * search endpoint only matches rich-text facets, so plain-text handles can be
 * missed; the adapter reports that limitation instead of pretending otherwise.
 */
export async function readBlueskyOwnMentions(
  input: ReadOwnMentionsInput,
): Promise<SearchMentionsResult> {
  const account = await loadAccount(input.userId, input.accountId);
  const url = new URL(`${PUBLIC_APPVIEW}/app.bsky.feed.searchPosts`);
  url.searchParams.set("q", account.handle);
  url.searchParams.set("mentions", account.handle);
  url.searchParams.set("sort", "latest");

  if (input.since) {
    url.searchParams.set("since", input.since.toISOString());
  }

  const requested = Number.isFinite(input.maxResults)
    ? Math.trunc(input.maxResults ?? 50)
    : 50;
  const target = Math.min(100, Math.max(1, requested));
  const mentions = new Map<string, NonNullable<ReturnType<typeof parseBlueskyPost>>>();
  let cursor: string | null = null;

  while (mentions.size < target) {
    url.searchParams.set("limit", String(Math.min(100, target - mentions.size)));
    if (cursor) url.searchParams.set("cursor", cursor);
    else url.searchParams.delete("cursor");

    const payload = await fetchJson(url, "observing mentions");
    const posts = Array.isArray(payload.posts) ? payload.posts : [];

    for (const post of posts) {
      const mention = parseBlueskyPost(post);
      if (!mention) continue;

      // Search can return the brand's own posts; the agent should never reply
      // to itself.
      if (
        mention.authorHandle &&
        mention.authorHandle.toLowerCase() === account.handle.toLowerCase()
      ) {
        continue;
      }

      mentions.set(mention.externalId, mention);
    }

    const nextCursor = asString(payload.cursor);
    if (!nextCursor || nextCursor === cursor || posts.length === 0) break;
    cursor = nextCursor;
  }

  return {
    mentions: [...mentions.values()].slice(0, target),
    notice:
      mentions.size === 0
        ? "Bluesky returned no recent mentions. Plain-text handles without rich-text facets are not searchable through the public AppView."
        : null,
  };
}

export async function readBlueskyPostMetrics(
  input: ReadPostMetricsInput,
): Promise<ReadPostMetricsResult> {
  await loadAccount(input.userId, input.accountId);
  const uris = [...new Set(input.externalPostIds.filter(Boolean))];
  const metrics: NormalizedPostMetric[] = [];

  for (let index = 0; index < uris.length; index += MAX_URIS_PER_REQUEST) {
    const chunk = uris.slice(index, index + MAX_URIS_PER_REQUEST);
    const url = new URL(`${PUBLIC_APPVIEW}/app.bsky.feed.getPosts`);
    for (const uri of chunk) url.searchParams.append("uris", uri);

    const payload = await fetchJson(url, "reading post metrics");
    const posts = Array.isArray(payload.posts) ? payload.posts : [];

    for (const rawPost of posts) {
      const post = asRecord(rawPost);
      const externalPostId = post ? asString(post.uri) : null;
      if (!post || !externalPostId) continue;

      metrics.push({
        platform: "bluesky",
        externalPostId,
        impressions: 0,
        likes: asNumber(post.likeCount),
        replies: asNumber(post.replyCount),
        reposts: asNumber(post.repostCount),
        quotes: asNumber(post.quoteCount),
        shares: 0,
        raw: {
          likeCount: asNumber(post.likeCount),
          replyCount: asNumber(post.replyCount),
          repostCount: asNumber(post.repostCount),
          quoteCount: asNumber(post.quoteCount),
          indexedAt: asString(post.indexedAt),
        },
      });
    }
  }

  return {
    metrics,
    notice:
      metrics.length === 0
        ? "Bluesky returned no metrics for these posts."
        : "Bluesky does not expose impression counts through the public AppView.",
  };
}

export async function readBlueskyAccountMetrics(
  input: ReadAccountMetricsInput,
): Promise<ReadAccountMetricsResult> {
  const account = await loadAccount(input.userId, input.accountId);
  const url = new URL(`${PUBLIC_APPVIEW}/app.bsky.actor.getProfile`);
  url.searchParams.set("actor", account.handle);

  const payload = await fetchJson(url, "reading account metrics");
  const metric: NormalizedAccountMetric = {
    platform: "bluesky",
    followers: asNumber(payload.followersCount),
    following: asNumber(payload.followsCount),
    posts: asNumber(payload.postsCount),
    raw: {
      followersCount: asNumber(payload.followersCount),
      followsCount: asNumber(payload.followsCount),
      postsCount: asNumber(payload.postsCount),
    },
  };

  return { metric, notice: null };
}
