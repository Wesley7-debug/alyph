import type { EngagementItem, EngagementReply } from "@prisma/client";
import type { EngagementPublishInput, ListeningIntent, Platform } from "@alyph/shared";
import { prisma } from "../../../infrastructure/database/prisma";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { logger } from "../../../infrastructure/logging/logger";
import { getSocialProvider } from "../../../integrations/social-platforms/platform.registry";
import { PublishError } from "../../../integrations/social-platforms/platform.errors";
import { getOrCreatePolicy } from "./engagement.policy.service";
import { recordAudit } from "./engagement.audit.service";
import { rememberConversation } from "../../../agent/character/character-memory.service";

const log = logger.child({ module: "engagement.publishing" });

interface PublishOptions {
  automatic?: boolean;
}

function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;

  if (error instanceof PublishError) {
    return new HttpError(
      error.retryable ? 503 : 409,
      error.message,
      error.code ?? "ENGAGEMENT_PUBLISH_FAILED",
      {
        retryable: error.retryable,
        ambiguous: error.ambiguous,
        providerStatus: error.providerStatus,
      },
    );
  }

  return new HttpError(
    502,
    "The reply could not be published. Please try again.",
    "ENGAGEMENT_PUBLISH_FAILED",
  );
}

async function resolveReply(
  item: EngagementItem,
  replyId?: string,
): Promise<EngagementReply | null> {
  if (replyId) {
    return prisma.engagementReply.findFirst({
      where: { id: replyId, engagementItemId: item.id },
    });
  }

  const approved = await prisma.engagementReply.findFirst({
    where: { engagementItemId: item.id, status: "APPROVED" },
    orderBy: { version: "desc" },
  });
  if (approved) return approved;

  const latest = await prisma.engagementReply.findFirst({
    where: { engagementItemId: item.id },
    orderBy: { version: "desc" },
  });
  if (latest) return latest;

  return null;
}

async function publishedToday(brandId: string): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return prisma.engagementReply.count({
    where: {
      brandId,
      automatic: true,
      OR: [
        { status: "PUBLISHED", publishedAt: { gte: start } },
        { status: "PUBLISHING", createdAt: { gte: start } },
      ],
    },
  });
}

export async function publishReply(
  userId: string,
  itemId: string,
  input: EngagementPublishInput = {},
  options: PublishOptions = {},
): Promise<EngagementItem> {
  const item = await prisma.engagementItem.findFirst({
    where: { id: itemId, userId },
    include: {
      mention: { include: { analysis: true } },
      recommendation: true,
      brand: true,
    },
  });

  if (!item) {
    throw new HttpError(
      404,
      "That engagement item no longer exists.",
      "ENGAGEMENT_ITEM_NOT_FOUND",
    );
  }

  if (item.status === "REPLIED") {
    throw new HttpError(
      409,
      "This conversation already has a reply.",
      "ENGAGEMENT_ALREADY_REPLIED",
    );
  }

  if (item.status === "IGNORED") {
    throw new HttpError(
      409,
      "This conversation was ignored. Reopen it before replying.",
      "ENGAGEMENT_IGNORED",
    );
  }

  const reply = await resolveReply(item, input.replyId);

  if (!reply?.text.trim()) {
    throw new HttpError(
      400,
      "Generate or write a reply before publishing.",
      "ENGAGEMENT_NO_DRAFT",
    );
  }

  if (!item.mention?.externalId) {
    throw new HttpError(
      400,
      "This conversation has no platform reply target, so it can only be recorded manually.",
      "ENGAGEMENT_NO_REPLY_TARGET",
    );
  }

  const policy = await getOrCreatePolicy(userId, item.brandId);

  if (options.automatic) {
    if (
      !policy.listeningEnabled ||
      item.brand.autonomyMode !== "autopilot"
    ) {
      throw new HttpError(
        409,
        "Autopilot replies are not enabled for this brand.",
        "ENGAGEMENT_AUTOPILOT_DISABLED",
      );
    }

    if (
      !item.autoPublishEligible ||
      item.policyDecision !== "auto_publish" ||
      item.requiresHuman ||
      !item.recommendation ||
      item.recommendation.autonomyDecision !== "auto_publish" ||
      !item.mention.analysis ||
      item.mention.analysis.opportunityScore < policy.minOpportunityScore ||
      !policy.autoPublishPlatforms.includes(item.platform as Platform) ||
      !policy.autoPublishIntents.includes(item.intent as ListeningIntent) ||
      item.relevance < policy.minRelevance ||
      (item.recommendation.action === "address_complaint" &&
        policy.requireApprovalForComplaints) ||
      (item.recommendation.action === "sales_outreach" &&
        policy.requireApprovalForSales)
    ) {
      throw new HttpError(
        409,
        "This reply no longer meets the automatic publishing policy and needs review.",
        "ENGAGEMENT_AUTOPUBLISH_POLICY_CHANGED",
      );
    }

    if (reply.status !== "DRAFT" || reply.approvalState !== "NOT_REQUIRED") {
      throw new HttpError(
        409,
        "This reply is not eligible for automatic publishing.",
        "ENGAGEMENT_AUTOPUBLISH_REPLY_NOT_ELIGIBLE",
      );
    }
    const used = await publishedToday(item.brandId);
    if (used >= policy.dailyAutoReplyLimit) {
      throw new HttpError(
        429,
        "The daily automatic reply limit has been reached. This reply needs human approval.",
        "ENGAGEMENT_AUTO_LIMIT_REACHED",
      );
    }
  } else if (
    item.status !== "APPROVED" ||
    reply.status !== "APPROVED" ||
    reply.approvalState !== "APPROVED"
  ) {
    throw new HttpError(
      409,
      "Approve this reply before publishing it.",
      "ENGAGEMENT_APPROVAL_REQUIRED",
    );
  }

  const provider = getSocialProvider(item.platform as Platform);
  if (!provider?.replyToMention) {
    await recordAudit({
      userId,
      brandId: item.brandId,
      engagementItemId: item.id,
      mentionId: item.mentionId,
      recommendationId: item.recommendationId,
      actorType: options.automatic ? "ai" : "user",
      actorUserId: options.automatic ? null : userId,
      action: "reply.blocked",
      summary: `${item.platform} does not support replies through Alyph yet.`,
    });

    throw new HttpError(
      501,
      `${item.platform} replies are not available through Alyph yet. The reply was kept as a draft.`,
      "ENGAGEMENT_REPLY_UNSUPPORTED",
    );
  }

  // Two paths can reach this point for one conversation: the listening worker
  // and the agent. Only one of them may ever publish.
  const inFlight = await prisma.engagementReply.findFirst({
    where: {
      engagementItemId: item.id,
      id: { not: reply.id },
      status: "PUBLISHING",
    },
    select: { id: true },
  });
  if (inFlight) {
    throw new HttpError(
      409,
      "A reply for this conversation is already being published. Refresh before trying again.",
      "ENGAGEMENT_PUBLISH_IN_PROGRESS",
    );
  }

  const claimed = await prisma.engagementReply.updateMany({
    where: {
      id: reply.id,
      status: options.automatic ? "DRAFT" : "APPROVED",
      approvalState: options.automatic ? "NOT_REQUIRED" : "APPROVED",
    },
    data: { status: "PUBLISHING", automatic: options.automatic ?? false },
  });
  if (claimed.count !== 1) {
    throw new HttpError(
      409,
      "This reply is already being published or its approval changed. Refresh before trying again.",
      "ENGAGEMENT_PUBLISH_IN_PROGRESS",
    );
  }

  let providerResult: Awaited<ReturnType<typeof provider.replyToMention>> | null = null;
  try {
    providerResult = await provider.replyToMention({
      userId,
      parentExternalId: item.mention.externalId,
      text: reply.text,
      idempotencyKey: reply.id,
    });

    const [updatedReply, updatedItem] = await prisma.$transaction([
      prisma.engagementReply.update({
        where: { id: reply.id },
        data: {
          status: "PUBLISHED",
          automatic: options.automatic ?? false,
          approvalState: "APPROVED",
          approvedAt: reply.approvedAt ?? new Date(),
          publishedAt: new Date(providerResult.publishedAt),
          provider: providerResult.platform,
          externalReplyId: providerResult.externalReplyId,
          externalUrl: providerResult.url,
          publishError: null,
        },
      }),
      prisma.engagementItem.update({
        where: { id: item.id },
        data: {
          replyText: reply.text,
          status: "REPLIED",
          repliedAt: new Date(providerResult.publishedAt),
          aiDraft: reply.text,
        },
      }),
    ]);

    try {
      if (item.recommendationId) {
        await prisma.engagementRecommendation.updateMany({
          where: { id: item.recommendationId },
          data: { status: "ACTIONED" },
        });
      }

      if (item.mention) {
        await rememberConversation({
          userId,
          brandId: item.brandId,
          platform: item.platform,
          author: item.author,
          authorHandle: item.authorHandle,
          mentionText: item.mention.text,
          replyText: reply.text,
          topics: item.mention.analysis?.topics ?? [],
        });
      }

      await recordAudit({
        userId,
        brandId: item.brandId,
        engagementItemId: item.id,
        mentionId: item.mentionId,
        recommendationId: item.recommendationId,
        actorType: options.automatic ? "ai" : "user",
        actorUserId: options.automatic ? null : userId,
        action: options.automatic ? "reply.auto_published" : "reply.published",
        summary: options.automatic
          ? "Reply published automatically under the listening policy."
          : "Reply published to the platform.",
        details: {
          platform: providerResult.platform,
          externalReplyId: providerResult.externalReplyId,
          url: providerResult.url,
          replyVersion: updatedReply.version,
        },
      });
    } catch (postPublishError) {
      // The platform and local reply state already confirm success. Do not
      // return a publish failure here: callers could retry an action that
      // already happened. Keep the audit/repair issue visible in server logs.
      log.error("Reply published but post-publish bookkeeping failed", {
        itemId: item.id,
        replyId: reply.id,
        externalReplyId: providerResult.externalReplyId,
        error:
          postPublishError instanceof Error
            ? postPublishError.message
            : postPublishError,
      });
    }

    log.info("Engagement reply published", {
      itemId: item.id,
      platform: providerResult.platform,
      automatic: options.automatic ?? false,
    });

    return updatedItem;
  } catch (error) {
    const httpError = toHttpError(error);

    await prisma.engagementReply.updateMany({
      where: { id: reply.id, status: "PUBLISHING" },
      data: {
        // A timeout or a database error after provider acceptance has an
        // unknown outcome. Keep the claim so a later request cannot duplicate
        // a reply that may already exist on the platform.
        status:
          providerResult ||
          (httpError.details as { ambiguous?: boolean } | undefined)?.ambiguous
            ? "PUBLISHING"
            : "FAILED",
        publishError: httpError.message.slice(0, 1000),
      },
    });

    try {
      await recordAudit({
        userId,
        brandId: item.brandId,
        engagementItemId: item.id,
        mentionId: item.mentionId,
        recommendationId: item.recommendationId,
        actorType: options.automatic ? "ai" : "user",
        actorUserId: options.automatic ? null : userId,
        action: "reply.failed",
        summary: httpError.message,
        details: {
          code: httpError.code,
          retryable: (httpError.details as { retryable?: boolean } | undefined)
            ?.retryable,
        },
      });
    } catch (auditError) {
      log.error("Could not record failed reply audit event", {
        itemId: item.id,
        replyId: reply.id,
        error: auditError instanceof Error ? auditError.message : auditError,
      });
    }

    throw httpError;
  }
}
