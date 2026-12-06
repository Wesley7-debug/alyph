import type { Prisma } from "@prisma/client";
import type {
  ContentAsset,
  Platform,
  StrategyFormat,
  StrategySlot,
  StrategySlotMedia,
  StrategySlotStatus,
  StrategyStatus,
  WeeklyStrategy,
} from "@alyph/shared";
import {
  PLATFORMS,
  STRATEGY_FORMATS,
  STRATEGY_SLOT_STATUSES,
  STRATEGY_STATUSES,
} from "@alyph/shared";
import { toContentAssets } from "../../content/content.serializer";

export const strategyInclude = {
  slots: {
    orderBy: [{ dayOfWeek: "asc" as const }, { scheduledTime: "asc" as const }],
    include: {
      mediaAttachments: {
        orderBy: { position: "asc" as const },
        include: { contentAsset: true },
      },
    },
  },
} satisfies Prisma.WeeklyStrategyInclude;

export type StrategyRecord = Prisma.WeeklyStrategyGetPayload<{
  include: typeof strategyInclude;
}>;

type SlotRecord = StrategyRecord["slots"][number];

function toPlatform(value: string): Platform {
  return PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : "bluesky";
}

function toStatus(value: string): StrategyStatus {
  return STRATEGY_STATUSES.includes(value as StrategyStatus)
    ? (value as StrategyStatus)
    : "PROPOSED";
}

function toSlotStatus(value: string): StrategySlotStatus {
  return STRATEGY_SLOT_STATUSES.includes(value as StrategySlotStatus)
    ? (value as StrategySlotStatus)
    : "PLANNED";
}

function toFormat(value: string): StrategyFormat {
  return STRATEGY_FORMATS.includes(value as StrategyFormat)
    ? (value as StrategyFormat)
    : "text";
}

function toSlot(
  slot: SlotRecord,
  assetsById: Map<string, ContentAsset>,
): StrategySlot {
  const media: StrategySlotMedia[] = slot.mediaAttachments.flatMap((item) => {
    const asset = assetsById.get(item.contentAssetId);

    return asset
      ? [{ assetId: item.contentAssetId, position: item.position, asset }]
      : [];
  });

  return {
    id: slot.id,
    dayOfWeek: slot.dayOfWeek,
    scheduledTime: slot.scheduledTime,
    platform: toPlatform(slot.platform),
    pillar: slot.pillar,
    objective: slot.objective,
    topic: slot.topic,
    angle: slot.angle,
    format: toFormat(slot.format),
    caption: slot.caption,
    hashtags: slot.hashtags,
    mediaIntent: slot.mediaIntent === "image" ? "image" : "none",
    status: toSlotStatus(slot.status),
    planningNote: slot.planningNote,
    postId: slot.postId,
    media,
  };
}

function toStrategy(
  record: StrategyRecord,
  assetsById: Map<string, ContentAsset>,
): WeeklyStrategy {
  return {
    id: record.id,
    brandId: record.brandId,
    weekOf: record.weekOf.toISOString().slice(0, 10),
    timezone: record.timezone,
    summary: record.summary,
    status: toStatus(record.status),
    objectives: record.objectives,
    pillars: record.pillars,
    platforms: record.platforms
      .filter((platform): platform is Platform =>
        PLATFORMS.includes(platform as Platform),
      )
      .map(toPlatform),
    recommendedFrequency: record.recommendedFrequency,
    focus: record.focus,
    aiProvider: record.aiProvider,
    aiModel: record.aiModel,
    approvedAt: record.approvedAt?.toISOString() ?? null,
    plannedAt: record.plannedAt?.toISOString() ?? null,
    slots: record.slots.map((slot) => toSlot(slot, assetsById)),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

async function assetsFor(records: StrategyRecord[]): Promise<{
  assetsById: Map<string, ContentAsset>;
}> {
  const unique = new Map<string, StrategyRecord["slots"][number]["mediaAttachments"][number]["contentAsset"]>();

  for (const record of records) {
    for (const slot of record.slots) {
      for (const item of slot.mediaAttachments) {
        unique.set(item.contentAssetId, item.contentAsset);
      }
    }
  }

  const assets = await toContentAssets([...unique.values()]);

  return {
    assetsById: new Map(assets.map((asset) => [asset.id, asset])),
  };
}

export async function toWeeklyStrategy(
  record: StrategyRecord,
): Promise<WeeklyStrategy> {
  const { assetsById } = await assetsFor([record]);
  return toStrategy(record, assetsById);
}

export async function toWeeklyStrategies(
  records: StrategyRecord[],
): Promise<WeeklyStrategy[]> {
  const { assetsById } = await assetsFor(records);
  return records.map((record) => toStrategy(record, assetsById));
}
