import type {
  Brand,
  BrandInput,
  BrandUpdateInput,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";
import { aiService } from "../../integrations/ai/ai.service";
import { isUniqueConstraintError } from "../../infrastructure/database/prisma-errors";
import { prisma } from "../../infrastructure/database/prisma";
import { toBrand } from "./brands.serializer";
import { parseBrandInput } from "./brands.validators";
import { logger } from "../../infrastructure/logging/logger";

const log = logger.child({ module: "brands.service" });
const AUTOPILOT_SAFE_INTENTS = [
  "question",
  "recommendation",
  "praise",
  "general_discussion",
];

function extractObject(text: string): Record<string, unknown> {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start < 0 || end <= start) {
    throw new HttpError(502, "The AI returned an incomplete brand profile. Please try again.", "BRAND_AI_INVALID_OUTPUT");
  }

  try {
    const value: unknown = JSON.parse(cleaned.slice(start, end + 1));
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Expected object");
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(502, "The AI returned an invalid brand profile. Please try again.", "BRAND_AI_INVALID_OUTPUT");
  }
}

export async function generateBrandProfile(brief: string): Promise<BrandInput> {
  const result = await aiService.generate({
    task: "brand-memory",
    system: [
      "You are Alyph's business onboarding strategist.",
      "Turn the user's own description into a useful, editable brand profile.",
      "Do not invent addresses, awards, customer results, prices, product claims, or other facts.",
      "If a detail is unknown, leave that field empty instead of guessing.",
      "Return only one JSON object. Do not use markdown fences.",
    ].join(" "),
    prompt: [
      "Create a concise business profile from this brief.",
      "Return fields: name, description, industry, audience, voice, personality, offerings, objectives, summary, pillars, values.",
      "Constraints:",
      "- name: required, max 80 characters",
      "- description: optional, max 2000 characters",
      "- industry: optional, max 80 characters or null",
      "- audience: optional, max 500 characters or null",
      "- voice: optional, max 500 characters or null",
      "- personality: optional, max 1000 characters or null. Describe a natural human character, interests and non-sales topics that fit the business; do not invent the owner's personal biography.",
      "- offerings: array of strings (use [] if unknown), each max 80 chars, max 12 items",
      "- objectives: array of strings (use [] if unknown), each max 80 chars, max 12 items",
      "- summary: optional, max 2000 characters",
      "- pillars: array of strings (use [] if unknown), each max 80 chars, max 12 items",
      "- values: array of strings (use [] if unknown), each max 80 chars, max 12 items",
      "Do not include autonomyMode; the user chooses that setting separately.",
      "Use null for unknown optional fields, not empty strings.",
      "BUSINESS BRIEF:",
      brief,
    ].join("\n\n"),
    metadata: { feature: "brand-profile-generation" },
  });

  try {
    const extracted = extractObject(result.text);
    return parseBrandInput({
      ...extracted,
      personality: extracted.personality ?? null,
      autonomyMode: "approve",
    });
  } catch (error) {
    if (error instanceof HttpError && error.code === "BRAND_AI_INVALID_OUTPUT") throw error;
    log.warn("AI brand profile validation failed", {
      error: error instanceof Error ? error.message : error,
      // Avoid logging the user's business brief/profile content.
    });
    throw new HttpError(
      502,
      "The AI returned a brand profile that could not be validated. Please try again.",
      "BRAND_AI_INVALID_OUTPUT",
    );
  }
}

function brandNotFound(): never {
  throw new HttpError(
    404,
    "That brand no longer exists.",
    "BRAND_NOT_FOUND",
  );
}

async function findOwnedBrand(userId: string, brandId: string) {
  const brand = await prisma.brand.findFirst({
    where: { id: brandId, userId },
  });

  return brand ?? brandNotFound();
}

export async function listBrands(userId: string): Promise<Brand[]> {
  const brands = await prisma.brand.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return brands.map(toBrand);
}

export async function createBrand(
  userId: string,
  input: BrandInput,
): Promise<Brand> {
  const existingBrand = await prisma.brand.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (existingBrand) {
    throw new HttpError(
      409,
      "You already have a brand. Edit it instead.",
      "BRAND_ALREADY_EXISTS",
    );
  }

  try {
    const brand = await prisma.brand.create({
      data: {
        userId,
        name: input.name,
        description: input.description ?? "",
        industry: input.industry ?? null,
        audience: input.audience ?? null,
        voice: input.voice ?? null,
        personality: input.personality ?? null,
        autonomyMode: input.autonomyMode ?? "approve",
        offerings: input.offerings ?? [],
        objectives: input.objectives ?? [],
        summary: input.summary ?? "",
        pillars: input.pillars ?? [],
        values: input.values ?? [],
        listeningKeywords: input.listeningKeywords ?? [],
        // Keep the legacy field aligned while old deployments are being migrated.
        engagementAutonomy: input.autonomyMode ?? "approve",
      },
    });

    return toBrand(brand);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        "You already have a brand. Edit it instead.",
        "BRAND_ALREADY_EXISTS",
      );
    }

    throw error;
  }
}

export async function getBrand(
  userId: string,
  brandId: string,
): Promise<Brand> {
  return toBrand(await findOwnedBrand(userId, brandId));
}

export async function updateBrand(
  userId: string,
  brandId: string,
  input: BrandUpdateInput,
): Promise<Brand> {
  const existing = await findOwnedBrand(userId, brandId);
  const disablingAutopilot =
    existing.autonomyMode === "autopilot" &&
    input.autonomyMode !== undefined &&
    input.autonomyMode !== "autopilot";
  const autonomyMode = input.autonomyMode ?? existing.autonomyMode;

  const brand = await prisma.$transaction(async (tx) => {
    const updated = await tx.brand.update({
      where: { id: brandId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.industry !== undefined ? { industry: input.industry } : {}),
        ...(input.audience !== undefined ? { audience: input.audience } : {}),
        ...(input.voice !== undefined ? { voice: input.voice } : {}),
        ...(input.personality !== undefined
          ? { personality: input.personality }
          : {}),
        ...(input.autonomyMode !== undefined
          ? {
              autonomyMode: input.autonomyMode,
              engagementAutonomy: input.autonomyMode,
            }
          : {}),
        ...(input.offerings !== undefined
          ? { offerings: input.offerings }
          : {}),
        ...(input.objectives !== undefined
          ? { objectives: input.objectives }
          : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.pillars !== undefined ? { pillars: input.pillars } : {}),
        ...(input.values !== undefined ? { values: input.values } : {}),
        ...(input.listeningKeywords !== undefined
          ? { listeningKeywords: input.listeningKeywords }
          : {}),
      },
    });

    if (input.autonomyMode !== undefined) {
      const priorPolicy = await tx.engagementPolicy.findUnique({
        where: { brandId },
        select: { listeningEnabled: true, autoPublishPlatforms: true, autoPublishIntents: true },
      });
      const wasDefaultPraiseOnly =
        priorPolicy?.autoPublishIntents.length === 1 &&
        priorPolicy.autoPublishIntents[0] === "praise";
      const autoPublishPlatforms =
        priorPolicy?.autoPublishPlatforms.length
          ? priorPolicy.autoPublishPlatforms
          : autonomyMode === "autopilot"
            ? ["x", "bluesky"]
            : [];
      const autoPublishIntents =
        autonomyMode === "autopilot" &&
        (!priorPolicy || wasDefaultPraiseOnly)
          ? AUTOPILOT_SAFE_INTENTS
          : priorPolicy?.autoPublishIntents ?? ["praise"];

      await tx.engagementPolicy.upsert({
        where: { userId },
        create: {
          userId,
          brandId,
          listeningEnabled: autonomyMode === "autopilot",
          autopilotReplies: autonomyMode === "autopilot",
          autoPublishEnabled: autonomyMode === "autopilot",
          autoPublishPlatforms,
          autoPublishIntents,
        },
        update: {
          ...(autonomyMode === "autopilot" ? { listeningEnabled: true } : {}),
          autopilotReplies: autonomyMode === "autopilot",
          autoPublishEnabled: autonomyMode === "autopilot",
          autoPublishPlatforms,
          autoPublishIntents,
        },
      });

      // Brand Autopilot is the owner's single operating permission. Keep the
      // durable observe/research/analyze loop in sync with it so enabling the
      // product mode does not leave the AI operator silently paused.
      await tx.agentPolicy.upsert({
        where: { userId },
        create: {
          userId,
          brandId,
          enabled: autonomyMode === "autopilot",
          mode: autonomyMode === "autopilot" ? "autopilot" : "shadow",
          allowedActions: autonomyMode === "autopilot" ? ["reply", "post"] : [],
        },
        update: {
          brandId,
          enabled: autonomyMode === "autopilot",
          mode: autonomyMode === "autopilot" ? "autopilot" : "shadow",
          // Pausing revokes permission immediately. Re-enabling only restores
          // the explicitly supported post/reply action set.
          allowedActions: autonomyMode === "autopilot" ? ["reply", "post"] : [],
        },
      });
    }

    if (disablingAutopilot) {
      const slots = await tx.strategySlot.findMany({
        where: { strategy: { brandId, userId }, postId: { not: null } },
        select: { postId: true },
      });
      const postIds = slots
        .map((slot) => slot.postId)
        .filter((postId): postId is string => postId !== null);
      const scheduled = await tx.post.findMany({
        where: {
          id: { in: postIds },
          userId,
          status: "SCHEDULED",
          scheduledFor: { gt: new Date() },
        },
        select: { id: true },
      });
      const scheduledIds = scheduled.map((post) => post.id);

      if (scheduledIds.length > 0) {
        await tx.post.updateMany({
          where: { id: { in: scheduledIds }, status: "SCHEDULED" },
          data: { status: "CANCELLED" },
        });
        await tx.postPublication.updateMany({
          where: { postId: { in: scheduledIds }, status: "PENDING" },
          data: {
            status: "CANCELLED",
            nextAttemptAt: null,
            lockedAt: null,
            lockedBy: null,
          },
        });
      }
    }

    return updated;
  }, { maxWait: 5_000, timeout: 15_000 });

  return toBrand(brand);
}

export async function deleteBrand(
  userId: string,
  brandId: string,
): Promise<void> {
  const { count } = await prisma.brand.deleteMany({
    where: { id: brandId, userId },
  });

  if (count === 0) brandNotFound();
}
