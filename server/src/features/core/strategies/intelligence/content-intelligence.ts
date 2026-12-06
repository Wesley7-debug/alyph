import type { ContentAsset as PrismaContentAsset } from "@prisma/client";
import type { Platform } from "@alyph/shared";
import { prisma } from "../../../../infrastructure/database/prisma";
import { getPlatformSpec } from "./platform-intelligence";
import type {
  ContentIntelligenceSummary,
  MediaCandidate,
} from "./intelligence.types";

function platformOf(value: string): Platform | null {
  return value === "x" || value === "bluesky" || value === "linkedin"
    ? value
    : null;
}

function toCandidate(
  asset: PrismaContentAsset,
  usageByPlatform: MediaCandidate["usageByPlatform"],
  now: Date,
): MediaCandidate {
  const usageEntries = Object.entries(usageByPlatform).flatMap(
    ([platform, usage]) =>
      usage
        ? [{ platform: platformOf(platform), ...usage }]
        : [],
  );
  const latest = usageEntries.sort(
    (left, right) => right.lastUsedAt.getTime() - left.lastUsedAt.getTime(),
  )[0];
  const usageCount = usageEntries.reduce((total, usage) => total + usage.count, 0);

  return {
    id: asset.id,
    kind: asset.kind === "video" ? "video" : "image",
    originalName: asset.originalName,
    altText: asset.altText,
    description: asset.description,
    category: asset.category,
    campaign: asset.campaign,
    campaignEndsAt: asset.campaignEndsAt,
    tags: asset.tags,
    createdAt: asset.createdAt,
    usageCount,
    usageByPlatform,
    lastUsedAt: latest?.lastUsedAt ?? null,
    lastPlatform: latest?.platform ?? null,
    recentPlatforms: usageEntries
      .filter((usage) => usage.platform !== null)
      .map((usage) => usage.platform!),
    expired:
      asset.campaignEndsAt !== null && asset.campaignEndsAt.getTime() <= now.getTime(),
  };
}

export async function loadMediaCandidates(
  userId: string,
  now = new Date(),
): Promise<MediaCandidate[]> {
  const assets = await prisma.contentAsset.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });

  if (assets.length === 0) return [];

  const usageGroups = await prisma.mediaUsage.groupBy({
    by: ["contentAssetId", "platform"],
    where: { contentAssetId: { in: assets.map((asset) => asset.id) } },
    _count: { _all: true },
    _max: { publishedAt: true },
  });
  const usagesByAsset = new Map<
    string,
    MediaCandidate["usageByPlatform"]
  >();

  for (const group of usageGroups) {
    const platform = platformOf(group.platform);
    const lastUsedAt = group._max.publishedAt;

    if (!platform || !lastUsedAt) continue;

    const byPlatform = usagesByAsset.get(group.contentAssetId) ?? {};
    byPlatform[platform] = {
      count: group._count._all,
      lastUsedAt,
    };
    usagesByAsset.set(group.contentAssetId, byPlatform);
  }

  return assets.map((asset) =>
    toCandidate(asset, usagesByAsset.get(asset.id) ?? {}, now),
  );
}

export function summarizeContentIntelligence(
  candidates: MediaCandidate[],
): ContentIntelligenceSummary {
  const activeCampaigns = new Set<string>();
  const categories = new Set<string>();
  let images = 0;
  let videos = 0;
  let unused = 0;

  for (const candidate of candidates) {
    if (candidate.kind === "image") images += 1;
    else videos += 1;

    if (candidate.usageCount === 0) unused += 1;
    if (candidate.category) categories.add(candidate.category);
    if (candidate.campaign && !candidate.expired) {
      activeCampaigns.add(candidate.campaign);
    }
  }

  return {
    totalAssets: candidates.length,
    imageAssets: images,
    videoAssets: videos,
    unusedAssets: unused,
    activeCampaigns: [...activeCampaigns].sort(),
    categories: [...categories].sort(),
    candidates,
  };
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "this",
  "that",
  "your",
  "you",
  "our",
  "are",
  "was",
  "were",
  "into",
  "about",
  "how",
  "why",
  "what",
  "when",
  "where",
  "who",
  "will",
  "can",
  "post",
  "image",
]);

function tokensOf(...values: Array<string | null | undefined>): string[] {
  return [
    ...new Set(
      values
        .filter((value): value is string => Boolean(value))
        .flatMap((value) => value.toLowerCase().split(/[^a-z0-9]+/))
        .filter((token) => token.length > 2 && !STOP_WORDS.has(token)),
    ),
  ];
}

function candidateText(candidate: MediaCandidate): string {
  return [
    candidate.originalName,
    candidate.altText,
    candidate.description,
    candidate.category,
    candidate.campaign,
    candidate.tags.join(" "),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function daysSince(date: Date, now: Date): number {
  return Math.max(0, (now.getTime() - date.getTime()) / 86_400_000);
}

export interface MediaSelectionInput {
  platform: Platform;
  topic: string;
  pillar: string;
  mediaTags: string[];
  desiredCount: number;
  usedInStrategy?: Map<string, number>;
  excludedAssetIds?: Set<string>;
  now?: Date;
}

/**
 * Deterministic media rotation. The AI may suggest tags, but this function owns
 * asset choice so unused and underused relevant assets win over random reuse.
 */
export function selectMediaForSlot(
  candidates: MediaCandidate[],
  input: MediaSelectionInput,
): string[] {
  if (input.desiredCount <= 0) return [];

  const spec = getPlatformSpec(input.platform);
  const maxImages = Math.min(4, spec?.maxImages ?? 0);
  const count = Math.min(input.desiredCount, maxImages);
  const now = input.now ?? new Date();
  const queryTokens = tokensOf(
    input.topic,
    input.pillar,
    ...input.mediaTags,
  );

  const scored = candidates
    .filter((candidate) => candidate.kind === "image" && !candidate.expired)
    .map((candidate) => {
      const text = candidateText(candidate);
      const textTokens = new Set(text.split(/[^a-z0-9]+/));
      const tags = new Set(candidate.tags.map((tag) => tag.toLowerCase()));
      const matches = queryTokens.filter((token) => textTokens.has(token)).length;
      if (queryTokens.length === 0 || matches === 0) return null;

      let score = 100;

      for (const token of queryTokens) {
        if (textTokens.has(token)) score += 15;
        if (tags.has(token)) score += 20;
      }

      if (candidate.usageCount === 0) score += 35;
      else score -= Math.min(candidate.usageCount * 6, 30);

      if (!candidate.lastUsedAt) {
        score += 20;
      } else {
        const days = daysSince(candidate.lastUsedAt, now);

        if (days < 7) score -= 25;
        else if (days < 14) score -= 12;
        else if (days < 30) score -= 4;
      }

      const platformUsage = candidate.usageByPlatform[input.platform];

      if (platformUsage) {
        score -= Math.min(platformUsage.count * 10, 35);
        const platformDays = daysSince(platformUsage.lastUsedAt, now);
        if (platformDays < 7) score -= 30;
        else if (platformDays < 14) score -= 15;
      }

      const campaignTokens = tokensOf(candidate.campaign);
      if (campaignTokens.some((token) => queryTokens.includes(token))) score += 10;

      const usedHere = input.usedInStrategy?.get(candidate.id) ?? 0;
      score -= usedHere * 120;

      if (input.excludedAssetIds?.has(candidate.id)) score -= 1000;

      return { candidate, score };
    })
    .filter(
      (item): item is { candidate: MediaCandidate; score: number } =>
        item !== null,
    )
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.candidate.usageCount - right.candidate.usageCount ||
        left.candidate.createdAt.getTime() - right.candidate.createdAt.getTime(),
    );

  return scored.slice(0, count).map(({ candidate }) => candidate.id);
}
