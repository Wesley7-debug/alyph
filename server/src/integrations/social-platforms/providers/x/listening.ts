import type {
  NormalizedMention,
  SearchMentionsInput,
  SearchMentionsResult,
} from "../../platform.types";
import { env } from "../../../../config/env";
import { assertPlatformAccess } from "../../../../features/billing/platform-access";
import { getXAccessTokenForRead } from "../../../../features/social-accounts/x-oauth.service";
import { HttpError } from "../../../../infrastructure/errors/http-error";

const X_SEARCH_URL = "https://api.x.com/2/tweets/search/recent";
const REQUEST_TIMEOUT_MS = 20_000;
const X_RECENT_WINDOW_MS = 6 * 24 * 60 * 60 * 1000 + 23 * 60 * 1000;

interface XSearchPayload {
  data?: Array<{
    id?: unknown;
    text?: unknown;
    author_id?: unknown;
    created_at?: unknown;
    lang?: unknown;
    public_metrics?: {
      retweet_count?: unknown;
      reply_count?: unknown;
      like_count?: unknown;
      quote_count?: unknown;
      bookmark_count?: unknown;
      impression_count?: unknown;
    };
  }>;
  includes?: {
    users?: Array<{
      id?: unknown;
      name?: unknown;
      username?: unknown;
      profile_image_url?: unknown;
    }>;
  };
  meta?: { next_token?: unknown; result_count?: unknown };
  title?: unknown;
  detail?: unknown;
  errors?: Array<{ message?: unknown; title?: unknown; detail?: unknown }>;
}

type XTweet = NonNullable<XSearchPayload["data"]>[number];
type XUser = NonNullable<NonNullable<XSearchPayload["includes"]>["users"]>[number];

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.trunc(value))
    : 0;
}

function providerMessage(payload: XSearchPayload): string | null {
  const errors = Array.isArray(payload.errors) ? payload.errors : [];

  for (const entry of errors) {
    const message = asString(entry.message) ?? asString(entry.detail);
    if (message) return message.slice(0, 500);
  }

  return asString(payload.detail) ?? asString(payload.title);
}

function searchQuery(keyword: string): string {
  const cleaned = keyword.replace(/["\r\n]+/g, " ").trim();
  const phrase =
    /\s/.test(cleaned) && !cleaned.startsWith("#") ? `"${cleaned}"` : cleaned;
  return `${phrase} -is:retweet`;
}

export async function searchXMentions(
  input: SearchMentionsInput,
): Promise<SearchMentionsResult> {
  await assertPlatformAccess(input.userId, "x");
  const access = await getXAccessTokenForRead(input.userId);
  const url = new URL(X_SEARCH_URL);
  url.searchParams.set("query", searchQuery(input.keyword));
  url.searchParams.set(
    "tweet.fields",
    "created_at,author_id,lang,public_metrics,conversation_id",
  );
  url.searchParams.set("expansions", "author_id");
  url.searchParams.set("user.fields", "name,username,profile_image_url");

  const earliestAvailable = new Date(Date.now() - X_RECENT_WINDOW_MS);
  const requestedSince = input.since ?? earliestAvailable;
  const since = requestedSince < earliestAvailable ? earliestAvailable : requestedSince;
  const historyLimited = requestedSince < earliestAvailable;
  url.searchParams.set("start_time", since.toISOString());

  const requested = Number.isFinite(input.maxResults)
    ? Math.trunc(input.maxResults)
    : env.X_LISTENING_MAX_RESULTS;
  const target = Math.min(
    env.X_LISTENING_MAX_RESULTS,
    Math.max(1, requested),
  );
  const tweets = new Map<string, XTweet>();
  const users = new Map<string, XUser>();
  let nextToken: string | null = null;

  while (tweets.size < target) {
    const remaining = target - tweets.size;
    url.searchParams.set("max_results", String(Math.min(100, Math.max(10, remaining))));
    if (nextToken) url.searchParams.set("next_token", nextToken);
    else url.searchParams.delete("next_token");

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
        "X listening could not be reached. Please try again.",
        "LISTENING_PROVIDER_UNAVAILABLE",
        { platform: "x" },
      );
    }

    const payload = (await response.json().catch(() => ({}))) as XSearchPayload;
    if (response.status === 401) {
      throw new HttpError(409, "Reconnect your X account to keep listening.", "X_RECONNECT_REQUIRED", { platform: "x" });
    }
    if (response.status === 403) {
      throw new HttpError(
        403,
        "X recent search is not available for this app or plan. Alyph cannot read X mentions until read access is enabled.",
        "X_LISTENING_ACCESS_DENIED",
        { platform: "x", providerMessage: providerMessage(payload) },
      );
    }
    if (response.status === 429) {
      throw new HttpError(429, "X is rate limiting listening right now. Alyph will try again later.", "LISTENING_RATE_LIMITED", { platform: "x" });
    }
    if (!response.ok) {
      throw new HttpError(
        502,
        providerMessage(payload) ?? "X rejected the listening request.",
        "LISTENING_PROVIDER_ERROR",
        { platform: "x", status: response.status },
      );
    }

    for (const user of payload.includes?.users ?? []) {
      const id = asString(user.id);
      if (id) users.set(id, user);
    }
    for (const tweet of payload.data ?? []) {
      const id = asString(tweet.id);
      if (id) tweets.set(id, tweet);
    }

    const previousToken = nextToken;
    const returnedToken = asString(payload.meta?.next_token);
    nextToken = returnedToken;
    if (!returnedToken || returnedToken === previousToken || !payload.data?.length) break;
  }

  const mentions = [...tweets.values()].slice(0, target).flatMap((tweet) => {
    const id = asString(tweet.id);
    const text = asString(tweet.text);
    if (!id || !text) return [];

    const authorId = asString(tweet.author_id);
    const author = authorId ? users.get(authorId) : undefined;
    const handle = author ? asString(author.username) : null;
    const createdAt = asString(tweet.created_at);
    const postedAt = createdAt ? new Date(createdAt) : null;
    if (!postedAt || Number.isNaN(postedAt.getTime())) return [];
    const metrics = tweet.public_metrics ?? {};

    return [
      {
        platform: "x" as const,
        externalId: id,
        author: (author ? asString(author.name) : null) ?? handle ?? "X user",
        authorHandle: handle,
        authorAvatarUrl: author ? asString(author.profile_image_url) : null,
        text: text.slice(0, 10_000),
        url: handle ? `https://x.com/${handle}/status/${id}` : `https://x.com/i/web/status/${id}`,
        postedAt,
        likeCount: asNumber(metrics.like_count),
        replyCount: asNumber(metrics.reply_count),
        repostCount: asNumber(metrics.retweet_count),
        quoteCount: asNumber(metrics.quote_count),
        shareCount: 0,
        language: asString(tweet.lang),
        metadata: {
          conversationId: null,
          impressions: asNumber(metrics.impression_count),
        },
      } satisfies NormalizedMention,
    ];
  });

  return {
    mentions,
    notice: historyLimited
      ? "X recent search only covers roughly the last seven days; older mentions are not available through this endpoint."
      : nextToken && tweets.size >= target
        ? `Showing the newest ${target} X posts for this keyword; older matching posts may remain beyond this page limit.`
      : mentions.length === 0
        ? "X returned no posts for this keyword in its recent-search window."
        : null,
  };
}
