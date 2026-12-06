import type { Sentiment } from "@alyph/shared";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { logger } from "../../../infrastructure/logging/logger";

const log = logger.child({ module: "listening.ingest" });

const BLUESKY_SEARCH_URL =
  "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts";
const REQUEST_TIMEOUT_MS = 15_000;
const RESULTS_PER_KEYWORD = 25;

const POSITIVE_WORDS = [
  "amazing",
  "awesome",
  "best",
  "brilliant",
  "excellent",
  "fantastic",
  "glad",
  "good",
  "great",
  "happy",
  "helpful",
  "impressed",
  "love",
  "lovely",
  "perfect",
  "recommend",
  "thanks",
  "thank you",
  "wonderful",
];

const NEGATIVE_WORDS = [
  "angry",
  "awful",
  "bad",
  "broken",
  "cancel",
  "disappointed",
  "disappointing",
  "fail",
  "failed",
  "hate",
  "issue",
  "never again",
  "poor",
  "problem",
  "refund",
  "rude",
  "scam",
  "terrible",
  "unhappy",
  "worst",
];

export interface IngestedMention {
  platform: "bluesky";
  author: string;
  authorHandle: string | null;
  text: string;
  url: string | null;
  sentiment: Sentiment;
  matchedKeyword: string;
  externalId: string;
  postedAt: Date;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Cheap, deterministic sentiment pass over a short post. This keeps listening
 * usable without an AI provider; advanced classification can replace it later.
 */
export function detectSentiment(text: string): Sentiment {
  const normalized = text.toLowerCase();
  let positive = 0;
  let negative = 0;

  for (const word of POSITIVE_WORDS) {
    if (normalized.includes(word)) positive += 1;
  }

  for (const word of NEGATIVE_WORDS) {
    if (normalized.includes(word)) negative += 1;
  }

  if (positive === negative) return "neutral";

  return positive > negative ? "positive" : "negative";
}

function parsePostedAt(record: Record<string, unknown>): Date {
  const createdAt = asString(record.createdAt);

  if (createdAt) {
    const date = new Date(createdAt);

    if (!Number.isNaN(date.getTime())) return date;
  }

  return new Date();
}

function postUrl(handle: string | null, uri: string): string | null {
  const rkey = uri.split("/").pop();

  if (!handle || !rkey) return null;

  return `https://bsky.app/profile/${handle}/post/${rkey}`;
}

function parseBlueskyPost(
  value: unknown,
  keyword: string,
): IngestedMention | null {
  const post = asRecord(value);

  if (!post) return null;

  const uri = asString(post.uri);
  const record = asRecord(post.record);
  const authorRecord = asRecord(post.author);
  const text = record ? asString(record.text) : null;

  if (!uri || !record || !text) return null;

  const handle = authorRecord ? asString(authorRecord.handle) : null;
  const displayName = authorRecord ? asString(authorRecord.displayName) : null;
  const author = displayName ?? handle ?? "Bluesky user";

  return {
    platform: "bluesky",
    author,
    authorHandle: handle,
    text,
    url: postUrl(handle, uri),
    sentiment: detectSentiment(text),
    matchedKeyword: keyword,
    externalId: uri,
    postedAt: parsePostedAt(record),
  };
}

async function searchBluesky(
  keyword: string,
): Promise<IngestedMention[]> {
  const url = new URL(BLUESKY_SEARCH_URL);
  url.searchParams.set("q", keyword);
  url.searchParams.set("limit", String(RESULTS_PER_KEYWORD));
  url.searchParams.set("sort", "latest");

  let response: Response;

  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    log.warn("Bluesky search request failed", {
      keyword,
      error: error instanceof Error ? error.message : error,
    });

    throw new HttpError(
      502,
      "Bluesky listening could not be reached. Please try again.",
      "LISTENING_PROVIDER_UNAVAILABLE",
    );
  }

  if (!response.ok) {
    throw new HttpError(
      502,
      "Bluesky rejected the listening request. Please try again.",
      "LISTENING_PROVIDER_ERROR",
      { status: response.status },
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
    );
  }

  const record = asRecord(payload);
  const posts = record && Array.isArray(record.posts) ? record.posts : [];

  const mentions: IngestedMention[] = [];

  for (const post of posts) {
    const mention = parseBlueskyPost(post, keyword);

    if (mention) mentions.push(mention);
  }

  return mentions;
}

/**
 * Searches every keyword on Bluesky's public AppView and de-duplicates posts
 * that match more than one keyword. X and LinkedIn need paid read access and
 * are reported as unsupported by the caller.
 */
export async function searchMentions(
  keywords: string[],
): Promise<IngestedMention[]> {
  const seen = new Set<string>();
  const mentions: IngestedMention[] = [];

  for (const keyword of keywords) {
    const matches = await searchBluesky(keyword);

    for (const match of matches) {
      if (seen.has(match.externalId)) continue;

      seen.add(match.externalId);
      mentions.push(match);
    }
  }

  return mentions;
}
