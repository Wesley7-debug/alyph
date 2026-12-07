import type { Prisma, SocialAccount } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type {
  CalendarPost,
  Platform,
  Post,
  PostCalendarFilters,
  PostFilters,
  PostInput,
  PostListResponse,
  PostPublicationInput,
  PostScheduleInput,
  PostUpdateInput,
} from "@alyph/shared";
import { PLATFORMS, platformTextLength } from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";
import { assertBillingLimit } from "../billing/billing.service";
import { prisma } from "../../infrastructure/database/prisma";
import { getSocialAccountPublishStates } from "../social-accounts/social-accounts.service";
import { getPlatformSpec } from "../core/strategies/intelligence/platform-intelligence";
import {
  toCalendarPost,
  toPost,
  toPostSummary,
} from "./posts.serializer";

const postInclude = {
  brand: true,
  mediaAttachments: { include: { contentAsset: true } },
  publications: true,
} satisfies Prisma.PostInclude;

const postListInclude = {
  brand: true,
  publications: true,
  _count: { select: { mediaAttachments: true } },
} satisfies Prisma.PostInclude;

type PostRecord = Prisma.PostGetPayload<{
  include: {
    brand: true;
    mediaAttachments: { include: { contentAsset: true } };
    publications: true;
  };
}>;

const PLATFORM_LABELS: Record<string, string> = {
  x: "X",
  bluesky: "Bluesky",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
};

function postNotFound(): never {
  throw new HttpError(
    404,
    "That post no longer exists.",
    "POST_NOT_FOUND",
  );
}

function toPlatform(value: string): Platform | null {
  return PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : null;
}

function platformLabel(platform: Platform): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

async function findOwnedPost(
  userId: string,
  postId: string,
): Promise<PostRecord> {
  const post = await prisma.post.findFirst({
    where: { id: postId, userId },
    include: postInclude,
  });

  return post ?? postNotFound();
}

async function assertBrand(userId: string, brandId: string): Promise<void> {
  const brand = await prisma.brand.findFirst({
    where: { id: brandId, userId },
    select: { id: true },
  });

  if (!brand) {
    throw new HttpError(
      404,
      "That brand no longer exists.",
      "BRAND_NOT_FOUND",
    );
  }
}

async function assertAssets(
  userId: string,
  assetIds: string[],
): Promise<void> {
  if (assetIds.length === 0) return;

  const count = await prisma.contentAsset.count({
    where: {
      id: { in: assetIds },
      userId,
    },
  });

  if (count !== assetIds.length) {
    throw new HttpError(
      404,
      "One of those files no longer exists.",
      "CONTENT_NOT_FOUND",
    );
  }
}

async function loadAccounts(
  userId: string,
  publications: PostPublicationInput[],
): Promise<Map<string, SocialAccount>> {
  const accountIds = [
    ...new Set(
      publications.map((publication) => publication.socialAccountId),
    ),
  ];

  if (accountIds.length === 0) return new Map();

  const accounts = await prisma.socialAccount.findMany({
    where: {
      id: { in: accountIds },
      userId,
    },
  });

  if (accounts.length !== accountIds.length) {
    throw new HttpError(
      400,
      "One of the selected accounts is no longer connected.",
      "SOCIAL_ACCOUNT_NOT_FOUND",
      { field: "publications" },
    );
  }

  return new Map(accounts.map((account) => [account.id, account]));
}

function validatePlatformText(
  text: string,
  platform: Platform,
  field: string,
): void {
  const limit = getPlatformSpec(platform)?.maxTextLength;

  if (limit !== undefined && platformTextLength(text, platform) > limit) {
    throw new HttpError(
      400,
      `${platformLabel(platform)} posts can be at most ${limit} characters.`,
      "POST_TEXT_TOO_LONG",
      { field, platform },
    );
  }
}

function validatePublicationText(
  body: string,
  publications: PostPublicationInput[],
  accounts: Map<string, SocialAccount>,
): void {
  for (const [index, publication] of publications.entries()) {
    const account = accounts.get(publication.socialAccountId);

    if (!account) {
      throw new HttpError(
        400,
        "One of the selected accounts is no longer connected.",
        "SOCIAL_ACCOUNT_NOT_FOUND",
        { field: "publications" },
      );
    }

    const text = publication.body ?? body;
    const field =
      publication.body !== null && publication.body !== undefined
        ? `publications.${index}.body`
        : "body";

    const platform = toPlatform(account.platform);

    if (!platform) {
      throw new HttpError(
        409,
        "Publishing to this account is not available yet.",
        "POST_PLATFORM_UNAVAILABLE",
        { field },
      );
    }

    validatePlatformText(text, platform, field);
  }
}

function validateExistingPublicationText(
  body: string,
  publications: PostRecord["publications"],
): void {
  for (const publication of publications) {
    if (publication.bodyOverride !== null) continue;

    const platform = toPlatform(publication.platform);

    if (!platform) {
      throw new HttpError(
        409,
        "Publishing to this account is not available yet.",
        "POST_PLATFORM_UNAVAILABLE",
        { field: "body" },
      );
    }

    validatePlatformText(
      body,
      platform,
      "body",
    );
  }
}

export async function listPosts(
  userId: string,
  filters: PostFilters,
): Promise<PostListResponse> {
  const where: Prisma.PostWhereInput = { userId };

  if (filters.status) where.status = filters.status;

  if (filters.brandId) where.brandId = filters.brandId;

  if (filters.platform) {
    where.publications = {
      some: { platform: filters.platform },
    };
  }

  if (filters.from || filters.to) {
    where.scheduledFor = {
      ...(filters.from ? { gte: new Date(filters.from) } : {}),
      ...(filters.to ? { lte: new Date(filters.to) } : {}),
    };
  }

  if (filters.cursor) {
    const cursor = await prisma.post.findFirst({
      where: { id: filters.cursor, userId },
      select: { id: true },
    });

    if (!cursor) {
      throw new HttpError(
        400,
        "That page has expired. Refresh and try again.",
        "INVALID_CURSOR",
      );
    }
  }

  const limit = filters.limit ?? 50;
  const rows = await prisma.post.findMany({
    where,
    include: postListInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(filters.cursor
      ? { cursor: { id: filters.cursor }, skip: 1 }
      : {}),
  });

  const items = rows.slice(0, limit).map(toPostSummary);
  const nextCursor =
    rows.length > limit
      ? items[items.length - 1]?.id ?? null
      : null;

  return { items, nextCursor };
}

export async function getPost(
  userId: string,
  postId: string,
): Promise<Post> {
  return toPost(await findOwnedPost(userId, postId));
}

export async function schedulePost(
  userId: string,
  postId: string,
  input: PostScheduleInput,
): Promise<Post> {
  const existing = await findOwnedPost(userId, postId);

  if (
    existing.status !== "DRAFT" &&
    existing.status !== "SCHEDULED" &&
    existing.status !== "CANCELLED"
  ) {
    throw new HttpError(
      409,
      "This post can no longer be scheduled.",
      "POST_NOT_SCHEDULABLE",
    );
  }

  if (existing.publications.length === 0) {
    throw new HttpError(
      400,
      "Choose at least one account before scheduling.",
      "POST_NO_TARGETS",
      { field: "publications" },
    );
  }

  if (!existing.body.trim() && existing.mediaAttachments.length === 0) {
    throw new HttpError(
      400,
      "Add some text or media before scheduling.",
      "POST_EMPTY",
      { field: "body" },
    );
  }

  const publicationInFlight = existing.publications.find(
    (publication) =>
      publication.status !== "PENDING" &&
      publication.status !== "CANCELLED",
  );

  if (publicationInFlight) {
    throw new HttpError(
      409,
      "This post already has a delivery in progress and can't be rescheduled.",
      "POST_NOT_SCHEDULABLE",
    );
  }

  const disconnected = existing.publications.find(
    (publication) => publication.socialAccountId === null,
  );

  if (disconnected) {
    throw new HttpError(
      409,
      `The ${disconnected.accountHandle} account was disconnected. Remove it before scheduling.`,
      "POST_TARGET_DISCONNECTED",
      { field: "publications" },
    );
  }

  const accountIds = existing.publications.map(
    (publication) => publication.socialAccountId!,
  );
  const publishStates = await getSocialAccountPublishStates(
    userId,
    accountIds,
  );
  const notReady = existing.publications
    .map((publication) => ({
      publication,
      state: publishStates.get(publication.socialAccountId!),
    }))
    .filter(({ state }) => !state?.canPublish);

  if (notReady.length > 0) {
    const first = notReady[0]!;
    const reason =
      first.state?.publishUnavailableReason ??
      "Reconnect that account before publishing.";

    throw new HttpError(
      409,
      reason,
      "POST_TARGET_NOT_READY",
      {
        field: "publications",
        accounts: notReady.map(({ publication, state }) => ({
          socialAccountId: publication.socialAccountId,
          accountHandle: publication.accountHandle,
          platform: publication.platform,
          reason:
            state?.publishUnavailableReason ??
            "Reconnect that account before publishing.",
        })),
      },
    );
  }

  const scheduledFor = new Date(input.scheduledFor);

  if (scheduledFor.getTime() <= Date.now()) {
    throw new HttpError(
      400,
      "Choose a time in the future.",
      "POST_SCHEDULE_IN_PAST",
      { field: "scheduledFor" },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const timezone = input.timezone ?? user?.timezone ?? "UTC";

  const post = await prisma.$transaction(
    async (tx) => {
      const updated = await tx.post.updateMany({
        where: {
          id: postId,
          status: { in: ["DRAFT", "SCHEDULED", "CANCELLED"] },
        },
        data: {
          status: "SCHEDULED",
          scheduledFor,
          scheduledTimezone: timezone,
        },
      });

      if (updated.count === 0) {
        throw new HttpError(
          409,
          "This post started publishing and can no longer be rescheduled.",
          "POST_NOT_SCHEDULABLE",
        );
      }

      await tx.postPublication.updateMany({
        where: {
          postId,
          status: { in: ["PENDING", "CANCELLED"] },
        },
        data: {
          status: "PENDING",
          nextAttemptAt: null,
          lockedAt: null,
          lockedBy: null,
          lastErrorCode: null,
          lastErrorMessage: null,
          lastErrorAt: null,
        },
      });

      return tx.post.findUniqueOrThrow({
        where: { id: postId },
        include: postInclude,
      });
    },
    { maxWait: 5_000, timeout: 15_000 },
  );

  return toPost(post);
}

export async function cancelPost(
  userId: string,
  postId: string,
): Promise<Post> {
  const existing = await findOwnedPost(userId, postId);

  if (existing.status !== "SCHEDULED") {
    throw new HttpError(
      409,
      "Only scheduled posts can be cancelled.",
      "POST_NOT_CANCELLABLE",
    );
  }

  const post = await prisma.$transaction(
    async (tx) => {
      const updated = await tx.post.updateMany({
        where: { id: postId, status: "SCHEDULED" },
        data: { status: "CANCELLED" },
      });

      if (updated.count === 0) {
        throw new HttpError(
          409,
          "This post already started publishing and can no longer be cancelled.",
          "POST_NOT_CANCELLABLE",
        );
      }

      await tx.postPublication.updateMany({
        where: { postId, status: "PENDING" },
        data: {
          status: "CANCELLED",
          nextAttemptAt: null,
          lockedAt: null,
          lockedBy: null,
        },
      });

      return tx.post.findUniqueOrThrow({
        where: { id: postId },
        include: postInclude,
      });
    },
    { maxWait: 5_000, timeout: 15_000 },
  );

  return toPost(post);
}

export async function listCalendarPosts(
  userId: string,
  filters: PostCalendarFilters,
): Promise<CalendarPost[]> {
  const where: Prisma.PostWhereInput = {
    userId,
    scheduledFor: {
      gte: new Date(filters.from),
      lte: new Date(filters.to),
    },
    status: {
      in: [
        "SCHEDULED",
        "PUBLISHING",
        "PUBLISHED",
        "PARTIAL",
        "FAILED",
        "NEEDS_REVIEW",
      ],
    },
  };

  if (filters.brandId) where.brandId = filters.brandId;

  if (filters.platform) {
    where.publications = {
      some: { platform: filters.platform },
    };
  }

  const rows = await prisma.post.findMany({
    where,
    include: {
      brand: true,
      publications: true,
    },
    orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }],
  });

  return rows.map(toCalendarPost);
}

export async function createPost(
  userId: string,
  input: PostInput,
): Promise<Post> {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const postsThisMonth = await prisma.post.count({ where: { userId, createdAt: { gte: monthStart } } });
  await assertBillingLimit(userId, "posts", postsThisMonth);
  await assertBrand(userId, input.brandId);

  const publications = input.publications ?? [];
  const accounts = await loadAccounts(userId, publications);

  await assertAssets(userId, input.mediaAssetIds ?? []);
  validatePublicationText(input.body, publications, accounts);

  const post = await prisma.post.create({
    data: {
      userId,
      brandId: input.brandId,
      body: input.body,
      mediaAttachments: {
        create: (input.mediaAssetIds ?? []).map(
          (contentAssetId, position) => ({
            contentAsset: { connect: { id: contentAssetId } },
            position,
          }),
        ),
      },
      publications: {
        create: publications.map((publication) => {
          const account = accounts.get(publication.socialAccountId)!;

          return {
            socialAccount: { connect: { id: account.id } },
            platform: account.platform,
            accountHandle: account.handle,
            bodyOverride: publication.body ?? null,
            idempotencyKey: randomUUID(),
            // Give transient platform outages (5xx / 429) more room to recover
            // before a delivery is marked failed.
            maxAttempts: 5,
          };
        }),
      },
    },
    include: postInclude,
  });

  return toPost(post);
}

export async function updatePost(
  userId: string,
  postId: string,
  input: PostUpdateInput,
): Promise<Post> {
  const existing = await findOwnedPost(userId, postId);

  if (existing.status !== "DRAFT" && existing.status !== "CANCELLED") {
    throw new HttpError(
      409,
      "Only drafts and cancelled posts can be edited.",
      "POST_NOT_EDITABLE",
    );
  }

  if (input.brandId !== undefined) {
    await assertBrand(userId, input.brandId);
  }

  const nextBody = input.body ?? existing.body;
  let nextPublications: PostPublicationInput[] | null = null;
  let nextAccounts: Map<string, SocialAccount> | null = null;

  if (input.publications !== undefined) {
    nextPublications = input.publications;
    nextAccounts = await loadAccounts(userId, nextPublications);
    validatePublicationText(nextBody, nextPublications, nextAccounts);
  } else if (input.body !== undefined) {
    validateExistingPublicationText(nextBody, existing.publications);
  }

  if (input.mediaAssetIds !== undefined) {
    await assertAssets(userId, input.mediaAssetIds);
  }

  const post = await prisma.$transaction(async (tx) => {
    await tx.post.update({
      where: { id: postId },
      data: {
        ...(input.brandId !== undefined
          ? { brandId: input.brandId }
          : {}),
        ...(input.body !== undefined ? { body: nextBody } : {}),
      },
    });

    if (input.mediaAssetIds !== undefined) {
      await tx.mediaAttachment.deleteMany({ where: { postId } });
      if (input.mediaAssetIds.length > 0) {
        await tx.mediaAttachment.createMany({
          data: input.mediaAssetIds.map((contentAssetId, position) => ({
            postId,
            strategySlotId: null,
            contentAssetId,
            position,
          })),
        });
      }
    }

    if (nextPublications !== null) {
      const accountIds = nextPublications.map(
        (publication) => publication.socialAccountId,
      );

      if (accountIds.length === 0) {
        await tx.postPublication.deleteMany({ where: { postId } });
      } else {
        for (const publication of nextPublications) {
          const account = nextAccounts!.get(publication.socialAccountId)!;

          await tx.postPublication.upsert({
            where: {
              postId_socialAccountId: {
                postId,
                socialAccountId: account.id,
              },
            },
            create: {
              post: { connect: { id: postId } },
              socialAccount: { connect: { id: account.id } },
              platform: account.platform,
              accountHandle: account.handle,
              bodyOverride: publication.body ?? null,
              idempotencyKey: randomUUID(),
            },
            update: {
              platform: account.platform,
              accountHandle: account.handle,
              bodyOverride: publication.body ?? null,
            },
          });
        }

        await tx.postPublication.deleteMany({
          where: {
            postId,
            OR: [
              { socialAccountId: null },
              { socialAccountId: { notIn: accountIds } },
            ],
          },
        });
      }
    }

    return tx.post.findUniqueOrThrow({
      where: { id: postId },
      include: postInclude,
    });
  }, { maxWait: 5_000, timeout: 15_000 });

  return toPost(post);
}

export async function deletePost(
  userId: string,
  postId: string,
): Promise<void> {
  const deleted = await prisma.post.deleteMany({
    where: {
      id: postId,
      userId,
      status: { in: ["DRAFT", "CANCELLED"] },
    },
  });

  if (deleted.count === 1) return;

  const existing = await prisma.post.findFirst({
    where: { id: postId, userId },
    select: { status: true },
  });

  if (!existing) postNotFound();

  throw new HttpError(
    409,
    "Only drafts and cancelled posts can be deleted.",
    "POST_NOT_DELETABLE",
  );
}
