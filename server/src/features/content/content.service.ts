import type { Prisma } from "@prisma/client";
import type {
  ContentAsset,
  ContentAssetFilters,
  ContentAssetUpdateInput,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";
import { prisma } from "../../infrastructure/database/prisma";
import { toContentAssets } from "./content.serializer";
import {
  deleteContentObject,
  uploadContentObject,
} from "./content-storage";

const log = logger.child({ module: "content.service" });

const usageInclude = {
  _count: { select: { mediaUsages: true } },
  mediaUsages: {
    orderBy: { publishedAt: "desc" },
    take: 1,
    select: { platform: true, publishedAt: true },
  },
} satisfies Prisma.ContentAssetInclude;

function contentNotFound(): never {
  throw new HttpError(
    404,
    "That file no longer exists.",
    "CONTENT_NOT_FOUND",
  );
}

async function findOwnedAsset(userId: string, assetId: string) {
  const asset = await prisma.contentAsset.findFirst({
    where: { id: assetId, userId },
    include: usageInclude,
  });

  return asset ?? contentNotFound();
}

export async function listContentAssets(
  userId: string,
  filters: ContentAssetFilters,
): Promise<ContentAsset[]> {
  const where: Prisma.ContentAssetWhereInput = { userId };

  if (filters.kind) where.kind = filters.kind;
  if (filters.campaign) where.campaign = filters.campaign;
  if (filters.category) where.category = filters.category;

  if (filters.q) {
    where.OR = [
      { originalName: { contains: filters.q, mode: "insensitive" } },
      { altText: { contains: filters.q, mode: "insensitive" } },
      { description: { contains: filters.q, mode: "insensitive" } },
      { category: { contains: filters.q, mode: "insensitive" } },
      { campaign: { contains: filters.q, mode: "insensitive" } },
      { tags: { has: filters.q } },
    ];
  }

  const assets = await prisma.contentAsset.findMany({
    where,
    include: usageInclude,
    orderBy: { createdAt: "desc" },
    take: filters.limit ?? 60,
  });

  return toContentAssets(assets);
}

export async function getContentAsset(
  userId: string,
  assetId: string,
): Promise<ContentAsset> {
  const asset = await findOwnedAsset(userId, assetId);
  const [result] = await toContentAssets([asset]);

  return result!;
}

export async function uploadContentAsset(
  userId: string,
  contentType: string | undefined,
  body: unknown,
  originalName: string,
): Promise<ContentAsset> {
  const uploaded = await uploadContentObject(userId, contentType, body);

  const asset = await prisma.contentAsset
    .create({
      data: {
        userId,
        kind: uploaded.kind,
        bucketKey: uploaded.key,
        contentType: uploaded.contentType,
        sizeBytes: uploaded.sizeBytes,
        originalName,
      },
      include: usageInclude,
    })
    .catch(async (error: unknown) => {
      await deleteContentObject(uploaded.key).catch((cleanupError) => {
        log.warn("Could not remove an orphaned content upload", {
          key: uploaded.key,
          error: cleanupError,
        });
      });

      throw error;
    });

  const [result] = await toContentAssets([asset]);
  return result!;
}

export async function updateContentAsset(
  userId: string,
  assetId: string,
  input: ContentAssetUpdateInput,
): Promise<ContentAsset> {
  await findOwnedAsset(userId, assetId);

  const asset = await prisma.contentAsset.update({
    where: { id: assetId },
    data: {
      ...(input.altText !== undefined ? { altText: input.altText } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.campaign !== undefined ? { campaign: input.campaign } : {}),
      ...(input.campaignEndsAt !== undefined
        ? {
            campaignEndsAt: input.campaignEndsAt
              ? new Date(input.campaignEndsAt)
              : null,
          }
        : {}),
    },
    include: usageInclude,
  });

  const [result] = await toContentAssets([asset]);
  return result!;
}

export async function deleteContentAsset(
  userId: string,
  assetId: string,
): Promise<void> {
  const asset = await findOwnedAsset(userId, assetId);
  const attachmentCount = await prisma.mediaAttachment.count({
    where: { contentAssetId: assetId },
  });

  if (attachmentCount > 0) {
    throw new HttpError(
      409,
      "Remove this file from its posts and planned strategies before deleting it.",
      "CONTENT_IN_USE",
    );
  }

  await deleteContentObject(asset.bucketKey);
  await prisma.contentAsset.delete({ where: { id: assetId } });
}
