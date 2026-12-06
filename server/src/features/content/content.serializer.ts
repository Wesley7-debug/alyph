import type { ContentAsset as PrismaContentAsset } from "@prisma/client";
import type { ContentAsset, ContentAssetKind, Platform } from "@alyph/shared";
import { signContentUrls } from "./content-storage";

type ContentAssetWithUsage = PrismaContentAsset & {
  _count?: { mediaUsages: number };
  mediaUsages?: Array<{ platform: string; publishedAt: Date }>;
};

function toKind(value: string): ContentAssetKind {
  return value === "video" ? "video" : "image";
}

function toPlatform(value: string | undefined): Platform | null {
  return value === "x" || value === "bluesky" || value === "linkedin"
    ? value
    : null;
}

function toContentAsset(
  asset: ContentAssetWithUsage,
  url: string,
): ContentAsset {
  const kind = toKind(asset.kind);
  const latestUsage = asset.mediaUsages?.[0];

  return {
    id: asset.id,
    kind,
    url,
    thumbnailUrl: kind === "image" ? url : null,
    altText: asset.altText,
    tags: asset.tags,
    originalName: asset.originalName,
    contentType: asset.contentType,
    sizeBytes: asset.sizeBytes,
    description: asset.description,
    category: asset.category,
    campaign: asset.campaign,
    campaignEndsAt: asset.campaignEndsAt?.toISOString() ?? null,
    usageCount: asset._count?.mediaUsages ?? 0,
    lastUsedAt: latestUsage?.publishedAt.toISOString() ?? null,
    lastPlatform: toPlatform(latestUsage?.platform),
    createdAt: asset.createdAt.toISOString(),
    updatedAt: asset.updatedAt.toISOString(),
  };
}

export async function toContentAssets(
  assets: ContentAssetWithUsage[],
): Promise<ContentAsset[]> {
  if (assets.length === 0) return [];

  const urls = await signContentUrls(assets.map((asset) => asset.bucketKey));

  return assets.map((asset) =>
    toContentAsset(asset, urls.get(asset.bucketKey) ?? ""),
  );
}
