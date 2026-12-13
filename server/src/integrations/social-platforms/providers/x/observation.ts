import type {
  NormalizedAccountMetric,
  NormalizedMention,
  NormalizedPostMetric,
  ReadAccountMetricsInput,
  ReadAccountMetricsResult,
  ReadOwnMentionsInput,
  ReadPostMetricsInput,
  ReadPostMetricsResult,
  SearchMentionsResult,
} from "../../platform.types";
import { env } from "../../../../config/env";
import { assertPlatformAccess } from "../../../../features/billing/platform-access";
import { getXAccessTokenForRead } from "../../../../features/social-accounts/x-oauth.service";
import { HttpError } from "../../../../infrastructure/errors/http-error";

const X_API = "https://api.x.com/2";
const REQUEST_TIMEOUT_MS = 20_000;
const X_RECENT_WINDOW_MS = 6 * 24 * 60 * 60 * 1000 + 23 * 60 * 1000;
const MAX_IDS_PER_REQUEST = 100;

interface XTweet {
  id?: unknown;
  text?: unknown;
  author_id?: unknown;
  created_at?: unknown;
  lang?: unknown;
  conversation_id?: unknown;
  public_metrics?: {
    retweet_count?: unknown;
    reply_count?: unknown;
    like_count?: unknown;
    quote_count?: unknown;
    bookmark_count?: unknown;
    impression_count?: unknown;
  };
  non_public_metrics?: {
    impression_count?: unknown;
    url_link_clicks?: unknown;
    user_profile_clicks?: unknown;
  };
  organic_metrics?: {
    impression_count?: unknown;
    like_count?: unknown;
    reply_count?: unknown;
    retweet_count?: unknown;
  };
}

interface XUser {
  id?: unknown;
  name?: unknown;
  username?: unknown;
  profile_image_url?: unknown;
  public_metrics?: {
    followers_count?: unknown;
    following_count?: unknown;
    tweet_count?: unknown;
  };
}

interface XPayload {
  data?: unknown;
  includes?: { users?: unknown };
  meta?: { next_token?: unknown; result_count?: unknown };
  title?: unknown;
  detail?: unknown;
  errors?: Array<{ message?: unknown; title?: unknown; detail?: unknown }>;
}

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

function providerMessage(payload: XPayload): string | null {
  const errors = Array.isArray(payload.errors) ? payload.errors : [];

  for (const entry of errors) {
    const message = asString(entry.message) ?? asString(entry.detail);
    if (message) return message.slice(0, 500);
  }

  return asString(payload.detail) ?? asString(payload.title);
}

function xUserId(did: string): string {
  return did.startsWith("x:") ? did.slice(2) : did;
}

function errorFor(
  response: Response,
  payload: XPayload,
  action: string,
): HttpError {
  if (response.status === 401) {
    return new HttpError(
      409,
      "Reconnect your X account so Alyph can read its activity.",
      "X_RECONNECT_REQUIRED",
      { platform: "x" },
    );
  }

  if (response.status === 403) {
    return new HttpError(
      403,
      `X ${action} is not available for this app or plan. Alyph will not guess at the data.`,
      "X_OBSERVATION_ACCESS_DENIED",
      { platform: "x", providerMessage: providerMessage(payload) },
    );
  }

  if (response.status === 429) {
    return new HttpError(
      429,
      "X is rate limiting Alyph right now. The agent will try again later.",
      "X_OBSERVATION_RATE_LIMITED",
      { platform: "x" },
    );
  }

  return new HttpError(
    502,
    providerMessage(payload) ?? `X rejected the ${action} request.`,
    "X_OBSERVATION_PROVIDER_ERROR",
    { platform: "x", status: response.status },
  );
}

async function readPayload(response: Response): Promise<XPayload> {
  try {
    return (await response.json()) as XPayload;
  } catch {
    return {};
  }
}

function parseTweet(tweet: XTweet, users: Map<string, XUser>): NormalizedMention | null {
  const id = asString(tweet.id);
  const text = asString(tweet.text);
  if (!id || !text) return null;

  const authorId = asString(tweet.author_id);
  const author = authorId ? users.get(authorId) : undefined;
  const handle = author ? asString(author.username) : null;
  const createdAt = asString(tweet.created_at);
  const postedAt = createdAt ? new Date(createdAt) : null;
  if (!postedAt || Number.isNaN(postedAt.getTime())) return null;

  const metrics = tweet.public_metrics ?? {};

  return {
    platform: "x",
    externalId: id,
    author: (author ? asString(author.name) : null) ?? handle ?? "X user",
    authorHandle: handle,
    authorAvatarUrl: author ? asString(author.profile_image_url) : null,
    text: text.slice(0, 10_000),
    url: handle
      ? `https://x.com/${handle}/status/${id}`
      : `https://x.com/i/web/status/${id}`,
    postedAt,
    likeCount: asNumber(metrics.like_count),
    replyCount: asNumber(metrics.reply_count),
    repostCount: asNumber(metrics.retweet_count),
    quoteCount: asNumber(metrics.quote_count),
    shareCount: 0,
    language: asString(tweet.lang),
    metadata: {
      conversationId: asString(tweet.conversation_id),
      impressions: asNumber(metrics.impression_count),
    },
  };
}

/**
 * Reads mentions of the authenticated X account. This is deliberately separate
 * from keyword search: the agent should react to conversations addressed to the
 * brand, not to every post that happens to contain a word.
 */
export async function readXOwnMentions(
  input: ReadOwnMentionsInput,
): Promise<SearchMentionsResult> {
  await assertPlatformAccess(input.userId, "x");
  const access = await getXAccessTokenForRead(input.userId, input.accountId);
  const userId = xUserId(access.account.did);
  const url = new URL(`${X_API}/users/${encodeURIComponent(userId)}/mentions`);

  url.searchParams.set(
    "tweet.fields",
    "created_at,author_id,lang,public_metrics,conversation_id",
  );
  url.searchParams.set("expansions", "author_id");
  url.searchParams.set("user.fields", "name,username,profile_image_url");

  const earliestAvailable = new Date(Date.now() - X_RECENT_WINDOW_MS);
  const requestedSince = input.since ?? earliestAvailable;
  const since =
    requestedSince < earliestAvailable ? earliestAvailable : requestedSince;
  const historyLimited = requestedSince < earliestAvailable;
  url.searchParams.set("start_time", since.toISOString());

  const requested = Number.isFinite(input.maxResults)
    ? Math.trunc(input.maxResults ?? env.X_OBSERVE_MAX_MENTIONS)
    : env.X_OBSERVE_MAX_MENTIONS;
  const target = Math.min(
    env.X_OBSERVE_MAX_MENTIONS,
    Math.max(5, requested),
  );
  const tweets = new Map<string, XTweet>();
  const users = new Map<string, XUser>();
  let nextToken: string | null = null;

  while (tweets.size < target) {
    const remaining = target - tweets.size;
    url.searchParams.set(
      "max_results",
      String(Math.min(100, Math.max(5, remaining))),
    );
    if (nextToken) url.searchParams.set("pagination_token", nextToken);
    else url.searchParams.delete("pagination_token");

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${access.accessToken}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new HttpError(
        502,
        "X could not be reached while the agent was observing mentions.",
        "X_OBSERVATION_PROVIDER_UNAVAILABLE",
        { platform: "x" },
      );
    }

    const payload = await readPayload(response);
    if (!response.ok) throw errorFor(response, payload, "mention reading");

    const data = Array.isArray(payload.data) ? payload.data : [];
    const includes = asRecord(payload.includes);
    const includedUsers = includes && Array.isArray(includes.users)
      ? includes.users
      : [];

    for (const rawUser of includedUsers) {
      const user = asRecord(rawUser) as XUser | null;
      const id = user ? asString(user.id) : null;
      if (user && id) users.set(id, user);
    }

    for (const rawTweet of data) {
      const tweet = asRecord(rawTweet) as XTweet | null;
      const id = tweet ? asString(tweet.id) : null;
      if (tweet && id) tweets.set(id, tweet);
    }

    const previousToken = nextToken;
    const returnedToken = asString(payload.meta?.next_token);
    nextToken = returnedToken;
    if (!returnedToken || returnedToken === previousToken || data.length === 0) {
      break;
    }
  }

  const mentions = [...tweets.values()]
    .slice(0, target)
    .flatMap((tweet) => {
      const mention = parseTweet(tweet, users);
      return mention ? [mention] : [];
    });

  return {
    mentions,
    notice: historyLimited
      ? "X only exposes roughly the last seven days of mentions."
      : nextToken && tweets.size >= target
        ? `Showing the newest ${target} X mentions; older mentions remain beyond this page limit.`
        : mentions.length === 0
          ? "X returned no recent mentions for this account."
          : null,
  };
}

function parsePostMetric(tweet: XTweet): NormalizedPostMetric | null {
  const externalPostId = asString(tweet.id);
  if (!externalPostId) return null;

  const publicMetrics = tweet.public_metrics ?? {};
  const nonPublic = tweet.non_public_metrics ?? {};
  const organic = tweet.organic_metrics ?? {};
  const impressions =
    asNumber(nonPublic.impression_count) ||
    asNumber(organic.impression_count) ||
    asNumber(publicMetrics.impression_count);

  return {
    platform: "x",
    externalPostId,
    impressions,
    likes: asNumber(publicMetrics.like_count),
    replies: asNumber(publicMetrics.reply_count),
    reposts: asNumber(publicMetrics.retweet_count),
    quotes: asNumber(publicMetrics.quote_count),
    shares: 0,
    raw: {
      publicMetrics,
      nonPublicMetrics: nonPublic,
      organicMetrics: organic,
    },
  };
}

/**
 * Reads per-post metrics for posts the brand already published. X returns
 * impressions only when the plan exposes non-public metrics; the adapter falls
 * back to public metrics and reports the limitation instead of inventing data.
 */
export async function readXPostMetrics(
  input: ReadPostMetricsInput,
): Promise<ReadPostMetricsResult> {
  await assertPlatformAccess(input.userId, "x");
  const access = await getXAccessTokenForRead(input.userId, input.accountId);
  const ids = [
    ...new Set(input.externalPostIds.filter(Boolean)),
  ].slice(0, env.X_METRICS_MAX_POSTS);
  const metrics: NormalizedPostMetric[] = [];
  let impressionsUnavailable = false;

  for (let index = 0; index < ids.length; index += MAX_IDS_PER_REQUEST) {
    const chunk = ids.slice(index, index + MAX_IDS_PER_REQUEST);
    const url = new URL(`${X_API}/tweets`);
    url.searchParams.set("ids", chunk.join(","));
    url.searchParams.set(
      "tweet.fields",
      "public_metrics,non_public_metrics,organic_metrics",
    );

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${access.accessToken}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new HttpError(
        502,
        "X could not be reached while the agent was reading post metrics.",
        "X_OBSERVATION_PROVIDER_UNAVAILABLE",
        { platform: "x" },
      );
    }

    let payload = await readPayload(response);

    // Private metric fields require extra access. Retry with public fields so a
    // plan limitation degrades the data instead of failing the whole run.
    if (!response.ok && (response.status === 400 || response.status === 403)) {
      url.searchParams.set("tweet.fields", "public_metrics");
      try {
        response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${access.accessToken}`,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        payload = await readPayload(response);
        impressionsUnavailable = true;
      } catch {
        throw new HttpError(
          502,
          "X could not be reached while the agent was reading post metrics.",
          "X_OBSERVATION_PROVIDER_UNAVAILABLE",
          { platform: "x" },
        );
      }
    }

    if (!response.ok) throw errorFor(response, payload, "post metric reading");

    const data = Array.isArray(payload.data) ? payload.data : [];
    for (const rawTweet of data) {
      const tweet = asRecord(rawTweet) as XTweet | null;
      const metric = tweet ? parsePostMetric(tweet) : null;
      if (metric) metrics.push(metric);
    }
  }

  return {
    metrics,
    notice: impressionsUnavailable
      ? "X did not expose impressions for these posts; only public engagement metrics were captured."
      : null,
  };
}

export async function readXAccountMetrics(
  input: ReadAccountMetricsInput,
): Promise<ReadAccountMetricsResult> {
  await assertPlatformAccess(input.userId, "x");
  const access = await getXAccessTokenForRead(input.userId, input.accountId);
  const userId = xUserId(access.account.did);
  const url = new URL(`${X_API}/users/${encodeURIComponent(userId)}`);
  url.searchParams.set("user.fields", "public_metrics");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${access.accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(
      502,
      "X could not be reached while the agent was reading account metrics.",
      "X_OBSERVATION_PROVIDER_UNAVAILABLE",
      { platform: "x" },
    );
  }

  const payload = await readPayload(response);
  if (!response.ok) throw errorFor(response, payload, "account metric reading");

  const data = asRecord(payload.data) as XUser | null;
  if (!data) {
    return { metric: null, notice: "X returned no profile data for this account." };
  }

  const publicMetrics = data.public_metrics ?? {};
  const metric: NormalizedAccountMetric = {
    platform: "x",
    followers: asNumber(publicMetrics.followers_count),
    following: asNumber(publicMetrics.following_count),
    posts: asNumber(publicMetrics.tweet_count),
    raw: { publicMetrics },
  };

  return { metric, notice: null };
}
