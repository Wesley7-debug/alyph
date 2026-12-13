import type { SocialAccount } from "@prisma/client";
import { platformTextLength } from "@alyph/shared";
import { assertPlatformAccess } from "../../../../features/billing/platform-access";
import { getXAccessToken } from "../../../../features/social-accounts/x-oauth.service";
import { hasAnyScope } from "../../../../infrastructure/security/oauth-scopes";
import { prisma } from "../../../../infrastructure/database/prisma";
import { PublishError } from "../../platform.errors";
import type {
  ReplyToMentionInput,
  ReplyToMentionResult,
} from "../../platform.types";

const TWEETS_ENDPOINT = "https://api.x.com/2/tweets";
const REQUEST_TIMEOUT_MS = 20_000;
const X_TEXT_LIMIT = 280;

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function providerMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as {
    detail?: unknown;
    title?: unknown;
    errors?: Array<{ message?: unknown; detail?: unknown }>;
  };
  const errors = Array.isArray(record.errors) ? record.errors : [];

  for (const error of errors) {
    const message = asString(error.message) ?? asString(error.detail);
    if (message) return message.slice(0, 500);
  }

  return (asString(record.detail) ?? asString(record.title))?.slice(0, 500) ?? null;
}

async function loadAccount(input: ReplyToMentionInput): Promise<SocialAccount> {
  const account = input.accountId
    ? await prisma.socialAccount.findFirst({
        where: { id: input.accountId, userId: input.userId, platform: "x" },
      })
    : await prisma.socialAccount.findUnique({
        where: { userId_platform: { userId: input.userId, platform: "x" } },
      });

  if (!account) {
    throw new PublishError("Connect an X account to reply.", {
      code: "X_NOT_CONNECTED",
      retryable: false,
    });
  }

  if (account.status !== "CONNECTED") {
    throw new PublishError("Reconnect your X account to reply.", {
      code: "X_RECONNECT_REQUIRED",
      retryable: false,
    });
  }

  if (!account.allowComments) {
    throw new PublishError("Turn on “Reply to comments” for this X account.", {
      code: "X_COMMENTS_DISABLED",
      retryable: false,
    });
  }

  if (!hasAnyScope(account.scope, ["tweet.write"])) {
    throw new PublishError(
      "Reconnect X and grant permission to write replies.",
      { code: "X_WRITE_SCOPE_REQUIRED", retryable: false },
    );
  }

  return account;
}

export async function replyToXMention(
  input: ReplyToMentionInput,
): Promise<ReplyToMentionResult> {
  await assertPlatformAccess(input.userId, "x");
  const account = await loadAccount(input);

  if (!input.text.trim()) {
    throw new PublishError("Add reply text before publishing.", {
      code: "X_EMPTY_REPLY",
      retryable: false,
    });
  }

  if (platformTextLength(input.text, "x") > X_TEXT_LIMIT) {
    throw new PublishError("X replies can be at most 280 characters.", {
      code: "X_REPLY_TOO_LONG",
      retryable: false,
    });
  }

  const access = await getXAccessToken(input.userId, account.id);

  let response: Response;

  try {
    response = await fetch(TWEETS_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: input.text,
        reply: { in_reply_to_tweet_id: input.parentExternalId },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new PublishError(
      "The connection to X was interrupted after the reply was sent. Check X before retrying.",
      {
        code: "X_OUTCOME_UNKNOWN",
        retryable: false,
        ambiguous: true,
        cause: error,
      },
    );
  }

  const payload = (await response.json().catch(() => ({}))) as {
    data?: { id?: unknown };
    detail?: unknown;
    title?: unknown;
  };

  if (!response.ok) {
    if (response.status === 429) {
      throw new PublishError(
        "X is rate limiting replies right now. Alyph will retry later.",
        { code: "X_RATE_LIMITED", retryable: true, providerStatus: 429 },
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new PublishError(
        "X did not allow this reply. Reconnect and check the app permissions.",
        {
          code: "X_REPLY_FORBIDDEN",
          retryable: false,
          providerStatus: response.status,
        },
      );
    }

    throw new PublishError(providerMessage(payload) ?? "X rejected the reply.", {
      code: "X_REPLY_REJECTED",
      retryable: response.status >= 500,
      providerStatus: response.status,
    });
  }

  const replyId = asString(payload.data?.id);

  if (!replyId) {
    throw new PublishError(
      "X may have accepted the reply but did not return its id. Check X before retrying.",
      { code: "X_OUTCOME_UNKNOWN", retryable: false, ambiguous: true },
    );
  }

  return {
    platform: "x",
    externalReplyId: replyId,
    url: `https://x.com/${account.handle}/status/${replyId}`,
    publishedAt: new Date().toISOString(),
  };
}
