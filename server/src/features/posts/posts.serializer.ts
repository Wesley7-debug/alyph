import type { Prisma } from "@prisma/client";
import type {
  CalendarPost,
  Platform,
  Post,
  PostPublication,
  PostPublicationStatus,
  PostPublicationSummary,
  PostStatus,
  PostSummary,
} from "@alyph/shared";
import {
  PLATFORMS,
  POST_PUBLICATION_STATUSES,
  POST_STATUSES,
} from "@alyph/shared";
import { toContentAssets } from "../content/content.serializer";

type PostWithRelations = Prisma.PostGetPayload<{
  include: {
    brand: true;
    mediaAttachments: { include: { contentAsset: true } };
    publications: true;
  };
}>;

type PostListRecord = Prisma.PostGetPayload<{
  include: {
    brand: true;
    publications: true;
    _count: { select: { mediaAttachments: true } };
  };
}>;

type PostCalendarRecord = Prisma.PostGetPayload<{
  include: {
    brand: true;
    publications: true;
  };
}>;

type PublicationSummaryRecord = {
  id: string;
  platform: string;
  accountHandle: string;
  status: string;
  externalUrl: string | null;
};

function toPlatform(value: string): Platform {
  return PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : "bluesky";
}

function toPostStatus(value: string): PostStatus {
  return POST_STATUSES.includes(value as PostStatus)
    ? (value as PostStatus)
    : "DRAFT";
}

function toPublicationStatus(value: string): PostPublicationStatus {
  return POST_PUBLICATION_STATUSES.includes(
    value as PostPublicationStatus,
  )
    ? (value as PostPublicationStatus)
    : "PENDING";
}

function publishedAtOf(
  publications: Array<{ publishedAt: Date | null }>,
): string | null {
  const published = publications
    .map((publication) => publication.publishedAt)
    .filter((value): value is Date => value !== null)
    .sort((left, right) => left.getTime() - right.getTime());

  return published[0]?.toISOString() ?? null;
}

function sortPublications<
  T extends { platform: string; accountHandle: string },
>(publications: T[]): T[] {
  return [...publications].sort((left, right) => {
    const platformOrder =
      PLATFORMS.indexOf(toPlatform(left.platform)) -
      PLATFORMS.indexOf(toPlatform(right.platform));

    if (platformOrder !== 0) return platformOrder;

    return left.accountHandle.localeCompare(right.accountHandle);
  });
}

function toPostPublication(
  publication: PostWithRelations["publications"][number],
): PostPublication {
  return {
    id: publication.id,
    postId: publication.postId,
    socialAccountId: publication.socialAccountId,
    platform: toPlatform(publication.platform),
    accountHandle: publication.accountHandle,
    body: publication.bodyOverride,
    status: toPublicationStatus(publication.status),
    attempts: publication.attempts,
    maxAttempts: publication.maxAttempts,
    nextAttemptAt: publication.nextAttemptAt?.toISOString() ?? null,
    lastError:
      publication.lastErrorMessage !== null
        ? {
            code: publication.lastErrorCode,
            message: publication.lastErrorMessage,
            occurredAt:
              publication.lastErrorAt?.toISOString() ??
              publication.updatedAt.toISOString(),
          }
        : null,
    externalPostId: publication.externalPostId,
    externalUrl: publication.externalUrl,
    publishedAt: publication.publishedAt?.toISOString() ?? null,
    createdAt: publication.createdAt.toISOString(),
    updatedAt: publication.updatedAt.toISOString(),
  };
}

export async function toPost(record: PostWithRelations): Promise<Post> {
  const assets = await toContentAssets(
    record.mediaAttachments.map((media) => media.contentAsset),
  );
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));

  return {
    id: record.id,
    brandId: record.brandId,
    brandName: record.brand.name,
    body: record.body,
    status: toPostStatus(record.status),
    scheduledFor: record.scheduledFor?.toISOString() ?? null,
    scheduledTimezone: record.scheduledTimezone,
    media: [...record.mediaAttachments]
      .sort((left, right) => left.position - right.position)
      .map((media) => ({
        id: media.id,
        assetId: media.contentAssetId,
        position: media.position,
        asset: assetsById.get(media.contentAssetId)!,
      })),
    publications: sortPublications(record.publications).map(toPostPublication),
    publishedAt: publishedAtOf(record.publications),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toPostPublicationSummary(
  publication: PublicationSummaryRecord,
): PostPublicationSummary {
  return {
    id: publication.id,
    platform: toPlatform(publication.platform),
    accountHandle: publication.accountHandle,
    status: toPublicationStatus(publication.status),
    externalUrl: publication.externalUrl,
  };
}

function bodyPreview(body: string): string {
  const preview = body.trim().replace(/\s+/g, " ");

  if (!preview) return "No text";

  return preview.length > 140
    ? `${preview.slice(0, 137)}...`
    : preview;
}

export function toCalendarPost(record: PostCalendarRecord): CalendarPost {
  if (!record.scheduledFor) {
    throw new Error("Calendar posts must have a scheduled time.");
  }

  return {
    id: record.id,
    brandId: record.brandId,
    brandName: record.brand.name,
    status: toPostStatus(record.status),
    scheduledFor: record.scheduledFor.toISOString(),
    scheduledTimezone: record.scheduledTimezone,
    publications: sortPublications(record.publications).map(
      toPostPublicationSummary,
    ),
  };
}

export function toPostSummary(record: PostListRecord): PostSummary {
  return {
    id: record.id,
    brandId: record.brandId,
    brandName: record.brand.name,
    bodyPreview: bodyPreview(record.body),
    status: toPostStatus(record.status),
    scheduledFor: record.scheduledFor?.toISOString() ?? null,
    scheduledTimezone: record.scheduledTimezone,
    mediaCount: record._count.mediaAttachments,
    publications: sortPublications(record.publications).map(
      toPostPublicationSummary,
    ),
    publishedAt: publishedAtOf(record.publications),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
