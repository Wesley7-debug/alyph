import type { Prisma } from "@prisma/client";
import type {
  ApproveStrategyResponse,
  GenerateStrategyInput,
  Platform,
  StrategyFilters,
  StrategyPlanningResult,
  StrategyQualityReport,
  WeeklyStrategy,
} from "@alyph/shared";
import { aiService } from "../../../integrations/ai/ai.service";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { assertBillingLimit } from "../../billing/billing.service";
import { logger } from "../../../infrastructure/logging/logger";
import { isUniqueConstraintError } from "../../../infrastructure/database/prisma-errors";
import { prisma } from "../../../infrastructure/database/prisma";
import {
  addDaysToDateKey,
  dateKeyToUtcMidnight,
  nextMondayDateKey,
  startOfMondayWeek,
  utcMidnightToDateKey,
  zonedLocalDateTimeToUtc,
} from "../../../infrastructure/time/timezone";
import { loadBusinessContext } from "./intelligence/business-context";
import { selectMediaForSlot } from "./intelligence/content-intelligence";
import {
  critiqueText,
  evaluateStrategyPlan,
} from "./intelligence/content-diversity";
import { runWeeklyResearch } from "./intelligence/research-intelligence";
import type {
  AiStrategyOutput,
  AiStrategySlot,
  BusinessContext,
  MediaCandidate,
  PlatformSpec,
} from "./intelligence/intelligence.types";
import {
  fitCaptionToPlatform,
  getPlatformSpec,
  maxImagesForPlatform,
  supportedStrategyPlatforms,
} from "./intelligence/platform-intelligence";
import {
  buildStrategyPrompt,
  parseAiStrategyOutput,
} from "./intelligence/strategy-generation";
import { listSocialAccounts } from "../../social-accounts/social-accounts.service";
import {
  strategyInclude,
  toWeeklyStrategies,
  toWeeklyStrategy,
  type StrategyRecord,
} from "./strategies.serializer";

const log = logger.child({ module: "strategies.service" });

const DEFAULT_POSTS_PER_WEEK = 5;
const MAX_SLOTS = 21;

const PLATFORM_LABELS: Record<string, string> = {
  x: "X",
  bluesky: "Bluesky",
  linkedin: "LinkedIn",
};

interface PlannedSlot extends AiStrategySlot {
  mediaAssetIds: string[];
}

function normalizedCopy(value: string): string {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function repeatsRecentCopy(
  slot: AiStrategySlot,
  context: BusinessContext,
  now: Date,
): boolean {
  const current = normalizedCopy(slot.caption);
  if (!current) return false;

  const currentWords = new Set(current.split(/\s+/).filter(Boolean));

  return context.performance.recentPublished.some((publication) => {
    if (
      publication.platform !== slot.platform ||
      now.getTime() - new Date(publication.publishedAt).getTime() > 90 * 86_400_000
    ) {
      return false;
    }

    const previous = normalizedCopy(publication.bodyPreview);
    if (!previous) return false;

    if (
      current === previous ||
      (previous.length >= 100 && current.startsWith(previous)) ||
      (current.length >= 100 && previous.startsWith(current))
    ) {
      return true;
    }

    const previousWords = new Set(previous.split(/\s+/).filter(Boolean));
    if (currentWords.size < 5 || previousWords.size < 5) return false;

    const overlap = [...currentWords].filter((word) => previousWords.has(word)).length;
    return overlap / Math.min(currentWords.size, previousWords.size) >= 0.9;
  });
}

function strategyNotFound(): never {
  throw new HttpError(
    404,
    "That strategy no longer exists.",
    "STRATEGY_NOT_FOUND",
  );
}

function labelOf(platform: Platform): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

async function findOwnedStrategy(
  userId: string,
  strategyId: string,
): Promise<StrategyRecord> {
  const strategy = await prisma.weeklyStrategy.findFirst({
    where: { id: strategyId, userId },
    include: strategyInclude,
  });

  return strategy ?? strategyNotFound();
}

function connectedPlatforms(context: BusinessContext): Platform[] {
  const supported = new Set(supportedStrategyPlatforms());

  return [
    ...new Set(
      context.accounts
        .filter(
          (account) =>
            account.status === "CONNECTED" &&
            account.canPublish &&
            supported.has(account.platform),
        )
        .map((account) => account.platform),
    ),
  ];
}

function compactContext(
  context: BusinessContext,
  input: GenerateStrategyInput,
  platforms: Platform[],
  quality: StrategyQualityReport | null,
): Prisma.InputJsonValue {
  return {
    generatedAt: context.generatedAt,
    brand: context.brand,
    user: context.user,
    accounts: context.accounts,
    content: {
      totalAssets: context.content.totalAssets,
      imageAssets: context.content.imageAssets,
      videoAssets: context.content.videoAssets,
      unusedAssets: context.content.unusedAssets,
      activeCampaigns: context.content.activeCampaigns,
      categories: context.content.categories,
    },
    performance: context.performance,
    learnedInsights: context.learnedInsights,
    research: context.research,
    researchFindings: context.researchFindings.map((finding) => ({
      id: finding.id,
      kind: finding.kind,
      title: finding.title,
      confidence: finding.confidence,
      relevance: finding.relevance,
      expiresAt: finding.expiresAt,
    })),
    opportunities: context.opportunities.map((opportunity) => ({
      id: opportunity.id,
      title: opportunity.title,
      score: opportunity.score,
      confidence: opportunity.confidence,
      expiresAt: opportunity.expiresAt,
    })),
    quality,
    focus: input.focus ?? null,
    platforms,
    postsPerWeek: input.postsPerWeek ?? DEFAULT_POSTS_PER_WEEK,
  } as unknown as Prisma.InputJsonValue;
}

function normalizeSlots(
  slots: AiStrategySlot[],
  candidates: MediaCandidate[],
): PlannedSlot[] {
  const usedInStrategy = new Map<string, number>();
  const now = new Date();

  return slots.map((slot) => {
    const fitted = fitCaptionToPlatform(slot.caption, slot.platform);
    let format = slot.format;
    let mediaIntent = slot.mediaIntent;
    let mediaAssetIds: string[] = [];

    if (mediaIntent === "image" && maxImagesForPlatform(slot.platform) > 0) {
      const desiredCount =
        format === "multi-image"
          ? Math.min(3, maxImagesForPlatform(slot.platform))
          : 1;

      mediaAssetIds = selectMediaForSlot(candidates, {
        platform: slot.platform,
        topic: slot.topic,
        pillar: slot.pillar,
        mediaTags: slot.mediaTags,
        desiredCount,
        usedInStrategy,
        now,
      });

      if (mediaAssetIds.length === 0) {
        mediaIntent = "none";
        format = "text";
      } else {
        for (const assetId of mediaAssetIds) {
          usedInStrategy.set(assetId, (usedInStrategy.get(assetId) ?? 0) + 1);
        }

        if (format === "text") {
          format = mediaAssetIds.length > 1 ? "multi-image" : "single-image";
        }

        if (format === "single-image" && mediaAssetIds.length > 1) {
          mediaAssetIds = mediaAssetIds.slice(0, 1);
        }

        if (format === "multi-image" && mediaAssetIds.length === 1) {
          format = "single-image";
        }
      }
    } else {
      mediaIntent = "none";
      format = "text";
    }

    return {
      ...slot,
      caption: fitted.text,
      format,
      mediaIntent,
      mediaAssetIds,
    };
  });
}

function slotCreates(slots: PlannedSlot[]): Prisma.StrategySlotCreateWithoutStrategyInput[] {
  return slots.map((slot) => ({
    dayOfWeek: slot.dayOfWeek,
    scheduledTime: slot.time,
    platform: slot.platform,
    pillar: slot.pillar,
    objective: slot.objective,
    topic: slot.topic,
    angle: slot.angle,
    format: slot.format,
    formatType: slot.formatType,
    purpose: slot.purpose,
    rationale: slot.rationale,
    evidenceRefs: slot.evidenceRefs,
    caption: slot.caption,
    hashtags: slot.hashtags,
    mediaIntent: slot.mediaIntent,
    status: "PLANNED",
    ...(slot.mediaAssetIds.length > 0
      ? {
          mediaAttachments: {
            create: slot.mediaAssetIds.map((contentAssetId, position) => ({
              contentAsset: { connect: { id: contentAssetId } },
              position,
            })),
          },
        }
      : {}),
  }));
}

export async function listStrategies(
  userId: string,
  filters: StrategyFilters,
): Promise<WeeklyStrategy[]> {
  const where: Prisma.WeeklyStrategyWhereInput = { userId };

  if (filters.status) where.status = filters.status;

  if (filters.weekOf) {
    where.weekOf = dateKeyToUtcMidnight(startOfMondayWeek(filters.weekOf));
  }

  const records = await prisma.weeklyStrategy.findMany({
    where,
    include: strategyInclude,
    orderBy: [{ weekOf: "desc" }, { createdAt: "desc" }],
    take: filters.limit ?? 20,
  });

  return toWeeklyStrategies(records);
}

export async function getStrategy(
  userId: string,
  strategyId: string,
): Promise<WeeklyStrategy> {
  return toWeeklyStrategy(await findOwnedStrategy(userId, strategyId));
}

export async function generateStrategy(
  userId: string,
  input: GenerateStrategyInput,
): Promise<WeeklyStrategy> {
  const context = await loadBusinessContext(userId);
  const availablePlatforms = connectedPlatforms(context);

  if (availablePlatforms.length === 0) {
    throw new HttpError(
      400,
      "Turn on “Publish posts” for at least one connected account before generating a strategy.",
      "NO_PUBLISHABLE_ACCOUNTS",
    );
  }

  const requestedPlatforms = input.platforms ?? availablePlatforms;
  const unavailable = requestedPlatforms.filter(
    (platform) => !availablePlatforms.includes(platform),
  );

  if (unavailable.length > 0) {
    throw new HttpError(
      400,
      `${unavailable.map(labelOf).join(", ")} ${unavailable.length === 1 ? "is" : "are"} not connected with publishing turned on.`,
      "PLATFORM_NOT_CONNECTED",
      { field: "platforms" },
    );
  }

  const platforms = requestedPlatforms.filter((platform) =>
    supportedStrategyPlatforms().includes(platform),
  );

  if (platforms.length === 0) {
    throw new HttpError(
      400,
      "Choose at least one platform Alyph can plan for.",
      "PLATFORM_NOT_SUPPORTED",
      { field: "platforms" },
    );
  }

  const weekOfKey = input.weekOf
    ? startOfMondayWeek(input.weekOf)
    : nextMondayDateKey(context.user.timezone);
  const weekOf = dateKeyToUtcMidnight(weekOfKey);

  const existing = await prisma.weeklyStrategy.findUnique({
    where: {
      brandId_weekOf: { brandId: context.brand.id, weekOf },
    },
    include: { slots: { select: { postId: true } } },
  });

  if (existing) {
    const hasPosts = existing.slots.some((slot) => slot.postId !== null);

    if (hasPosts) {
      throw new HttpError(
        409,
        "That week already has posts. Edit those posts or choose another week.",
        "STRATEGY_ALREADY_PLANNED",
      );
    }

    if (existing.status === "APPROVED" && !input.regenerate) {
      throw new HttpError(
        409,
        "That week is already approved. Regenerate it to replace the plan.",
        "STRATEGY_ALREADY_APPROVED",
      );
    }

    if (
      existing.status !== "PROPOSED" &&
      existing.status !== "APPROVED"
    ) {
      throw new HttpError(
        409,
        "That week can no longer be regenerated.",
        "STRATEGY_NOT_REGENERABLE",
      );
    }
  }

  const research = await runWeeklyResearch({
    userId,
    brand: context.brand,
    brandIntelligence: context.brandIntelligence
      ? {
          profile: context.brandIntelligence,
          antiPatterns: context.antiPatterns,
        }
      : null,
    performance: context.performance,
    content: context.content,
    platforms,
  });

  // The plan must be written against this run's fresh evidence, not whatever
  // happened to be loaded before research completed.
  context.researchFindings = research.findings;
  context.opportunities = research.opportunities;

  const platformSpecs = platforms
    .map((platform) => getPlatformSpec(platform))
    .filter((spec): spec is PlatformSpec => spec !== null);

  const postsPerWeek = Math.min(
    input.postsPerWeek ?? DEFAULT_POSTS_PER_WEEK,
    MAX_SLOTS,
  );
  const prompt = buildStrategyPrompt({
    context,
    weekOf: weekOfKey,
    focus: input.focus ?? null,
    postsPerWeek,
    platforms,
    platformSpecs,
  });

  let parsed: AiStrategyOutput | null = null;
  let aiResult: Awaited<ReturnType<typeof aiService.generate>> | null = null;
  let quality: StrategyQualityReport | null = null;
  let critique: string | null = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const result = await aiService.generate({
      task: "weekly-strategy",
      system: prompt.system,
      prompt: critique ? `${prompt.prompt}\n\n${critique}` : prompt.prompt,
      brandId: context.brand.id,
      userId,
      metadata: {
        weekOf: weekOfKey,
        platforms,
        postsPerWeek,
        attempt,
        findings: research.findings.length,
        opportunities: research.opportunities.length,
      },
    });

    let candidate: AiStrategyOutput;

    try {
      candidate = parseAiStrategyOutput(result.text, platforms, postsPerWeek);
    } catch (error) {
      log.warn("Rejected AI strategy output", {
        provider: result.provider,
        model: result.model,
        attempt,
        reason: error instanceof Error ? error.message : error,
        characters: result.text.length,
      });

      if (attempt < 2) {
        critique =
          "The previous response could not be parsed as the required weekly plan. Return one valid JSON object with exactly the requested shape.";
        continue;
      }

      if (parsed) break;

      throw new HttpError(
        502,
        "The AI returned a weekly plan we couldn't validate. Please try again.",
        "STRATEGY_INVALID_AI_OUTPUT",
      );
    }

    const evaluation = evaluateStrategyPlan(candidate, {
      context,
      postsPerWeek,
    });

    if (!quality || evaluation.score > quality.score) {
      parsed = candidate;
      aiResult = result;
      quality = evaluation;
    }

    if (evaluation.passed) break;

    critique = critiqueText(evaluation);

    log.warn("Strategy plan failed the editorial gate", {
      attempt,
      score: evaluation.score,
      blocking: evaluation.issues.filter((issue) => issue.severity === "blocking")
        .length,
    });
  }

  if (!parsed || !aiResult || !quality) {
    throw new HttpError(
      502,
      "The AI did not return a usable weekly plan. Please try again.",
      "STRATEGY_EMPTY",
    );
  }

  if (!quality.passed) {
    throw new HttpError(
      502,
      "The proposed plan repeated itself or broke the brand's editorial rules. Please regenerate with a different focus.",
      "STRATEGY_LOW_QUALITY",
    );
  }

  const freshSlots = parsed.slots.filter(
    (slot) => !repeatsRecentCopy(slot, context, new Date()),
  );

  if (freshSlots.length === 0) {
    throw new HttpError(
      502,
      "The proposed posts repeat recent published copy. Please regenerate with a different focus.",
      "STRATEGY_RECENT_DUPLICATES",
    );
  }

  const normalizedSlots = normalizeSlots(
    freshSlots,
    context.content.candidates,
  ).filter((slot) => slot.caption.trim().length > 0 || slot.mediaAssetIds.length > 0);

  if (normalizedSlots.length === 0) {
    throw new HttpError(
      502,
      "The AI did not return any usable posts for this week. Please try again.",
      "STRATEGY_EMPTY",
    );
  }

  const slotPlatforms = [
    ...new Set(normalizedSlots.map((slot) => slot.platform)),
  ];
  const pillars =
    parsed.pillars.length > 0
      ? parsed.pillars
      : context.brand.pillars.length > 0
        ? context.brand.pillars
        : [...new Set(normalizedSlots.map((slot) => slot.pillar))];
  const objectives =
    parsed.objectives.length > 0
      ? parsed.objectives
      : context.brand.objectives.length > 0
        ? context.brand.objectives
        : [...new Set(normalizedSlots.map((slot) => slot.objective))];
  const contextSnapshot = compactContext(context, input, platforms, quality);
  const creates = slotCreates(normalizedSlots);
  const reportData = {
    sections: research.report as unknown as Prisma.InputJsonValue,
    findingIds: research.findings.map((finding) => finding.id),
    opportunityIds: research.opportunities.map(
      (opportunity) => opportunity.id,
    ),
    evidenceCount: research.evidenceCount,
    aiProvider: research.provider,
    aiModel: research.model,
  };
  const reportCreate = {
    userId,
    brandId: context.brand.id,
    weekOf,
    ...reportData,
  };
  const reportUpdate = {
    weekOf,
    ...reportData,
    generatedAt: new Date(),
  };

  const record = await prisma.$transaction(
    async (tx) => {
      if (existing) {
        return tx.weeklyStrategy.update({
          where: { id: existing.id },
          data: {
            weekOf,
            timezone: context.user.timezone,
            status: "PROPOSED",
            summary: parsed.summary,
            objectives,
            pillars,
            platforms: slotPlatforms,
            recommendedFrequency: normalizedSlots.length,
            focus: input.focus ?? null,
            contextSnapshot,
            aiProvider: aiResult.provider,
            aiModel: aiResult.model,
            approvedAt: null,
            plannedAt: null,
            slots: {
              deleteMany: {},
              create: creates,
            },
            intelligenceReport: {
              upsert: {
                create: reportCreate,
                update: reportUpdate,
              },
            },
          },
          include: strategyInclude,
        });
      }

      return tx.weeklyStrategy.create({
        data: {
          userId,
          brandId: context.brand.id,
          weekOf,
          timezone: context.user.timezone,
          status: "PROPOSED",
          summary: parsed.summary,
          objectives,
          pillars,
          platforms: slotPlatforms,
          recommendedFrequency: normalizedSlots.length,
          focus: input.focus ?? null,
          contextSnapshot,
          aiProvider: aiResult.provider,
          aiModel: aiResult.model,
          slots: { create: creates },
          intelligenceReport: { create: reportCreate },
        },
        include: strategyInclude,
      });
    },
    { maxWait: 5_000, timeout: 15_000 },
  );

  // Keep the opportunity pool honest: evidence that was actually used in the
  // plan should not be proposed again as if it were still untouched.
  const evidenceRefs = new Set(
    normalizedSlots.flatMap((slot) => slot.evidenceRefs),
  );
  const usedOpportunityIds = research.opportunities
    .map((opportunity) => opportunity.id)
    .filter((id) => evidenceRefs.has(id));

  if (usedOpportunityIds.length > 0) {
    await prisma.contentOpportunity
      .updateMany({
        where: { brandId: context.brand.id, id: { in: usedOpportunityIds } },
        data: { status: "USED" },
      })
      .catch((error: unknown) => {
        log.warn("Could not mark used opportunities", {
          brandId: context.brand.id,
          error: error instanceof Error ? error.message : error,
        });
      });
  }

  return toWeeklyStrategy(record);
}

export async function approveStrategy(
  userId: string,
  strategyId: string,
): Promise<ApproveStrategyResponse> {
  const strategy = await findOwnedStrategy(userId, strategyId);

  if (strategy.status === "PROPOSED") {
    await prisma.weeklyStrategy.update({
      where: { id: strategyId },
      data: { status: "APPROVED", approvedAt: new Date() },
    });
  } else if (strategy.status !== "APPROVED" && strategy.status !== "PLANNED") {
    throw new HttpError(
      409,
      "This strategy can no longer be approved.",
      "STRATEGY_NOT_APPROVABLE",
    );
  }

  const planning = await planStrategy(userId, strategyId);

  return {
    strategy: await getStrategy(userId, strategyId),
    planning,
  };
}

/**
 * Turns approved slots into real posts. Publishing readiness and future times
 * are checked deterministically; a slot that cannot be scheduled still becomes
 * a draft so the user can fix the account or time without losing the plan.
 */
export async function planStrategy(
  userId: string,
  strategyId: string,
): Promise<StrategyPlanningResult> {
  const strategy = await findOwnedStrategy(userId, strategyId);

  if (strategy.status === "PROPOSED") {
    throw new HttpError(
      409,
      "Approve this strategy before creating posts.",
      "STRATEGY_NOT_APPROVED",
    );
  }

  if (strategy.status !== "APPROVED" && strategy.status !== "PLANNED") {
    throw new HttpError(
      409,
      "This strategy can no longer be planned.",
      "STRATEGY_NOT_PLANNABLE",
    );
  }

  const accounts = await listSocialAccounts(userId);
  // A generated post is delivered to every connected account the business has
  // explicitly allowed to publish. Turning "Publish posts" off for an account
  // is the business's control over which channels receive generated content.
  const targets = accounts.filter((account) => account.canPublish);
  const excludedCount = accounts.length - targets.length;
  const weekStartKey = utcMidnightToDateKey(strategy.weekOf);
  const result: StrategyPlanningResult = {
    created: 0,
    scheduled: 0,
    drafts: 0,
    skipped: 0,
    warnings: [],
  };
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  let monthPostCount = await prisma.post.count({ where: { userId, createdAt: { gte: monthStart } } });

  if (targets.length === 0) {
    for (const slot of strategy.slots) {
      if (slot.postId) continue;

      await prisma.strategySlot.update({
        where: { id: slot.id },
        data: {
          status: "SKIPPED",
          planningNote:
            "Turn on “Publish posts” for at least one connected account to create this post.",
        },
      });
      result.skipped += 1;
    }

    result.warnings.push(
      "No connected account has publishing turned on, so no posts were created.",
    );
    return result;
  }

  if (excludedCount > 0) {
    result.warnings.push(
      `Generated posts go to ${targets.length} account${targets.length === 1 ? "" : "s"} with “Publish posts” on. ${excludedCount} connected account${excludedCount === 1 ? " is" : "s are"} excluded until publishing is turned on.`,
    );
  }

  // Media is shared by every delivery on the post, so use the strictest image
  // limit across the target accounts instead of failing one platform later.
  const maxImages = Math.min(
    ...targets.map((account) => maxImagesForPlatform(account.platform)),
  );

  for (const slot of strategy.slots) {
    if (slot.postId) continue;

    try {
      await assertBillingLimit(userId, "posts", monthPostCount);
    } catch (error) {
      if (error instanceof HttpError && error.code === "BILLING_LIMIT_REACHED") {
        result.warnings.push("Your plan's monthly post limit was reached. Upgrade to create the remaining strategy posts.");
        break;
      }
      throw error;
    }

    const platform = slot.platform as Platform;
    const dateKey = addDaysToDateKey(weekStartKey, slot.dayOfWeek - 1);
    const notes: string[] = [];
    let scheduledFor: Date | null = null;

    try {
      scheduledFor = zonedLocalDateTimeToUtc(
        dateKey,
        slot.scheduledTime,
        strategy.timezone,
      );
    } catch {
      notes.push(
        "The planned time does not exist in your timezone, so a draft was created.",
      );
    }

    const isFuture =
      scheduledFor !== null && scheduledFor.getTime() > Date.now();
    const canSchedule = isFuture;

    if (scheduledFor && !isFuture) {
      notes.push("The planned time has passed, so a draft was created.");
    }

    const requestedAssetIds = slot.mediaAttachments.map((item) => item.contentAssetId);
    let mediaAssetIds = requestedAssetIds;

    if (requestedAssetIds.length > 0) {
      const available = await prisma.contentAsset.findMany({
        where: {
          id: { in: requestedAssetIds },
          userId,
          kind: "image",
          OR: [
            { campaignEndsAt: null },
            { campaignEndsAt: { gt: new Date() } },
          ],
        },
        select: { id: true },
      });
      const availableIds = new Set(available.map((asset) => asset.id));
      mediaAssetIds = requestedAssetIds
        .filter((id) => availableIds.has(id))
        .slice(0, maxImages);

      if (mediaAssetIds.length !== requestedAssetIds.length) {
        notes.push(
          "Some selected media is unavailable, expired, or exceeds the image limit shared by your connected accounts, so only eligible media was used.",
        );
      }
    }

    // Fit the caption for every target platform. The shared body is the primary
    // version and per-account overrides keep each platform inside its own limit.
    const fittedByAccount = targets.map((account) => ({
      account,
      fitted: fitCaptionToPlatform(slot.caption, account.platform),
    }));
    const primary =
      fittedByAccount.find(({ fitted }) => fitted.text.trim().length > 0) ??
      fittedByAccount[0]!;
    const hasCopy = fittedByAccount.some(
      ({ fitted }) => fitted.text.trim().length > 0,
    );

    if (!hasCopy && mediaAssetIds.length === 0) {
      await prisma.strategySlot.update({
        where: { id: slot.id },
        data: {
          status: "SKIPPED",
          planningNote: "This slot has no copy or available media.",
        },
      });
      result.skipped += 1;
      result.warnings.push(
        `${labelOf(platform)}: this slot had no copy or available media and was skipped.`,
      );
      continue;
    }

    const scheduledForValue = canSchedule ? scheduledFor : null;
    const idempotencyKey = `strategy-slot:${slot.id}`;

    try {
      await prisma.$transaction(
        async (tx) => {
          const post = await tx.post.create({
            data: {
              userId,
              brandId: strategy.brandId,
              body: primary.fitted.text,
              status: canSchedule ? "SCHEDULED" : "DRAFT",
              scheduledFor: scheduledForValue,
              scheduledTimezone: scheduledForValue
                ? strategy.timezone
                : null,
              mediaAttachments: {
                create: mediaAssetIds.map((contentAssetId, position) => ({
                  contentAsset: { connect: { id: contentAssetId } },
                  position,
                })),
              },
              publications: {
                create: fittedByAccount.map(({ account, fitted }) => ({
                  socialAccount: { connect: { id: account.id } },
                  platform: account.platform,
                  accountHandle: account.handle,
                  bodyOverride:
                    fitted.text === primary.fitted.text ? null : fitted.text,
                  idempotencyKey: `${idempotencyKey}:${account.id}`,
                  status: "PENDING",
                  maxAttempts: 5,
                })),
              },
            },
            select: { id: true },
          });

          await tx.strategySlot.update({
            where: { id: slot.id },
            data: {
              postId: post.id,
              status: "READY",
              planningNote: notes.length > 0 ? notes.join(" ") : null,
            },
          });
        },
        { maxWait: 5_000, timeout: 15_000 },
      );

      result.created += 1;
      monthPostCount += 1;

      if (canSchedule) result.scheduled += 1;
      else result.drafts += 1;

      if (notes.length > 0) {
        result.warnings.push(`${labelOf(platform)}: ${notes.join(" ")}`);
      }
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const existing = await prisma.postPublication.findFirst({
          where: {
            OR: [
              { idempotencyKey },
              { idempotencyKey: { startsWith: `${idempotencyKey}:` } },
            ],
          },
          select: { postId: true },
        });

        if (existing) {
          await prisma.strategySlot.update({
            where: { id: slot.id },
            data: {
              postId: existing.postId,
              status: "READY",
              planningNote: notes.length > 0 ? notes.join(" ") : null,
            },
          });
          result.created += 1;
          result.drafts += 1;
          continue;
        }
      }

      throw error;
    }
  }

  if (result.created > 0) {
    await prisma.weeklyStrategy.update({
      where: { id: strategyId },
      data: { status: "PLANNED", plannedAt: new Date() },
    });
  }

  return result;
}
