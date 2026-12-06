import type { Prisma } from "@prisma/client";
import type {
  EngagementAutonomyInput,
  EngagementDraftInput,
  EngagementDraftUpdateInput,
  EngagementFilters,
  EngagementItem as EngagementItemDto,
  EngagementListResponse,
  EngagementPublishInput,
  EngagementRejectInput,
  EngagementReplyInput,
  EngagementSyncInput,
  EngagementSyncResult,
  ListeningIntent,
  ListeningPriority,
  ListeningUrgency,
} from "@alyph/shared";
import { ENGAGEMENT_STATUSES } from "@alyph/shared";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { prisma } from "../../../infrastructure/database/prisma";
import {
  emptyEngagementCounts,
  emptyEngagementSummary,
  emptyPriorityCounts,
  toEngagementConversation,
  toEngagementItem,
} from "./engagement.serializer";
import {
  getEngagementAutonomy,
  getOrCreatePolicy,
  toEngagementPolicy,
  updateEngagementPolicy,
} from "./engagement.policy.service";
import { analyzeMentions } from "../listening/listening.service";
import {
  importMentionToInbox,
  type RecommendationDecision,
} from "./engagement.recommendation.service";
import { generateReply, saveDraft } from "./engagement.reply.service";
import { publishReply } from "./engagement.publishing.service";
import { recordAudit } from "./engagement.audit.service";
import { toAction, toIntent, toPriority, toUrgency } from "./engagement.serializer";

const DEFAULT_LIMIT = 50;

type ItemRecord = Prisma.EngagementItemGetPayload<{
  include: { recommendation: true };
}>;

function itemNotFound(): never {
  throw new HttpError(
    404,
    "That engagement item no longer exists.",
    "ENGAGEMENT_ITEM_NOT_FOUND",
  );
}

async function findOwnedItem(
  userId: string,
  itemId: string,
): Promise<ItemRecord> {
  const item = await prisma.engagementItem.findFirst({
    where: { id: itemId, userId },
    include: { recommendation: true },
  });

  return item ?? itemNotFound();
}

export async function listEngagement(
  userId: string,
  filters: EngagementFilters,
): Promise<EngagementListResponse> {
  const where: Prisma.EngagementItemWhereInput = { userId, inInbox: true };

  if (filters.brandId) where.brandId = filters.brandId;
  if (filters.status) where.status = filters.status;
  if (filters.kind) where.kind = filters.kind;
  if (filters.platform) where.platform = filters.platform;
  if (filters.intent) where.intent = filters.intent;
  if (filters.urgency) where.urgency = filters.urgency;
  if (filters.priority) where.priority = filters.priority;
  if (filters.requiresHuman !== undefined) {
    where.requiresHuman = filters.requiresHuman;
  }

  if (filters.search) {
    where.OR = [
      { message: { contains: filters.search, mode: "insensitive" } },
      { author: { contains: filters.search, mode: "insensitive" } },
      { analysisSummary: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  if (filters.cursor) {
    const cursor = await prisma.engagementItem.findFirst({
      where: { id: filters.cursor, userId },
      select: { id: true },
    });

    if (!cursor) {
      throw new HttpError(
        400,
        "That page has expired. Refresh and try again.",
        "INVALID_CURSOR",
      );
    }
  }

  const countWhere: Prisma.EngagementItemWhereInput = {
    userId,
    inInbox: true,
    ...(filters.brandId ? { brandId: filters.brandId } : {}),
    ...(filters.kind ? { kind: filters.kind } : {}),
    ...(filters.platform ? { platform: filters.platform } : {}),
    ...(filters.intent ? { intent: filters.intent } : {}),
    ...(filters.urgency ? { urgency: filters.urgency } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.requiresHuman !== undefined
      ? { requiresHuman: filters.requiresHuman }
      : {}),
  };

  const limit = filters.limit ?? DEFAULT_LIMIT;
  const [
    rows,
    statusGroups,
    priorityGroups,
    urgencyGroups,
    intentGroups,
    total,
    needsHuman,
    autoPublishEligible,
    analyzed,
  ] = await Promise.all([
    prisma.engagementItem.findMany({
      where,
      include: { recommendation: true },
      orderBy: [
        { priorityRank: "desc" },
        { urgencyRank: "desc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      take: limit + 1,
      ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    }),
    prisma.engagementItem.groupBy({
      by: ["status"],
      where: countWhere,
      _count: { _all: true },
    }),
    prisma.engagementItem.groupBy({
      by: ["priority"],
      where: countWhere,
      _count: { _all: true },
    }),
    prisma.engagementItem.groupBy({
      by: ["urgency"],
      where: countWhere,
      _count: { _all: true },
    }),
    prisma.engagementItem.groupBy({
      by: ["intent"],
      where: countWhere,
      _count: { _all: true },
    }),
    prisma.engagementItem.count({ where: countWhere }),
    prisma.engagementItem.count({
      where: { ...countWhere, requiresHuman: true },
    }),
    prisma.engagementItem.count({
      where: { ...countWhere, autoPublishEligible: true },
    }),
    prisma.engagementItem.count({
      where: {
        ...countWhere,
        mention: { is: { analysisStatus: "ANALYZED" } },
      },
    }),
  ]);

  const counts = emptyEngagementCounts();
  for (const group of statusGroups) {
    if ((ENGAGEMENT_STATUSES as readonly string[]).includes(group.status)) {
      counts[group.status as keyof typeof counts] = group._count._all;
    }
  }

  const priorityCounts = emptyPriorityCounts();
  for (const group of priorityGroups) {
    priorityCounts[group.priority as ListeningPriority] = group._count._all;
  }

  const summary = emptyEngagementSummary();
  summary.total = total;
  summary.needsHuman = needsHuman;
  summary.autoPublishEligible = autoPublishEligible;
  summary.analyzed = analyzed;

  for (const group of urgencyGroups) {
    summary.byUrgency[group.urgency as ListeningUrgency] = group._count._all;
  }
  for (const group of intentGroups) {
    summary.byIntent[group.intent as ListeningIntent] = group._count._all;
  }

  const items = rows.slice(0, limit).map(toEngagementItem);
  const nextCursor =
    rows.length > limit ? items[items.length - 1]?.id ?? null : null;

  return { items, nextCursor, counts, priorityCounts, summary };
}

export async function getConversation(
  userId: string,
  itemId: string,
) {
  const item = await prisma.engagementItem.findFirst({
    where: { id: itemId, userId },
    include: {
      recommendation: true,
      replies: true,
      auditEvents: true,
    },
  });

  if (!item) itemNotFound();

  return toEngagementConversation(item);
}

export async function syncEngagement(
  userId: string,
  input: EngagementSyncInput,
): Promise<EngagementSyncResult> {
  const brand = input.brandId
    ? await prisma.brand.findFirst({ where: { id: input.brandId, userId } })
    : await prisma.brand.findFirst({ where: { userId } });

  if (!brand) {
    throw new HttpError(
      404,
      "That brand no longer exists.",
      "BRAND_NOT_FOUND",
    );
  }

  const policy = await getOrCreatePolicy(userId, brand.id);

  if (!policy.listeningEnabled) {
    throw new HttpError(
      403,
      "Social listening is off. Turn it on before importing conversations.",
      "LISTENING_DISABLED",
    );
  }

  const limit = Math.min(Math.max(input.limit ?? 25, 1), 50);
  const analysis = await analyzeMentions(userId, {
    brandId: brand.id,
    limit,
    force: false,
  });

  const candidates = await prisma.engagementRecommendation.findMany({
    where: {
      userId,
      brandId: brand.id,
      status: "OPEN",
      action: { notIn: ["monitor", "ignore"] },
      engagementItem: null,
      mention: { analysis: { isNot: null } },
    },
    include: {
      mention: { include: { analysis: true } },
    },
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    take: limit,
  });

  let created = 0;

  for (const candidate of candidates) {
    if (!candidate.mention.analysis) continue;

    const decision: RecommendationDecision = {
      action: toAction(candidate.action),
      priority: toPriority(candidate.priority),
      autonomyDecision:
        candidate.autonomyDecision === "auto_publish" ||
        candidate.autonomyDecision === "blocked" ||
        candidate.autonomyDecision === "approve"
          ? candidate.autonomyDecision
          : "suggest",
      requiresHuman: candidate.requiresHuman,
      policyReason: candidate.policyReason,
      rationale: candidate.rationale,
    };

    const itemId = await importMentionToInbox(
      userId,
      candidate.mention,
      candidate.mention.analysis,
      candidate.id,
      decision,
    );

    if (itemId) created += 1;
  }

  return {
    created,
    skipped: candidates.length - created,
    analyzed: analysis.analyzed,
    message:
      created > 0
        ? `Imported ${created} actionable conversation${created === 1 ? "" : "s"}.`
        : "No new actionable conversations. Listening will import them automatically as they arrive.",
  };
}

export async function getEngagementAutonomySettings(userId: string) {
  return getEngagementAutonomy(userId);
}

export async function updateEngagementAutonomySettings(
  userId: string,
  input: EngagementAutonomyInput,
) {
  return updateEngagementPolicy(userId, input);
}

export async function generateEngagementDraft(
  userId: string,
  itemId: string,
  input: EngagementDraftInput,
): Promise<EngagementItemDto> {
  const result = await generateReply(userId, itemId, input);
  return toEngagementItem(await findOwnedItem(userId, result.item.id));
}

export async function updateEngagementDraft(
  userId: string,
  itemId: string,
  input: EngagementDraftUpdateInput,
): Promise<EngagementItemDto> {
  const result = await saveDraft(userId, itemId, input.aiDraft);
  return toEngagementItem(await findOwnedItem(userId, result.item.id));
}

export async function approveEngagement(
  userId: string,
  itemId: string,
): Promise<EngagementItemDto> {
  const item = await findOwnedItem(userId, itemId);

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
      "Reopen this conversation before approving a reply.",
      "ENGAGEMENT_IGNORED",
    );
  }

  const latest = await prisma.engagementReply.findFirst({
    where: { engagementItemId: item.id },
    orderBy: { version: "desc" },
  });

  if (latest && !["DRAFT", "FAILED", "APPROVED"].includes(latest.status)) {
    throw new HttpError(
      409,
      "This reply cannot be approved while publishing or after it was discarded.",
      "ENGAGEMENT_REPLY_NOT_APPROVABLE",
    );
  }

  if (!latest && !item.aiDraft?.trim()) {
    throw new HttpError(
      400,
      "Generate or write a reply draft before approving.",
      "ENGAGEMENT_NO_DRAFT",
    );
  }

  if (latest) {
    await prisma.engagementReply.update({
      where: { id: latest.id },
      data: {
        status: "APPROVED",
        approvalState: "APPROVED",
        approvedAt: new Date(),
      },
    });
  } else if (item.aiDraft?.trim()) {
    await prisma.engagementReply.create({
      data: {
        userId,
        brandId: item.brandId,
        engagementItemId: item.id,
        mentionId: item.mentionId,
        version: 1,
        text: item.aiDraft.trim(),
        source: "user",
        status: "APPROVED",
        approvalState: "APPROVED",
        approvedAt: new Date(),
      },
    });
  }

  const updated = await prisma.engagementItem.update({
    where: { id: item.id },
    data: {
      status: "APPROVED",
      approvedAt: new Date(),
      requiresHuman: false,
    },
    include: { recommendation: true },
  });

  if (item.recommendationId) {
    await prisma.engagementRecommendation.update({
      where: { id: item.recommendationId },
      data: { status: "ACCEPTED" },
    });
  }

  await recordAudit({
    userId,
    brandId: item.brandId,
    engagementItemId: item.id,
    mentionId: item.mentionId,
    recommendationId: item.recommendationId,
    actorType: "user",
    actorUserId: userId,
    action: "reply.approved",
    summary: "Reply approved for publishing.",
  });

  return toEngagementItem(updated);
}

export async function rejectEngagement(
  userId: string,
  itemId: string,
  input: EngagementRejectInput = {},
): Promise<EngagementItemDto> {
  const item = await findOwnedItem(userId, itemId);

  if (item.status === "REPLIED") {
    throw new HttpError(
      409,
      "This conversation already has a reply.",
      "ENGAGEMENT_ALREADY_REPLIED",
    );
  }

  const latest = await prisma.engagementReply.findFirst({
    where: { engagementItemId: item.id },
    orderBy: { version: "desc" },
  });

  if (latest?.status === "PUBLISHING") {
    throw new HttpError(
      409,
      "A reply may already have been sent. Check the platform before rejecting it.",
      "ENGAGEMENT_PUBLISH_OUTCOME_UNKNOWN",
    );
  }

  if (latest) {
    await prisma.engagementReply.update({
      where: { id: latest.id },
      data: {
        status: "DISCARDED",
        approvalState: "REJECTED",
      },
    });
  }

  const updated = await prisma.engagementItem.update({
    where: { id: item.id },
    data: {
      aiDraft: null,
      status: "PENDING",
      approvedAt: null,
      draftedAt: null,
    },
    include: { recommendation: true },
  });

  if (item.recommendationId) {
    await prisma.engagementRecommendation.update({
      where: { id: item.recommendationId },
      data: { status: "DISMISSED" },
    });
  }

  await recordAudit({
    userId,
    brandId: item.brandId,
    engagementItemId: item.id,
    mentionId: item.mentionId,
    recommendationId: item.recommendationId,
    actorType: "user",
    actorUserId: userId,
    action: "reply.rejected",
    summary: input.reason?.trim() || "Reply rejected by the user.",
    details: input.reason ? { reason: input.reason } : null,
  });

  return toEngagementItem(updated);
}

export async function publishEngagement(
  userId: string,
  itemId: string,
  input: EngagementPublishInput = {},
): Promise<EngagementItemDto> {
  await publishReply(userId, itemId, input);
  return toEngagementItem(await findOwnedItem(userId, itemId));
}

/**
 * Legacy endpoint. It now writes the supplied text as a new version and then
 * publishes through the platform adapter, so the UI never reports a reply as
 * sent when it was only recorded locally.
 */
export async function replyEngagement(
  userId: string,
  itemId: string,
  input: EngagementReplyInput,
): Promise<EngagementItemDto> {
  const item = await findOwnedItem(userId, itemId);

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

  await saveDraft(userId, itemId, input.text);
  await approveEngagement(userId, itemId);
  await publishReply(userId, itemId);
  return toEngagementItem(await findOwnedItem(userId, itemId));
}

export async function ignoreEngagement(
  userId: string,
  itemId: string,
): Promise<EngagementItemDto> {
  const item = await findOwnedItem(userId, itemId);

  if (item.status === "IGNORED") return toEngagementItem(item);

  if (item.status === "REPLIED") {
    throw new HttpError(
      409,
      "Replied conversations cannot be ignored.",
      "ENGAGEMENT_ALREADY_REPLIED",
    );
  }

  const updated = await prisma.engagementItem.update({
    where: { id: item.id },
    data: { status: "IGNORED", ignoredAt: new Date() },
    include: { recommendation: true },
  });

  if (item.recommendationId) {
    await prisma.engagementRecommendation.update({
      where: { id: item.recommendationId },
      data: { status: "DISMISSED" },
    });
  }

  await recordAudit({
    userId,
    brandId: item.brandId,
    engagementItemId: item.id,
    mentionId: item.mentionId,
    recommendationId: item.recommendationId,
    actorType: "user",
    actorUserId: userId,
    action: "engagement.ignored",
    summary: "Conversation ignored.",
  });

  return toEngagementItem(updated);
}

export async function reopenEngagement(
  userId: string,
  itemId: string,
): Promise<EngagementItemDto> {
  const item = await findOwnedItem(userId, itemId);

  if (item.status !== "IGNORED") {
    throw new HttpError(
      409,
      "Only ignored conversations can be reopened.",
      "ENGAGEMENT_NOT_IGNORED",
    );
  }

  const updated = await prisma.engagementItem.update({
    where: { id: item.id },
    data: {
      status: item.aiDraft?.trim() ? "DRAFTED" : "PENDING",
      ignoredAt: null,
    },
    include: { recommendation: true },
  });

  if (item.recommendationId) {
    await prisma.engagementRecommendation.update({
      where: { id: item.recommendationId },
      data: { status: "OPEN" },
    });
  }

  await recordAudit({
    userId,
    brandId: item.brandId,
    engagementItemId: item.id,
    mentionId: item.mentionId,
    recommendationId: item.recommendationId,
    actorType: "user",
    actorUserId: userId,
    action: "engagement.reopened",
    summary: "Conversation reopened.",
  });

  return toEngagementItem(updated);
}

export async function getEngagementPolicy(userId: string) {
  const brand = await prisma.brand.findFirst({ where: { userId } });

  if (!brand) {
    throw new HttpError(
      400,
      "Create your brand before using engagement.",
      "BRAND_REQUIRED",
    );
  }

  return toEngagementPolicy(await getOrCreatePolicy(userId, brand.id));
}

export { toIntent, toUrgency };
