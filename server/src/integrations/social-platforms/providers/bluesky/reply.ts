import type { SocialAccount } from "@prisma/client";
import type { OAuthSession } from "@atproto/oauth-client-node";
import { logger } from "../../../../infrastructure/logging/logger";
import { hasAnyScope } from "../../../../infrastructure/security/oauth-scopes";
import { prisma } from "../../../../infrastructure/database/prisma";
import { PublishError } from "../../platform.errors";
import type {
  ReplyToMentionInput,
  ReplyToMentionResult,
} from "../../platform.types";
import { getBlueskyOAuthClient } from "./oauth-client";

const REQUEST_TIMEOUT_MS = 20_000;
const WRITE_SCOPES = ["transition:generic", "app.bsky.feed.post"];
const PUBLIC_APPVIEW = "https://public.api.bsky.app/xrpc";

const log = logger.child({ module: "bluesky-reply" });

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

async function loadAccount(input: ReplyToMentionInput): Promise<SocialAccount> {
  const account = input.accountId
    ? await prisma.socialAccount.findFirst({
        where: { id: input.accountId, userId: input.userId, platform: "bluesky" },
      })
    : await prisma.socialAccount.findUnique({
        where: { userId_platform: { userId: input.userId, platform: "bluesky" } },
      });

  if (!account) {
    throw new PublishError("Connect a Bluesky account to reply.", {
      code: "BLUESKY_NOT_CONNECTED",
      retryable: false,
    });
  }

  if (account.status !== "CONNECTED") {
    throw new PublishError("Reconnect your Bluesky account to reply.", {
      code: "BLUESKY_RECONNECT_REQUIRED",
      retryable: false,
    });
  }

  if (!account.allowComments) {
    throw new PublishError(
      "Turn on “Reply to comments” for this Bluesky account.",
      { code: "BLUESKY_COMMENTS_DISABLED", retryable: false },
    );
  }

  if (!hasAnyScope(account.scope, WRITE_SCOPES)) {
    throw new PublishError(
      "Reconnect Bluesky and grant permission to write replies.",
      { code: "BLUESKY_WRITE_SCOPE_REQUIRED", retryable: false },
    );
  }

  return account;
}

async function restoreSession(account: SocialAccount): Promise<OAuthSession> {
  try {
    const client = await getBlueskyOAuthClient();
    return await client.restore(account.did);
  } catch (error) {
    await prisma.socialAccount
      .updateMany({ where: { id: account.id }, data: { status: "EXPIRED" } })
      .catch(() => undefined);

    throw new PublishError("Reconnect your Bluesky account to reply.", {
      code: "BLUESKY_SESSION_INVALID",
      retryable: false,
      cause: error,
    });
  }
}

async function loadParentPost(uri: string): Promise<{
  uri: string;
  cid: string;
  root: { uri: string; cid: string };
}> {
  const url = new URL(`${PUBLIC_APPVIEW}/app.bsky.feed.getPostThread`);
  url.searchParams.set("uri", uri);
  url.searchParams.set("depth", "0");

  let response: Response;

  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new PublishError("Bluesky could not be reached to load the conversation.", {
      code: "BLUESKY_PROVIDER_UNAVAILABLE",
      retryable: true,
    });
  }

  if (!response.ok) {
    throw new PublishError(
      response.status === 404
        ? "That Bluesky post is no longer available."
        : "Bluesky could not load the conversation for this reply.",
      {
        code: "BLUESKY_PARENT_UNAVAILABLE",
        retryable: response.status >= 500,
        providerStatus: response.status,
      },
    );
  }

  const payload = (await response.json().catch(() => ({}))) as {
    thread?: { post?: { uri?: unknown; cid?: unknown; record?: unknown } };
  };
  const post = payload.thread?.post;
  const postUri = post ? asString(post.uri) : null;
  const postCid = post ? asString(post.cid) : null;

  if (!post || !postUri || !postCid) {
    throw new PublishError(
      "Bluesky did not return the post needed to create a threaded reply.",
      { code: "BLUESKY_PARENT_INVALID", retryable: false },
    );
  }

  const record = asRecord(post.record);
  const reply = record ? asRecord(record.reply) : null;
  const root = reply ? asRecord(reply.root) : null;
  const rootUri = root ? asString(root.uri) : null;
  const rootCid = root ? asString(root.cid) : null;

  return {
    uri: postUri,
    cid: postCid,
    root:
      rootUri && rootCid
        ? { uri: rootUri, cid: rootCid }
        : { uri: postUri, cid: postCid },
  };
}

export async function replyToBlueskyMention(
  input: ReplyToMentionInput,
): Promise<ReplyToMentionResult> {
  const account = await loadAccount(input);
  const session = await restoreSession(account);
  const parent = await loadParentPost(input.parentExternalId);

  let response: Response;

  try {
    response = await session.fetchHandler("/xrpc/com.atproto.repo.createRecord", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        repo: session.did,
        collection: "app.bsky.feed.post",
        record: {
          $type: "app.bsky.feed.post",
          text: input.text,
          createdAt: new Date().toISOString(),
          reply: {
            root: parent.root,
            parent: { uri: parent.uri, cid: parent.cid },
          },
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new PublishError(
      "The connection to Bluesky was interrupted after the reply was sent. Check Bluesky before retrying.",
      {
        code: "BLUESKY_OUTCOME_UNKNOWN",
        retryable: false,
        ambiguous: true,
        cause: error,
      },
    );
  }

  const payload = (await response.json().catch(() => ({}))) as {
    uri?: unknown;
    cid?: unknown;
    message?: unknown;
  };

  if (!response.ok) {
    if (response.status === 429) {
      throw new PublishError(
        "Bluesky is rate limiting replies right now. Alyph will retry later.",
        { code: "BLUESKY_RATE_LIMITED", retryable: true, providerStatus: 429 },
      );
    }

    throw new PublishError(
      asString(payload.message) ?? "Bluesky rejected the reply.",
      {
        code: "BLUESKY_REPLY_REJECTED",
        retryable: response.status >= 500,
        providerStatus: response.status,
      },
    );
  }

  const uri = asString(payload.uri);
  const cid = asString(payload.cid);

  if (!uri || !cid) {
    throw new PublishError(
      "Bluesky may have accepted the reply but did not return its id. Check Bluesky before retrying.",
      { code: "BLUESKY_OUTCOME_UNKNOWN", retryable: false, ambiguous: true },
    );
  }

  const rkey = uri.split("/").pop();
  log.info("Published Bluesky reply", {
    accountId: account.id,
    replyKey: input.idempotencyKey,
  });

  return {
    platform: "bluesky",
    externalReplyId: uri,
    url: rkey ? `https://bsky.app/profile/${account.handle}/post/${rkey}` : null,
    publishedAt: new Date().toISOString(),
  };
}
