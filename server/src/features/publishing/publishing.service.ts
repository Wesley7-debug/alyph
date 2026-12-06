import type { Post } from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";
import { prisma } from "../../infrastructure/database/prisma";
import { getPost } from "../posts/posts.service";

/**
 * Re-queues deliveries that stopped in a terminal failure state. Ambiguous
 * outcomes are only retried after the user explicitly asks, because the first
 * request may already have reached the platform.
 */
export async function retryPostPublications(
  userId: string,
  postId: string,
): Promise<Post> {
  const post = await prisma.post.findFirst({
    where: { id: postId, userId },
    include: { publications: true },
  });

  if (!post) {
    throw new HttpError(
      404,
      "That post no longer exists.",
      "POST_NOT_FOUND",
    );
  }

  if (
    post.status !== "FAILED" &&
    post.status !== "PARTIAL" &&
    post.status !== "NEEDS_REVIEW"
  ) {
    throw new HttpError(
      409,
      "This post has no failed deliveries to retry.",
      "POST_NOT_RETRYABLE",
    );
  }

  const retryable = post.publications.filter(
    (publication) =>
      publication.status === "FAILED" ||
      publication.status === "NEEDS_REVIEW",
  );

  if (retryable.length === 0) {
    throw new HttpError(
      409,
      "This post has no failed deliveries to retry.",
      "POST_NOT_RETRYABLE",
    );
  }

  const now = new Date();
  const hasPublished = post.publications.some(
    (publication) => publication.status === "PUBLISHED",
  );

  await prisma.$transaction(
    async (tx) => {
      let reset = 0;

      for (const publication of retryable) {
        const updated = await tx.postPublication.updateMany({
          where: {
            id: publication.id,
            status: { in: ["FAILED", "NEEDS_REVIEW"] },
          },
          data: {
            status: "PENDING",
            nextAttemptAt: now,
            lockedAt: null,
            lockedBy: null,
            lastErrorCode: null,
            lastErrorMessage: null,
            lastErrorAt: null,
            // Keep the audit trail and its unique attempt numbers. Bumping the
            // ceiling gives the user a fresh retry budget.
            maxAttempts: publication.attempts + 3,
          },
        });

        reset += updated.count;
      }

      if (reset === 0) {
        throw new HttpError(
          409,
          "This post is already being retried.",
          "POST_NOT_RETRYABLE",
        );
      }

      const updatedPost = await tx.post.updateMany({
        where: {
          id: postId,
          status: { in: ["FAILED", "PARTIAL", "NEEDS_REVIEW"] },
        },
        data: {
          status: hasPublished ? "PARTIAL" : "SCHEDULED",
          scheduledFor: now,
        },
      });

      if (updatedPost.count === 0) {
        throw new HttpError(
          409,
          "This post is already being retried.",
          "POST_NOT_RETRYABLE",
        );
      }
    },
    { maxWait: 5_000, timeout: 15_000 },
  );

  return getPost(userId, postId);
}
