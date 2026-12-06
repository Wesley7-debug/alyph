import type { SocialAccount } from "@prisma/client";
import { platformTextLength } from "@alyph/shared";
import type { OAuthSession } from "@atproto/oauth-client-node";
import { logger } from "../../../../infrastructure/logging/logger";
import { hasAnyScope } from "../../../../infrastructure/security/oauth-scopes";
import { prisma } from "../../../../infrastructure/database/prisma";
import { PublishError } from "../../platform.errors";
import type {
  PublishInput,
  PublishMedia,
  PublishResult,
} from "../../platform.types";
import { getBlueskyOAuthClient } from "./oauth-client";

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 1_000_000;
const TEXT_LIMIT = 300;
const PUBLISH_SCOPES = ["transition:generic", "app.bsky.feed.post"];
const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const log = logger.child({ module: "bluesky-publish" });

interface BlueskyErrorPayload {
  error?: unknown;
  message?: unknown;
}

interface UploadBlobPayload extends BlueskyErrorPayload {
  blob?: unknown;
}

interface CreateRecordPayload extends BlueskyErrorPayload {
  uri?: unknown;
  cid?: unknown;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    return {} as T;
  }
}

function providerMessage(
  payload: BlueskyErrorPayload,
  fallback: string,
): string {
  return (
    asString(payload.message) ??
    asString(payload.error) ??
    fallback
  ).slice(0, 500);
}

function retryAfterMs(response: Response): number | undefined {
  const retryAfter = response.headers.get("retry-after");

  if (!retryAfter) return undefined;

  const seconds = Number(retryAfter);

  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.ceil(seconds * 1000);
  }

  const date = Date.parse(retryAfter);

  return Number.isFinite(date)
    ? Math.max(1000, date - Date.now())
    : undefined;
}

function blueskyError(
  response: Response,
  payload: BlueskyErrorPayload,
  fallback: string,
  options: { ambiguousOnServerError?: boolean } = {},
): never {
  const message = providerMessage(payload, fallback);
  const status = response.status;

  if (status === 401 || status === 403) {
    throw new PublishError(
      "Reconnect your Bluesky account to publish again.",
      {
        code: "BLUESKY_AUTH_FAILED",
        retryable: false,
        providerStatus: status,
      },
    );
  }

  if (status === 429) {
    throw new PublishError(
      "Bluesky is rate limiting publishing right now. We'll try again shortly.",
      {
        code: "BLUESKY_RATE_LIMITED",
        retryable: true,
        providerStatus: status,
        retryAfterMs: retryAfterMs(response),
      },
    );
  }

  if (status >= 500) {
    if (options.ambiguousOnServerError) {
      throw new PublishError(
        "Bluesky returned an error after receiving the post. Check Bluesky before retrying.",
        {
          code: "BLUESKY_OUTCOME_UNKNOWN",
          retryable: false,
          ambiguous: true,
          providerStatus: status,
        },
      );
    }

    throw new PublishError(
      "Bluesky is temporarily unavailable. We'll try again shortly.",
      {
        code: "BLUESKY_PROVIDER_UNAVAILABLE",
        retryable: true,
        providerStatus: status,
        retryAfterMs: retryAfterMs(response),
      },
    );
  }

  throw new PublishError(message, {
    code: "BLUESKY_PUBLISH_REJECTED",
    retryable: false,
    providerStatus: status,
  });
}

async function loadAccount(input: PublishInput): Promise<SocialAccount> {
  const account = await prisma.socialAccount.findFirst({
    where: {
      id: input.accountId,
      userId: input.userId,
      platform: "bluesky",
    },
  });

  if (!account) {
    throw new PublishError(
      "That Bluesky account is no longer connected.",
      {
        code: "BLUESKY_ACCOUNT_NOT_FOUND",
        retryable: false,
      },
    );
  }

  if (account.status !== "CONNECTED") {
    throw new PublishError(
      "Reconnect your Bluesky account to publish again.",
      {
        code: "BLUESKY_RECONNECT_REQUIRED",
        retryable: false,
      },
    );
  }

  if (!account.allowPublishing) {
    throw new PublishError(
      "Turn on “Publish posts” for this Bluesky account.",
      {
        code: "BLUESKY_PUBLISHING_DISABLED",
        retryable: false,
      },
    );
  }

  if (!hasAnyScope(account.scope, PUBLISH_SCOPES)) {
    throw new PublishError(
      "Reconnect Bluesky and grant permission to publish posts.",
      {
        code: "BLUESKY_WRITE_SCOPE_REQUIRED",
        retryable: false,
      },
    );
  }

  return account;
}

function validateText(text: string, media: PublishMedia[]): void {
  if (!text.trim() && media.length === 0) {
    throw new PublishError(
      "Add text or media before publishing to Bluesky.",
      {
        code: "BLUESKY_EMPTY_POST",
        retryable: false,
      },
    );
  }

  if (platformTextLength(text, "bluesky") > TEXT_LIMIT) {
    throw new PublishError(
      `Bluesky posts can be at most ${TEXT_LIMIT} characters.`,
      {
        code: "BLUESKY_TEXT_TOO_LONG",
        retryable: false,
      },
    );
  }
}

function validateMedia(media: PublishMedia[]): void {
  if (media.length > MAX_IMAGES) {
    throw new PublishError(
      `Bluesky supports up to ${MAX_IMAGES} images per post.`,
      {
        code: "BLUESKY_MEDIA_LIMIT",
        retryable: false,
      },
    );
  }

  for (const item of media) {
    if (!IMAGE_TYPES.has(item.contentType)) {
      throw new PublishError(
        "Bluesky publishing supports up to four JPEG, PNG, WebP or GIF images. Video support is coming later.",
        {
          code: "BLUESKY_UNSUPPORTED_MEDIA",
          retryable: false,
        },
      );
    }

    if (item.bytes.byteLength === 0) {
      throw new PublishError(
        "One of the selected images is empty and cannot be uploaded.",
        {
          code: "BLUESKY_MEDIA_EMPTY",
          retryable: false,
        },
      );
    }

    if (item.bytes.byteLength > MAX_IMAGE_BYTES) {
      throw new PublishError(
        "Bluesky images must be 1 MB or smaller.",
        {
          code: "BLUESKY_MEDIA_TOO_LARGE",
          retryable: false,
        },
      );
    }
  }
}

async function restoreSession(account: SocialAccount): Promise<OAuthSession> {
  try {
    const client = await getBlueskyOAuthClient();
    return await client.restore(account.did);
  } catch (error) {
    await prisma.socialAccount
      .updateMany({
        where: { id: account.id },
        data: { status: "EXPIRED" },
      })
      .catch(() => undefined);

    throw new PublishError(
      "Reconnect your Bluesky account to publish again.",
      {
        code: "BLUESKY_SESSION_INVALID",
        retryable: false,
        cause: error,
      },
    );
  }
}

async function uploadBlob(
  session: OAuthSession,
  media: PublishMedia,
): Promise<unknown> {
  let response: Response;

  try {
    response = await session.fetchHandler(
      "/xrpc/com.atproto.repo.uploadBlob",
      {
        method: "POST",
        headers: {
          "Content-Type": media.contentType,
        },
        body: media.bytes as unknown as RequestInit["body"],
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
  } catch (error) {
    throw new PublishError(
      "Bluesky could not be reached. We'll try again shortly.",
      {
        code: "BLUESKY_PROVIDER_UNAVAILABLE",
        retryable: true,
        cause: error,
      },
    );
  }

  const payload = await readJson<UploadBlobPayload>(response);

  if (!response.ok) {
    blueskyError(response, payload, "Bluesky rejected the image.");
  }

  if (!payload.blob) {
    throw new PublishError(
      "Bluesky uploaded the image but did not return a blob reference.",
      {
        code: "BLUESKY_UPLOAD_FAILED",
        retryable: true,
      },
    );
  }

  return payload.blob;
}

export async function publishToBluesky(
  input: PublishInput,
): Promise<PublishResult> {
  const account = await loadAccount(input);

  validateText(input.text, input.media);
  validateMedia(input.media);

  const session = await restoreSession(account);
  const images: Array<{ alt: string; image: unknown }> = [];

  for (const media of input.media) {
    images.push({
      alt: media.altText ?? "",
      image: await uploadBlob(session, media),
    });
  }

  const record: Record<string, unknown> = {
    $type: "app.bsky.feed.post",
    text: input.text,
    createdAt: new Date().toISOString(),
  };

  if (images.length > 0) {
    record.embed = {
      $type: "app.bsky.embed.images",
      images,
    };
  }

  let response: Response;

  try {
    response = await session.fetchHandler(
      "/xrpc/com.atproto.repo.createRecord",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          repo: session.did,
          collection: "app.bsky.feed.post",
          record,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
  } catch (error) {
    throw new PublishError(
      "The connection to Bluesky was interrupted after the post was sent. Check Bluesky before retrying.",
      {
        code: "BLUESKY_OUTCOME_UNKNOWN",
        retryable: false,
        ambiguous: true,
        cause: error,
      },
    );
  }

  const payload = await readJson<CreateRecordPayload>(response);

  if (!response.ok) {
    blueskyError(response, payload, "Bluesky rejected the post.", {
      ambiguousOnServerError: true,
    });
  }

  const uri = asString(payload.uri);
  const cid = asString(payload.cid);

  if (!uri || !cid) {
    throw new PublishError(
      "Bluesky may have accepted the post but did not return a post URI and CID. Check Bluesky before retrying.",
      {
        code: "BLUESKY_OUTCOME_UNKNOWN",
        retryable: false,
        ambiguous: true,
      },
    );
  }

  const rkey = uri.split("/").pop();

  log.info("Published to Bluesky", {
    accountId: account.id,
    publicationKey: input.idempotencyKey,
  });

  return {
    platform: "bluesky",
    externalPostId: uri,
    url: rkey
      ? `https://bsky.app/profile/${account.handle}/post/${rkey}`
      : undefined,
    publishedAt: new Date().toISOString(),
  };
}
