import type { SocialAccount } from "@prisma/client";
import { platformTextLength } from "@alyph/shared";
import { HttpError } from "../../../../infrastructure/errors/http-error";
import { logger } from "../../../../infrastructure/logging/logger";
import { hasAnyScope } from "../../../../infrastructure/security/oauth-scopes";
import { prisma } from "../../../../infrastructure/database/prisma";
import { assertPlatformAccess } from "../../../../features/billing/platform-access";
import { getXAccessToken } from "../../../../features/social-accounts/x-oauth.service";
import { PublishError } from "../../platform.errors";
import type {
  PublishInput,
  PublishMedia,
  PublishResult,
} from "../../platform.types";

const TWEETS_ENDPOINT = "https://api.x.com/2/tweets";
const MEDIA_UPLOAD_ENDPOINT = "https://api.x.com/2/media/upload";
const MEDIA_METADATA_ENDPOINT = "https://api.x.com/2/media/metadata";
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_GIF_BYTES = 15 * 1024 * 1024;
const X_TEXT_LIMIT = 280;
const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const log = logger.child({ module: "x-publish" });

interface XErrorPayload {
  title?: unknown;
  detail?: unknown;
  errors?: unknown;
}

interface XMediaUploadPayload {
  data?: {
    id?: unknown;
    media_id_string?: unknown;
  };
  media_id_string?: unknown;
}

interface XTweetPayload {
  data?: {
    id?: unknown;
  };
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

function providerMessage(payload: unknown, fallback: string): string {
  const record =
    payload && typeof payload === "object"
      ? (payload as XErrorPayload)
      : {};
  const errors = Array.isArray(record.errors) ? record.errors : [];

  for (const entry of errors) {
    if (!entry || typeof entry !== "object") continue;

    const record = entry as Record<string, unknown>;
    const message =
      asString(record.message) ?? asString(record.detail) ?? asString(record.title);

    if (message) return message.slice(0, 500);
  }

  return (
    asString(record.detail) ??
    asString(record.title) ??
    fallback
  ).slice(0, 500);
}

function retryAfterMs(response: Response): number | undefined {
  const retryAfter = response.headers.get("retry-after");

  if (retryAfter) {
    const seconds = Number(retryAfter);

    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.ceil(seconds * 1000);
    }

    const date = Date.parse(retryAfter);

    if (Number.isFinite(date)) {
      return Math.max(1000, date - Date.now());
    }
  }

  const reset = Number(response.headers.get("x-rate-limit-reset"));

  if (Number.isFinite(reset) && reset > 0) {
    return Math.max(1000, reset * 1000 - Date.now());
  }

  return undefined;
}

function xError(
  response: Response,
  payload: unknown,
  fallback: string,
  options: { ambiguousOnServerError?: boolean } = {},
): never {
  const message = providerMessage(payload, fallback);
  const status = response.status;

  if (status === 401) {
    throw new PublishError(
      "Reconnect your X account to publish again.",
      {
        code: "X_AUTH_FAILED",
        retryable: false,
        providerStatus: status,
      },
    );
  }

  if (status === 403) {
    throw new PublishError(
      "X did not allow this request. Reconnect and check the app permissions.",
      {
        code: "X_FORBIDDEN",
        retryable: false,
        providerStatus: status,
      },
    );
  }

  if (status === 429) {
    throw new PublishError(
      "X is rate limiting publishing right now. We'll try again shortly.",
      {
        code: "X_RATE_LIMITED",
        retryable: true,
        providerStatus: status,
        retryAfterMs: retryAfterMs(response),
      },
    );
  }

  if (status >= 500) {
    if (options.ambiguousOnServerError) {
      throw new PublishError(
        "X returned an error after receiving the post. Check X before retrying.",
        {
          code: "X_OUTCOME_UNKNOWN",
          retryable: false,
          ambiguous: true,
          providerStatus: status,
        },
      );
    }

    throw new PublishError(
      "X is temporarily unavailable. We'll try again shortly.",
      {
        code: "X_PROVIDER_UNAVAILABLE",
        retryable: true,
        providerStatus: status,
        retryAfterMs: retryAfterMs(response),
      },
    );
  }

  throw new PublishError(message, {
    code: "X_PUBLISH_REJECTED",
    retryable: false,
    providerStatus: status,
  });
}

async function fetchX(
  url: string,
  init: RequestInit,
  options: { ambiguousOnNetworkError?: boolean } = {},
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (options.ambiguousOnNetworkError) {
      throw new PublishError(
        "The connection to X was interrupted after the post was sent. Check X before retrying.",
        {
          code: "X_OUTCOME_UNKNOWN",
          retryable: false,
          ambiguous: true,
          cause: error,
        },
      );
    }

    throw new PublishError(
      "X could not be reached. We'll try again shortly.",
      {
        code: "X_PROVIDER_UNAVAILABLE",
        retryable: true,
        cause: error,
      },
    );
  }
}

async function loadAccount(input: PublishInput): Promise<SocialAccount> {
  const account = await prisma.socialAccount.findFirst({
    where: {
      id: input.accountId,
      userId: input.userId,
      platform: "x",
    },
  });

  if (!account) {
    throw new PublishError(
      "That X account is no longer connected.",
      {
        code: "X_ACCOUNT_NOT_FOUND",
        retryable: false,
      },
    );
  }

  if (account.status !== "CONNECTED") {
    throw new PublishError(
      "Reconnect your X account to publish again.",
      {
        code: "X_RECONNECT_REQUIRED",
        retryable: false,
      },
    );
  }

  if (!account.allowPublishing) {
    throw new PublishError(
      "Turn on “Publish posts” for this X account.",
      {
        code: "X_PUBLISHING_DISABLED",
        retryable: false,
      },
    );
  }

  return account;
}

function validateText(text: string, media: PublishMedia[]): void {
  if (!text.trim() && media.length === 0) {
    throw new PublishError(
      "Add text or media before publishing to X.",
      {
        code: "X_EMPTY_POST",
        retryable: false,
      },
    );
  }

  if (platformTextLength(text, "x") > X_TEXT_LIMIT) {
    throw new PublishError(
      `X posts can be at most ${X_TEXT_LIMIT} characters.`,
      {
        code: "X_TEXT_TOO_LONG",
        retryable: false,
      },
    );
  }
}

function validateMedia(media: PublishMedia[]): void {
  if (media.length > MAX_IMAGES) {
    throw new PublishError(
      `X supports up to ${MAX_IMAGES} images per post.`,
      {
        code: "X_MEDIA_LIMIT",
        retryable: false,
      },
    );
  }

  if (
    media.some((item) => item.contentType === "image/gif") &&
    media.length > 1
  ) {
    throw new PublishError(
      "X does not allow a GIF to be mixed with other images in one post.",
      {
        code: "X_GIF_COMBINATION_UNSUPPORTED",
        retryable: false,
      },
    );
  }

  for (const item of media) {
    if (!IMAGE_TYPES.has(item.contentType)) {
      throw new PublishError(
        "X publishing supports up to four JPEG, PNG, WebP or GIF images. Video support is coming later.",
        {
          code: "X_UNSUPPORTED_MEDIA",
          retryable: false,
        },
      );
    }

    if (item.bytes.byteLength === 0) {
      throw new PublishError(
        "One of the selected images is empty and cannot be uploaded.",
        {
          code: "X_MEDIA_EMPTY",
          retryable: false,
        },
      );
    }

    const maxBytes =
      item.contentType === "image/gif" ? MAX_GIF_BYTES : MAX_IMAGE_BYTES;

    if (item.bytes.byteLength > maxBytes) {
      throw new PublishError(
        item.contentType === "image/gif"
          ? "X GIFs must be 15 MB or smaller."
          : "X images must be 5 MB or smaller.",
        {
          code: "X_MEDIA_TOO_LARGE",
          retryable: false,
        },
      );
    }
  }
}

async function setAltText(
  accessToken: string,
  mediaId: string,
  altText: string,
): Promise<void> {
  try {
    const response = await fetchX(MEDIA_METADATA_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        media_id: mediaId,
        alt_text: altText.slice(0, 1000),
      }),
    });

    if (!response.ok) {
      const payload = await readJson<XErrorPayload>(response);
      log.warn("X alt text update failed", {
        status: response.status,
        message: providerMessage(payload, "X rejected the alt text."),
      });
    }
  } catch (error) {
    // Alt text is an accessibility enhancement, not a reason to lose the post.
    log.warn("X alt text update failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }
}

async function uploadMedia(
  accessToken: string,
  media: PublishMedia,
): Promise<string> {
  const form = new FormData();
  form.append(
    "media",
    new Blob([media.bytes], {
      type: media.contentType,
    }),
    media.filename || "upload",
  );
  form.append(
    "media_category",
    media.contentType === "image/gif" ? "tweet_gif" : "tweet_image",
  );
  form.append("media_type", media.contentType);

  const response = await fetchX(MEDIA_UPLOAD_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: form,
  });
  const payload = await readJson<XMediaUploadPayload>(response);

  if (!response.ok) {
    xError(response, payload, "X rejected the image.");
  }

  const mediaId =
    asString(payload.data?.id) ??
    asString(payload.data?.media_id_string) ??
    asString(payload.media_id_string);

  if (!mediaId) {
    throw new PublishError(
      "X uploaded the image but did not return a media id.",
      {
        code: "X_MEDIA_UPLOAD_FAILED",
        retryable: true,
      },
    );
  }

  if (media.altText) {
    await setAltText(accessToken, mediaId, media.altText);
  }

  return mediaId;
}

export async function publishToX(
  input: PublishInput,
): Promise<PublishResult> {
  await assertPlatformAccess(input.userId, "x");
  const account = await loadAccount(input);

  let access;

  try {
    access = await getXAccessToken(input.userId, input.accountId);
  } catch (error) {
    if (error instanceof HttpError) {
      throw new PublishError(error.message, {
        code: error.code ?? "X_AUTH_FAILED",
        retryable: false,
        cause: error,
      });
    }

    throw error;
  }

  if (
    input.media.length > 0 &&
    !hasAnyScope(access.scope, ["media.write"])
  ) {
    throw new PublishError(
      "Reconnect X and grant permission to upload media.",
      {
        code: "X_MEDIA_SCOPE_REQUIRED",
        retryable: false,
      },
    );
  }

  validateText(input.text, input.media);
  validateMedia(input.media);

  const mediaIds: string[] = [];

  for (const media of input.media) {
    mediaIds.push(await uploadMedia(access.accessToken, media));
  }

  const tweetBody: {
    text: string;
    media?: { media_ids: string[] };
  } = { text: input.text };

  if (mediaIds.length > 0) {
    tweetBody.media = { media_ids: mediaIds };
  }

  const response = await fetchX(
    TWEETS_ENDPOINT,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(tweetBody),
    },
    { ambiguousOnNetworkError: true },
  );
  const payload = await readJson<XTweetPayload>(response);

  if (!response.ok) {
    xError(response, payload, "X rejected the post.", {
      ambiguousOnServerError: true,
    });
  }

  const postId = asString(payload.data?.id);

  if (!postId) {
    throw new PublishError(
      "X may have accepted the post but did not return a post id. Check X before retrying.",
      {
        code: "X_OUTCOME_UNKNOWN",
        retryable: false,
        ambiguous: true,
      },
    );
  }

  log.info("Published to X", {
    accountId: account.id,
    publicationKey: input.idempotencyKey,
  });

  return {
    platform: "x",
    externalPostId: postId,
    url: `https://x.com/${account.handle}/status/${postId}`,
    publishedAt: new Date().toISOString(),
  };
}
