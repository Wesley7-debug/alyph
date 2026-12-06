import type {
  NormalizedMention,
  SearchMentionsInput,
  SearchMentionsResult,
} from "../../platform.types";
import { HttpError } from "../../../../infrastructure/errors/http-error";

const BLUESKY_SEARCH_URL =
  "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts";
const REQUEST_TIMEOUT_MS = 15_000;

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

function postUrl(handle: string | null, uri: string): string | null {
  const rkey = uri.split("/").pop();
  return handle && rkey ? `https://bsky.app/profile/${handle}/post/${rkey}` : null;
}

function parsePostedAt(record: Record<string, unknown>): Date | null {
  const createdAt = asString(record.createdAt);

  if (createdAt) {
    const date = new Date(createdAt);
    if (!Number.isNaN(date.getTime())) return date;
  }

  return null;
}

export function parseBlueskyPost(value: unknown): NormalizedMention | null {
  const post = asRecord(value);
  if (!post) return null;

  const uri = asString(post.uri);
  const record = asRecord(post.record);
  const authorRecord = asRecord(post.author);
  const text = record ? asString(record.text) : null;
  if (!uri || !record || !text) return null;
  const postedAt = parsePostedAt(record);
  if (!postedAt) return null;

  const handle = authorRecord ? asString(authorRecord.handle) : null;
  const displayName = authorRecord ? asString(authorRecord.displayName) : null;
  const langs = record && Array.isArray(record.langs) ? record.langs : [];
  const language =
    langs.find((value): value is string => typeof value === "string") ?? null;

  return {
    platform: "bluesky",
    externalId: uri,
    author: displayName ?? handle ?? "Bluesky user",
    authorHandle: handle,
    authorAvatarUrl: authorRecord ? asString(authorRecord.avatar) : null,
    text: text.slice(0, 10_000),
    url: postUrl(handle, uri),
    postedAt,
    likeCount: asNumber(post.likeCount),
    replyCount: asNumber(post.replyCount),
    repostCount: asNumber(post.repostCount),
    quoteCount: asNumber(post.quoteCount),
    shareCount: 0,
    language,
    metadata: {
      indexedAt: asString(post.indexedAt),
      cid: asString(post.cid),
    },
  };
}

export async function searchBlueskyMentions(
  input: SearchMentionsInput,
): Promise<SearchMentionsResult> {
  const url = new URL(BLUESKY_SEARCH_URL);
  url.searchParams.set("q", input.keyword);
  url.searchParams.set("sort", "latest");

  if (input.since) {
    url.searchParams.set("since", input.since.toISOString());
  }

  const requested = Number.isFinite(input.maxResults)
    ? Math.trunc(input.maxResults)
    : 100;
  const target = Math.min(500, Math.max(1, requested));
  const mentions = new Map<string, NormalizedMention>();
  let cursor: string | null = null;

  while (mentions.size < target) {
    url.searchParams.set("limit", String(Math.min(100, target - mentions.size)));
    if (cursor) url.searchParams.set("cursor", cursor);
    else url.searchParams.delete("cursor");

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new HttpError(
        502,
        "Bluesky listening could not be reached. Please try again.",
        "LISTENING_PROVIDER_UNAVAILABLE",
        { platform: "bluesky" },
      );
    }

    if (response.status === 429) {
      throw new HttpError(
        429,
        "Bluesky is rate limiting listening right now. Alyph will try again later.",
        "LISTENING_RATE_LIMITED",
        { platform: "bluesky" },
      );
    }
    if (!response.ok) {
      throw new HttpError(
        502,
        "Bluesky rejected the listening request. Please try again.",
        "LISTENING_PROVIDER_ERROR",
        { platform: "bluesky", status: response.status },
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new HttpError(
        502,
        "Bluesky returned an unreadable listening response.",
        "LISTENING_PROVIDER_ERROR",
        { platform: "bluesky" },
      );
    }

    const record = asRecord(payload);
    const posts = record && Array.isArray(record.posts) ? record.posts : [];
    for (const post of posts) {
      const mention = parseBlueskyPost(post);
      if (mention) mentions.set(mention.externalId, mention);
    }

    const nextCursor = record && typeof record.cursor === "string"
      ? record.cursor
      : null;
    if (!nextCursor || nextCursor === cursor || posts.length === 0) break;
    cursor = nextCursor;
  }

  return { mentions: [...mentions.values()].slice(0, target), notice: null };
}
