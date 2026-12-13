import type { Prisma } from "@prisma/client";
import type {
  ListeningKeyword,
  ListeningKeywordCreateInput,
  ListeningKeywordKind,
  ListeningKeywordUpdateInput,
  ListeningKeywordSettings,
  Platform,
} from "@alyph/shared";
import {
  LISTENING_KEYWORD_KINDS,
  PLATFORMS,
} from "@alyph/shared";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { prisma } from "../../../infrastructure/database/prisma";
import { assertBillingLimit } from "../../billing/billing.service";

const MAX_KEYWORDS = 40;

export function normalizeKeyword(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function inferKeywordKind(value: string): ListeningKeywordKind {
  const trimmed = value.trim();
  if (trimmed.startsWith("#")) return "hashtag";
  if (trimmed.startsWith("@")) return "brand";
  return "brand";
}

function toKind(value: string): ListeningKeywordKind {
  return LISTENING_KEYWORD_KINDS.includes(value as ListeningKeywordKind)
    ? (value as ListeningKeywordKind)
    : "brand";
}

function toPlatforms(values: string[]): Platform[] {
  return values.filter((value): value is Platform =>
    PLATFORMS.includes(value as Platform),
  );
}

function assertValue(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, " ");

  if (!trimmed) {
    throw new HttpError(400, "Add a keyword value.", "VALIDATION_ERROR", {
      field: "value",
    });
  }

  if (trimmed.length > 80) {
    throw new HttpError(
      400,
      "Keywords can be at most 80 characters.",
      "VALIDATION_ERROR",
      { field: "value" },
    );
  }

  return trimmed;
}

function toKeyword(row: Prisma.ListeningKeywordGetPayload<object>): ListeningKeyword {
  return {
    id: row.id,
    brandId: row.brandId,
    value: row.value,
    kind: toKind(row.kind),
    isActive: row.isActive,
    platforms: toPlatforms(row.platforms),
    lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function findBrandForUser(userId: string, brandId?: string) {
  const brand = brandId
    ? await prisma.brand.findFirst({ where: { id: brandId, userId } })
    : await prisma.brand.findFirst({ where: { userId } });

  if (!brand) {
    throw new HttpError(
      brandId ? 404 : 400,
      brandId
        ? "That brand no longer exists."
        : "Create your brand before using social listening.",
      brandId ? "BRAND_NOT_FOUND" : "BRAND_REQUIRED",
    );
  }

  return brand;
}

export async function syncKeywordMirror(
  brandId: string,
  tx: Prisma.TransactionClient = prisma,
): Promise<void> {
  const rows = await tx.listeningKeyword.findMany({
    where: { brandId, isActive: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { value: true },
  });

  await tx.brand.update({
    where: { id: brandId },
    data: { listeningKeywords: rows.map((row) => row.value) },
  });
}

export async function listKeywords(
  userId: string,
  brandId?: string,
): Promise<ListeningKeyword[]> {
  const brand = await findBrandForUser(userId, brandId);
  const rows = await prisma.listeningKeyword.findMany({
    where: { brandId: brand.id },
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
  });

  return rows.map(toKeyword);
}

export async function getListeningSettings(
  userId: string,
): Promise<ListeningKeywordSettings> {
  const brand = await findBrandForUser(userId);
  const rows = await prisma.listeningKeyword.findMany({
    where: { brandId: brand.id },
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
  });

  return {
    brandId: brand.id,
    keywords: rows.filter((row) => row.isActive).map((row) => row.value),
    items: rows.map(toKeyword),
    updatedAt: brand.updatedAt.toISOString(),
  };
}

export async function createKeyword(
  userId: string,
  input: ListeningKeywordCreateInput,
  brandId?: string,
): Promise<ListeningKeyword> {
  const brand = await findBrandForUser(userId, brandId);
  const value = assertValue(input.value);
  const normalizedValue = normalizeKeyword(value);
  const kind = input.kind ?? inferKeywordKind(value);

  if (!LISTENING_KEYWORD_KINDS.includes(kind)) {
    throw new HttpError(400, "Choose a valid keyword type.", "VALIDATION_ERROR", {
      field: "kind",
    });
  }

  const count = await prisma.listeningKeyword.count({
    where: { userId },
  });

  await assertBillingLimit(userId, "keywords", count);

  if (count >= MAX_KEYWORDS) {
    throw new HttpError(
      400,
      `Track up to ${MAX_KEYWORDS} keywords per brand.`,
      "LISTENING_KEYWORD_LIMIT",
    );
  }

  try {
    const created = await prisma.listeningKeyword.create({
      data: {
        userId,
        brandId: brand.id,
        value,
        normalizedValue,
        kind,
        isActive: input.isActive ?? true,
        platforms: input.platforms ?? [],
      },
    });

    await syncKeywordMirror(brand.id);
    return toKeyword(created);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new HttpError(
        409,
        "That keyword is already being monitored.",
        "LISTENING_KEYWORD_DUPLICATE",
      );
    }

    throw error;
  }
}

export async function updateKeyword(
  userId: string,
  keywordId: string,
  input: ListeningKeywordUpdateInput,
): Promise<ListeningKeyword> {
  const existing = await prisma.listeningKeyword.findFirst({
    where: { id: keywordId, userId },
  });

  if (!existing) {
    throw new HttpError(
      404,
      "That monitored keyword no longer exists.",
      "LISTENING_KEYWORD_NOT_FOUND",
    );
  }

  const value =
    input.value !== undefined ? assertValue(input.value) : existing.value;
  const kind =
    input.kind ??
    (input.value !== undefined ? inferKeywordKind(value) : toKind(existing.kind));

  try {
    const updated = await prisma.listeningKeyword.update({
      where: { id: existing.id },
      data: {
        ...(input.value !== undefined
          ? {
              value,
              normalizedValue: normalizeKeyword(value),
              lastSyncedAt: null,
              lastXSyncedAt: null,
            }
          : {}),
        ...(input.kind !== undefined ? { kind } : {}),
        ...(input.platforms !== undefined
          ? {
              platforms: input.platforms,
              lastSyncedAt: null,
              lastXSyncedAt: null,
            }
          : {}),
        ...(input.isActive !== undefined
          ? {
              isActive: input.isActive,
              ...(input.isActive && !existing.isActive
                ? { lastSyncedAt: null, lastXSyncedAt: null }
                : {}),
            }
          : {}),
      },
    });

    await syncKeywordMirror(existing.brandId);
    return toKeyword(updated);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new HttpError(
        409,
        "Another monitored keyword already uses that value.",
        "LISTENING_KEYWORD_DUPLICATE",
      );
    }

    throw error;
  }
}

export async function deleteKeyword(
  userId: string,
  keywordId: string,
): Promise<void> {
  const existing = await prisma.listeningKeyword.findFirst({
    where: { id: keywordId, userId },
  });

  if (!existing) {
    throw new HttpError(
      404,
      "That monitored keyword no longer exists.",
      "LISTENING_KEYWORD_NOT_FOUND",
    );
  }

  await prisma.listeningKeyword.delete({ where: { id: existing.id } });
  await syncKeywordMirror(existing.brandId);
}

/**
 * Backwards-compatible bulk replace used by older clients. It upserts values
 * and deletes keywords that are no longer present, preserving mention history
 * through the SetNull relation.
 */
export async function replaceKeywords(
  userId: string,
  values: string[],
): Promise<ListeningKeywordSettings> {
  const brand = await findBrandForUser(userId);
  const normalized = new Map<string, string>();

  for (const value of values) {
    const trimmed = assertValue(value);
    normalized.set(normalizeKeyword(trimmed), trimmed);
  }

  if (normalized.size > MAX_KEYWORDS) {
    throw new HttpError(
      400,
      `Track up to ${MAX_KEYWORDS} keywords per brand.`,
      "LISTENING_KEYWORD_LIMIT",
    );
  }

  await prisma.$transaction(async (tx) => {
    const existing = await tx.listeningKeyword.findMany({
      where: { brandId: brand.id },
    });
    const keep = new Set([...normalized.keys()]);

    for (const row of existing) {
      if (!keep.has(row.normalizedValue)) {
        await tx.listeningKeyword.delete({ where: { id: row.id } });
      }
    }

    for (const [normalizedValue, value] of normalized) {
      const row = existing.find((item) => item.normalizedValue === normalizedValue);

      if (row) {
        if (row.value !== value) {
          await tx.listeningKeyword.update({
            where: { id: row.id },
            data: { value, lastSyncedAt: null, lastXSyncedAt: null },
          });
        }
      } else {
        await tx.listeningKeyword.create({
          data: {
            userId,
            brandId: brand.id,
            value,
            normalizedValue,
            kind: inferKeywordKind(value),
          },
        });
      }
    }

    await syncKeywordMirror(brand.id, tx);
  });

  return getListeningSettings(userId);
}

export { toKeyword };
