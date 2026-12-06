import type { Platform } from "@alyph/shared";
import { prisma } from "../../../../infrastructure/database/prisma";
import type { PerformanceContext } from "./intelligence.types";

function platformOf(value: string): Platform | null {
  return value === "x" || value === "bluesky" || value === "linkedin"
    ? value
    : null;
}

function preview(body: string): string {
  const text = body.replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

export async function loadPerformanceContext(
  userId: string,
  brandId: string,
): Promise<PerformanceContext> {
  const [groups, recent] = await Promise.all([
    prisma.postPublication.groupBy({
      by: ["platform", "status"],
      where: { post: { userId, brandId } },
      _count: { _all: true },
    }),
    prisma.postPublication.findMany({
      where: {
        post: { userId, brandId },
        status: "PUBLISHED",
        publishedAt: { not: null },
      },
      orderBy: { publishedAt: "desc" },
      take: 10,
      select: {
        platform: true,
        publishedAt: true,
        externalUrl: true,
        bodyOverride: true,
        post: { select: { body: true } },
      },
    }),
  ]);

  const outcomes = {
    published: 0,
    failed: 0,
    needsReview: 0,
    pending: 0,
    cancelled: 0,
  };
  const byPlatform = new Map<
    string,
    { platform: Platform; published: number; failed: number }
  >();

  for (const group of groups) {
    const count = group._count._all;
    const platform = platformOf(group.platform);
    const entry = platform
      ? byPlatform.get(group.platform) ?? { platform, published: 0, failed: 0 }
      : null;

    if (group.status === "PUBLISHED") {
      outcomes.published += count;
      if (entry) entry.published += count;
    } else if (group.status === "FAILED") {
      outcomes.failed += count;
      if (entry) entry.failed += count;
    } else if (group.status === "NEEDS_REVIEW") {
      outcomes.needsReview += count;
    } else if (group.status === "CANCELLED") {
      outcomes.cancelled += count;
    } else {
      outcomes.pending += count;
    }

    if (entry) byPlatform.set(group.platform, entry);
  }

  return {
    metricsAvailable: false,
    publicationOutcomes: outcomes,
    byPlatform: [...byPlatform.values()],
    recentPublished: recent
      .filter((publication) => publication.publishedAt !== null)
      .flatMap((publication) => {
        const platform = platformOf(publication.platform);
        if (!platform || !publication.publishedAt) return [];
        return [{
        platform,
        publishedAt: publication.publishedAt!.toISOString(),
        bodyPreview: preview(publication.bodyOverride ?? publication.post.body),
        externalUrl: publication.externalUrl,
        }];
      }),
  };
}
