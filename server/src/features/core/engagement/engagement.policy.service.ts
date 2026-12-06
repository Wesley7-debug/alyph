import type { Prisma } from "@prisma/client";
import type {
  AutonomyMode,
  EngagementAutonomyInput,
  EngagementPolicy,
  ListeningIntent,
  Platform,
} from "@alyph/shared";
import {
  LISTENING_INTENTS,
  PLATFORMS,
} from "@alyph/shared";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { prisma } from "../../../infrastructure/database/prisma";

function toAutonomyMode(value: string): AutonomyMode {
  return value === "autopilot" ? "autopilot" : "approve";
}

function toPlatforms(values: string[]): Platform[] {
  return values.filter((value): value is Platform =>
    PLATFORMS.includes(value as Platform),
  );
}

function toIntents(values: string[]): ListeningIntent[] {
  return values.filter((value): value is ListeningIntent =>
    LISTENING_INTENTS.includes(value as ListeningIntent),
  );
}

export function toEngagementPolicy(
  row: Prisma.EngagementPolicyGetPayload<object>,
): EngagementPolicy {
  return {
    listeningEnabled: row.listeningEnabled,
    autopilotReplies: row.autopilotReplies,
    autoPublishEnabled: row.autoPublishEnabled,
    autoPublishPlatforms: toPlatforms(row.autoPublishPlatforms),
    autoPublishIntents: toIntents(row.autoPublishIntents),
    minRelevance: row.minRelevance,
    minOpportunityScore: row.minOpportunityScore,
    dailyAutoReplyLimit: row.dailyAutoReplyLimit,
    requireApprovalForComplaints: row.requireApprovalForComplaints,
    requireApprovalForSensitive: row.requireApprovalForSensitive,
    requireApprovalForSales: row.requireApprovalForSales,
    lastListeningSyncAt: row.lastListeningSyncAt?.toISOString() ?? null,
  };
}

export async function getOrCreatePolicy(
  userId: string,
  brandId: string,
): Promise<Prisma.EngagementPolicyGetPayload<object>> {
  const brand = await prisma.brand.findUnique({
    where: { id: brandId },
    select: { autonomyMode: true },
  });
  const autopilot = brand?.autonomyMode === "autopilot";
  const existing = await prisma.engagementPolicy.findUnique({
    where: { brandId },
  });

  if (existing) {
    if (
      existing.autopilotReplies !== autopilot ||
      existing.autoPublishEnabled !== autopilot
    ) {
      return prisma.engagementPolicy.update({
        where: { id: existing.id },
        data: {
          autopilotReplies: autopilot,
          autoPublishEnabled: autopilot,
        },
      });
    }
    return existing;
  }

  return prisma.engagementPolicy.create({
    data: {
      userId,
      brandId,
      // Autopilot starts listening; approval mode keeps it off until requested.
      listeningEnabled: autopilot,
      autopilotReplies: autopilot,
      autoPublishEnabled: autopilot,
      autoPublishPlatforms: autopilot ? ["x", "bluesky"] : [],
      autoPublishIntents: [...LISTENING_INTENTS],
    },
  });
}

export async function getPolicyForBrand(
  userId: string,
  brandId: string,
): Promise<EngagementPolicy> {
  return toEngagementPolicy(await getOrCreatePolicy(userId, brandId));
}

export async function updateEngagementPolicy(
  userId: string,
  input: EngagementAutonomyInput,
): Promise<{ autonomyMode: AutonomyMode; policy: EngagementPolicy }> {
  const brand = await prisma.brand.findFirst({ where: { userId } });

  if (!brand) {
    throw new HttpError(
      400,
      "Create your brand before using engagement.",
      "BRAND_REQUIRED",
    );
  }

  const existing = await getOrCreatePolicy(userId, brand.id);
  const requested = input.policy ?? {};
  const autonomyMode = input.autonomyMode ?? toAutonomyMode(brand.autonomyMode);
  const listeningEnabled =
    requested.listeningEnabled ??
    (input.autonomyMode === "autopilot" ? true : existing.listeningEnabled);
  const enabling = listeningEnabled && !existing.listeningEnabled;

  const platforms =
    requested.autoPublishPlatforms !== undefined
      ? requested.autoPublishPlatforms.filter((value): value is Platform =>
          PLATFORMS.includes(value),
        )
      : enabling
        ? (["x", "bluesky"] as Platform[])
        : toPlatforms(existing.autoPublishPlatforms);

  const intents =
    requested.autoPublishIntents !== undefined
      ? requested.autoPublishIntents.filter((value): value is ListeningIntent =>
          LISTENING_INTENTS.includes(value),
        )
      : toIntents(existing.autoPublishIntents);

  const minRelevance =
    requested.minRelevance !== undefined
      ? clamp(requested.minRelevance, 0, 1)
      : existing.minRelevance;
  const minOpportunityScore =
    requested.minOpportunityScore !== undefined
      ? clamp(requested.minOpportunityScore, 0, 1)
      : existing.minOpportunityScore;
  const dailyAutoReplyLimit =
    requested.dailyAutoReplyLimit !== undefined
      ? clampInt(requested.dailyAutoReplyLimit, 1, 50)
      : existing.dailyAutoReplyLimit;

  const autopilotReplies = autonomyMode === "autopilot";
  const autoPublishEnabled = autonomyMode === "autopilot";

  const policy = await prisma.engagementPolicy.update({
    where: { id: existing.id },
    data: {
      listeningEnabled,
      autopilotReplies,
      autoPublishEnabled,
      autoPublishPlatforms: platforms,
      autoPublishIntents: intents,
      minRelevance,
      minOpportunityScore,
      dailyAutoReplyLimit,
      ...(requested.requireApprovalForComplaints !== undefined
        ? { requireApprovalForComplaints: requested.requireApprovalForComplaints }
        : {}),
      ...(requested.requireApprovalForSensitive !== undefined
        ? { requireApprovalForSensitive: requested.requireApprovalForSensitive }
        : {}),
      ...(requested.requireApprovalForSales !== undefined
        ? { requireApprovalForSales: requested.requireApprovalForSales }
        : {}),
    },
  });

  const updatedBrand = await prisma.brand.update({
    where: { id: brand.id },
    data: { autonomyMode, engagementAutonomy: autonomyMode },
    select: { autonomyMode: true },
  });

  return {
    autonomyMode: toAutonomyMode(updatedBrand.autonomyMode),
    policy: toEngagementPolicy(policy),
  };
}

export async function getEngagementAutonomy(userId: string) {
  const brand = await prisma.brand.findFirst({ where: { userId } });

  if (!brand) {
    throw new HttpError(
      400,
      "Create your brand before using engagement.",
      "BRAND_REQUIRED",
    );
  }

  const policy = await getOrCreatePolicy(userId, brand.id);

  return {
    autonomyMode: toAutonomyMode(brand.autonomyMode),
    policy: toEngagementPolicy(policy),
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}
