import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import type { Prisma } from "@prisma/client";
import type { Platform } from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import { env } from "../config/env";
import { logger } from "../infrastructure/logging/logger";
import { prisma } from "../infrastructure/database/prisma";
import {
  markWorkerStopped,
  recordJobFailed,
  recordJobSucceeded,
  runMonitoredJob,
} from "../infrastructure/monitoring/worker-monitor";
import { readContentObject } from "../features/content/content-storage";
import { derivePostStatus } from "../features/publishing/publishing-status";
import { PublishError } from "../integrations/social-platforms/platform.errors";
import { getSocialProvider } from "../integrations/social-platforms/platform.registry";
import type { PublishMedia } from "../integrations/social-platforms/platform.types";

const log = logger.child({ module: "posts-publish-worker" });

const WORKER_ID = `${hostname()}:${process.pid}:${randomUUID()}`;
const LEASE_MS = 5 * 60 * 1000;
const BATCH_SIZE = 5;
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000];

const publicationInclude = {
  post: {
    include: {
      mediaAttachments: {
        include: { contentAsset: true },
        orderBy: { position: "asc" as const },
      },
    },
  },
  socialAccount: true,
} satisfies Prisma.PostPublicationInclude;

type ClaimedPublication = Prisma.PostPublicationGetPayload<{
  include: typeof publicationInclude;
}>;

export interface PublishSweepResult {
  recovered: number;
  claimed: number;
  processed: number;
}

function toPlatform(value: string): Platform | null {
  return PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : null;
}

function retryDelayMs(attempts: number): number {
  return (
    RETRY_DELAYS_MS[
      Math.min(Math.max(attempts - 1, 0), RETRY_DELAYS_MS.length - 1)
    ] ?? RETRY_DELAYS_MS[0]!
  );
}

async function updatePostStatus(
  tx: Prisma.TransactionClient,
  postId: string,
): Promise<void> {
  const post = await tx.post.findUnique({
    where: { id: postId },
    select: {
      status: true,
      scheduledFor: true,
      publications: { select: { status: true } },
    },
  });

  if (!post) return;

  const nextStatus = derivePostStatus(
    post.publications.map((publication) => publication.status),
    post.scheduledFor ? "SCHEDULED" : post.status,
  );

  if (nextStatus !== post.status) {
    await tx.post.update({
      where: { id: postId },
      data: { status: nextStatus },
    });
  }
}

/**
 * A worker that dies mid-call leaves the delivery in PUBLISHING. Because the
 * provider may already have accepted the request, the safe recovery is
 * NEEDS_REVIEW, never an automatic retry.
 */
async function recoverStaleLeases(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - LEASE_MS);
  const stale = await prisma.postPublication.findMany({
    where: {
      status: "PUBLISHING",
      lockedAt: { lt: cutoff },
    },
    select: { id: true, postId: true, attempts: true },
  });

  let recovered = 0;

  for (const publication of stale) {
    const didRecover = await prisma.$transaction(async (tx) => {
      const updated = await tx.postPublication.updateMany({
        where: {
          id: publication.id,
          status: "PUBLISHING",
          lockedAt: { lt: cutoff },
        },
        data: {
          status: "NEEDS_REVIEW",
          lockedAt: null,
          lockedBy: null,
          nextAttemptAt: null,
          lastErrorCode: "PUBLISH_INTERRUPTED",
          lastErrorMessage:
            "Publishing was interrupted. Check the platform before retrying.",
          lastErrorAt: now,
        },
      });

      if (updated.count === 0) return false;

      await tx.publishAttempt.updateMany({
        where: {
          publicationId: publication.id,
          attemptNumber: publication.attempts,
          status: "RUNNING",
        },
        data: {
          status: "NEEDS_REVIEW",
          finishedAt: now,
          errorCode: "PUBLISH_INTERRUPTED",
          errorMessage:
            "Publishing was interrupted. Check the platform before retrying.",
        },
      });

      await updatePostStatus(tx, publication.postId);

      return true;
    }, { maxWait: 5_000, timeout: 15_000 });

    if (didRecover) {
      recovered += 1;
      log.warn("Recovered stale publishing lease", {
        publicationId: publication.id,
        postId: publication.postId,
      });
    }
  }

  return recovered;
}

async function loadMedia(
  publication: ClaimedPublication,
): Promise<PublishMedia[]> {
  const media: PublishMedia[] = [];

  for (const item of publication.post.mediaAttachments) {
    if (
      item.contentAsset.campaignEndsAt &&
      item.contentAsset.campaignEndsAt.getTime() <= Date.now()
    ) {
      throw new PublishError(
        "A campaign image expired before this post was published. Update the post's media and retry.",
        {
          code: "MEDIA_CAMPAIGN_EXPIRED",
          retryable: false,
        },
      );
    }

    let bytes: Buffer;

    try {
      bytes = await readContentObject(item.contentAsset.bucketKey);
    } catch (error) {
      throw new PublishError(
        "One of the attached files could not be loaded. We'll try again shortly.",
        {
          code: "MEDIA_LOAD_FAILED",
          retryable: true,
          cause: error,
        },
      );
    }

    media.push({
      assetId: item.contentAssetId,
      contentType: item.contentAsset.contentType,
      bytes,
      altText: item.contentAsset.altText,
      filename: item.contentAsset.originalName,
    });
  }

  return media;
}

async function completePublication(
  publication: ClaimedPublication,
  attemptId: string,
  result: {
    externalPostId: string;
    url?: string;
    publishedAt: string;
  },
  durationMs: number,
): Promise<void> {
  const publishedAt = new Date(result.publishedAt);

  await prisma.$transaction(async (tx) => {
    const updated = await tx.postPublication.updateMany({
      where: {
        id: publication.id,
        status: "PUBLISHING",
        lockedBy: publication.lockedBy,
      },
      data: {
        status: "PUBLISHED",
        externalPostId: result.externalPostId,
        externalUrl: result.url ?? null,
        publishedAt,
        lockedAt: null,
        lockedBy: null,
        nextAttemptAt: null,
        lastErrorCode: null,
        lastErrorMessage: null,
        lastErrorAt: null,
      },
    });

    // A stale worker must not overwrite a lease recovered by another worker.
    if (updated.count === 0) return;

    await tx.publishAttempt.update({
      where: { id: attemptId },
      data: {
        status: "SUCCEEDED",
        finishedAt: new Date(),
      },
    });

    // Media usage is publication history, not draft intent. The unique key makes
    // this safe if a provider response is retried or duplicated.
    if (publication.post.mediaAttachments.length > 0) {
      await tx.mediaUsage.createMany({
        data: publication.post.mediaAttachments.map((item) => ({
          contentAssetId: item.contentAssetId,
          postId: publication.postId,
          publicationId: publication.id,
          platform: publication.platform,
          publishedAt,
        })),
        skipDuplicates: true,
      });
    }

    await tx.strategySlot.updateMany({
      where: { postId: publication.postId },
      data: { status: "PUBLISHED", planningNote: null },
    });

    await updatePostStatus(tx, publication.postId);
  }, { maxWait: 5_000, timeout: 15_000 });

  log.info("Post publication succeeded", {
    publicationId: publication.id,
    postId: publication.postId,
    platform: publication.platform,
  });

  try {
    await recordJobSucceeded("posts.publish", "publish", durationMs, {
      metadata: {
        publicationId: publication.id,
        postId: publication.postId,
        platform: publication.platform,
      },
    });
  } catch (error) {
    log.warn("Could not record publishing success", {
      publicationId: publication.id,
      error: error instanceof Error ? error.message : error,
    });
  }
}

async function failPublication(
  publication: ClaimedPublication,
  attemptId: string,
  error: unknown,
  durationMs: number,
): Promise<void> {
  const publishError =
    error instanceof PublishError
      ? error
      : new PublishError(
          "Publishing failed unexpectedly. Check the platform before retrying.",
          {
            code: "PUBLISH_UNKNOWN_ERROR",
            retryable: false,
            ambiguous: true,
            cause: error,
          },
        );

  const canRetry =
    publishError.retryable &&
    !publishError.ambiguous &&
    publication.attempts < publication.maxAttempts;
  const nextStatus = publishError.ambiguous
    ? "NEEDS_REVIEW"
    : canRetry
      ? "PENDING"
      : "FAILED";
  const attemptStatus = publishError.ambiguous
    ? "NEEDS_REVIEW"
    : canRetry
      ? "RETRYING"
      : "FAILED";
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const updated = await tx.postPublication.updateMany({
      where: {
        id: publication.id,
        status: "PUBLISHING",
        lockedBy: publication.lockedBy,
      },
      data: {
        status: nextStatus,
        nextAttemptAt: canRetry
          ? new Date(
              now.getTime() +
                (publishError.retryAfterMs ?? retryDelayMs(publication.attempts)),
            )
          : null,
        lockedAt: null,
        lockedBy: null,
        lastErrorCode: publishError.code,
        lastErrorMessage: publishError.message,
        lastErrorAt: now,
      },
    });

    if (updated.count === 0) return;

    await tx.publishAttempt.update({
      where: { id: attemptId },
      data: {
        status: attemptStatus,
        finishedAt: now,
        errorCode: publishError.code,
        errorMessage: publishError.message,
        providerStatus: publishError.providerStatus ?? null,
      },
    });

    await updatePostStatus(tx, publication.postId);
  }, { maxWait: 5_000, timeout: 15_000 });

  log.warn("Post publication failed", {
    publicationId: publication.id,
    postId: publication.postId,
    platform: publication.platform,
    status: nextStatus,
    code: publishError.code,
    retryable: publishError.retryable,
    ambiguous: publishError.ambiguous,
  });

  try {
    await recordJobFailed(
      "posts.publish",
      "publish",
      publishError,
      durationMs,
      {
        metadata: {
          publicationId: publication.id,
          postId: publication.postId,
          platform: publication.platform,
          status: nextStatus,
          code: publishError.code,
        },
      },
    );
  } catch (monitorError) {
    log.warn("Could not record publishing failure", {
      publicationId: publication.id,
      error:
        monitorError instanceof Error
          ? monitorError.message
          : monitorError,
    });
  }
}

async function releaseCancelledPublication(
  publication: ClaimedPublication,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const updated = await tx.postPublication.updateMany({
      where: {
        id: publication.id,
        status: "PUBLISHING",
        lockedBy: publication.lockedBy,
      },
      data: {
        status: "CANCELLED",
        lockedAt: null,
        lockedBy: null,
        nextAttemptAt: null,
      },
    });

    if (updated.count === 0) return;

    await updatePostStatus(tx, publication.postId);
  }, { maxWait: 5_000, timeout: 15_000 });
}

async function releaseFuturePublication(
  publication: ClaimedPublication,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const updated = await tx.postPublication.updateMany({
      where: {
        id: publication.id,
        status: "PUBLISHING",
        lockedBy: publication.lockedBy,
      },
      data: {
        status: "PENDING",
        lockedAt: null,
        lockedBy: null,
        nextAttemptAt: null,
        // The claim consumed an attempt, but nothing was sent to the provider.
        attempts: { decrement: 1 },
      },
    });

    if (updated.count === 0) return;

    await updatePostStatus(tx, publication.postId);
  }, { maxWait: 5_000, timeout: 15_000 });
}

async function processPublication(
  publicationId: string,
): Promise<void> {
  const startedAt = Date.now();
  const publication = await prisma.postPublication.findUnique({
    where: { id: publicationId },
    include: publicationInclude,
  });

  if (!publication) return;

  if (
    publication.status !== "PUBLISHING" ||
    publication.lockedBy !== WORKER_ID
  ) {
    return;
  }

  if (publication.post.status === "CANCELLED") {
    await releaseCancelledPublication(publication);
    return;
  }

  if (
    publication.post.scheduledFor &&
    publication.post.scheduledFor.getTime() > Date.now()
  ) {
    await releaseFuturePublication(publication);
    return;
  }

  if (publication.attempts > publication.maxAttempts) {
    const attempt = await prisma.publishAttempt.create({
      data: {
        publicationId: publication.id,
        attemptNumber: publication.attempts,
        status: "FAILED",
        finishedAt: new Date(),
        errorCode: "PUBLISH_ATTEMPTS_EXHAUSTED",
        errorMessage: "This delivery used all of its publishing attempts.",
      },
    });

    await failPublication(
      publication,
      attempt.id,
      new PublishError("This delivery used all of its publishing attempts.", {
        code: "PUBLISH_ATTEMPTS_EXHAUSTED",
        retryable: false,
      }),
      Date.now() - startedAt,
    );
    return;
  }

  if (!publication.socialAccountId || !publication.socialAccount) {
    const attempt = await prisma.publishAttempt.create({
      data: {
        publicationId: publication.id,
        attemptNumber: publication.attempts,
        status: "FAILED",
        finishedAt: new Date(),
        errorCode: "SOCIAL_ACCOUNT_DISCONNECTED",
        errorMessage:
          "That social account was disconnected before publishing.",
      },
    });

    await failPublication(
      publication,
      attempt.id,
      new PublishError(
        "That social account was disconnected before publishing.",
        {
          code: "SOCIAL_ACCOUNT_DISCONNECTED",
          retryable: false,
        },
      ),
      Date.now() - startedAt,
    );
    return;
  }

  const platform = toPlatform(publication.platform);
  const provider = platform ? getSocialProvider(platform) : null;

  if (!provider) {
    const attempt = await prisma.publishAttempt.create({
      data: {
        publicationId: publication.id,
        attemptNumber: publication.attempts,
        status: "FAILED",
        finishedAt: new Date(),
        errorCode: "PROVIDER_UNAVAILABLE",
        errorMessage: `Publishing to ${publication.platform} is not available yet.`,
      },
    });

    await failPublication(
      publication,
      attempt.id,
      new PublishError(
        `Publishing to ${publication.platform} is not available yet.`,
        {
          code: "PROVIDER_UNAVAILABLE",
          retryable: false,
        },
      ),
      Date.now() - startedAt,
    );
    return;
  }

  const attempt = await prisma.publishAttempt.create({
    data: {
      publicationId: publication.id,
      attemptNumber: publication.attempts,
      status: "RUNNING",
    },
  });

  try {
    const media = await loadMedia(publication);
    const result = await provider.publish({
      userId: publication.post.userId,
      accountId: publication.socialAccount.id,
      text: publication.bodyOverride ?? publication.post.body,
      media,
      idempotencyKey: publication.idempotencyKey,
    });

    await completePublication(
      publication,
      attempt.id,
      result,
      Date.now() - startedAt,
    );
  } catch (error) {
    await failPublication(
      publication,
      attempt.id,
      error,
      Date.now() - startedAt,
    );
  }
}

async function claimAndProcess(now: Date): Promise<number> {
  const leaseCutoff = new Date(now.getTime() - LEASE_MS);
  const candidates = await prisma.postPublication.findMany({
    where: {
      status: "PENDING",
      socialAccountId: { not: null },
      OR: [
        { nextAttemptAt: null },
        { nextAttemptAt: { lte: now } },
      ],
      post: {
        status: {
          notIn: ["DRAFT", "CANCELLED", "PUBLISHED"],
        },
        scheduledFor: { lte: now },
      },
    },
    orderBy: [{ nextAttemptAt: "asc" }, { createdAt: "asc" }],
    take: BATCH_SIZE,
    select: { id: true, postId: true },
  });

  let processed = 0;

  for (const candidate of candidates) {
    const claimed = await prisma.postPublication.updateMany({
      where: {
        id: candidate.id,
        status: "PENDING",
        OR: [
          { lockedAt: null },
          { lockedAt: { lt: leaseCutoff } },
        ],
      },
      data: {
        status: "PUBLISHING",
        lockedAt: now,
        lockedBy: WORKER_ID,
        attempts: { increment: 1 },
        nextAttemptAt: null,
      },
    });

    if (claimed.count === 0) continue;

    await prisma.post.updateMany({
      where: {
        id: candidate.postId,
        status: {
          in: [
            "SCHEDULED",
            "PUBLISHING",
            "PARTIAL",
            "FAILED",
            "NEEDS_REVIEW",
          ],
        },
        scheduledFor: { lte: now },
      },
      data: { status: "PUBLISHING" },
    });

    processed += 1;
    await processPublication(candidate.id);
  }

  return processed;
}

/**
 * One pass of the publishing queue. Exported for operational scripts and
 * smoke tests; the server starts it on an interval in `startWorkers`.
 */
export async function runPublishSweep(): Promise<PublishSweepResult> {
  return runMonitoredJob(
    "posts.publish",
    "publish-sweep",
    async () => {
      const now = new Date();
      const recovered = await recoverStaleLeases(now);
      const processed = await claimAndProcess(now);

      return {
        recovered,
        claimed: processed,
        processed,
      };
    },
    {
      classify: (result) => ({
        status: result.recovered > 0 ? "DEGRADED" : "HEALTHY",
        error:
          result.recovered > 0
            ? `${result.recovered} stale publishing lease(s) recovered.`
            : undefined,
        metadata: { ...result },
      }),
      emitEvent: false,
    },
  );
}

export function startPublishWorker(): () => Promise<void> {
  let stopped = false;
  let running: Promise<void> | null = null;

  const sweep = (): void => {
    if (stopped || running) return;

    running = (async () => {
      try {
        const result = await runPublishSweep();

        if (result.recovered > 0 || result.processed > 0) {
          log.info("Publishing sweep completed", { ...result });
        }
      } catch (error) {
        log.error("Publishing sweep failed", { error });
      } finally {
        running = null;
      }
    })();
  };

  const timer = setInterval(sweep, env.PUBLISH_WORKER_INTERVAL_MS);
  timer.unref();
  sweep();

  log.info("Publishing worker started", {
    intervalMs: env.PUBLISH_WORKER_INTERVAL_MS,
    workerId: WORKER_ID,
  });

  return async () => {
    stopped = true;
    clearInterval(timer);

    if (running) await running;

    try {
      await markWorkerStopped("posts.publish");
    } catch (error) {
      log.warn("Could not mark publishing worker stopped", { error });
    }

    log.info("Publishing worker stopped");
  };
}
