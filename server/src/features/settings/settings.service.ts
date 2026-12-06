import type {
  AccountPreferencesUpdateInput,
  AccountProfileUpdateInput,
  AccountSettings,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";
import { prisma } from "../../infrastructure/database/prisma";
import { getUser } from "../auth/auth.service";
import {
  deleteAvatar,
  isStoredAvatar,
  uploadAvatar,
} from "./avatar-storage";
import {
  toAccountPreferences,
  toAccountSettings,
} from "./settings.serializer";

const log = logger.child({ module: "settings.service" });

export async function getAccountSettings(
  userId: string,
): Promise<AccountSettings> {
  return toAccountSettings(await getUser(userId));
}

export async function updateAccountProfile(
  userId: string,
  input: AccountProfileUpdateInput,
): Promise<AccountSettings> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
    },
  });

  return toAccountSettings(user);
}

export async function updateAccountAvatar(
  userId: string,
  contentType: string | undefined,
  body: unknown,
): Promise<AccountSettings> {
  const current = await getUser(userId);
  const { key } = await uploadAvatar(userId, contentType, body);

  let user;

  try {
    user = await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: key },
    });
  } catch (error) {
    await deleteAvatar(key).catch((cleanupError: unknown) => {
      log.warn("Could not remove an orphaned avatar upload", {
        userId,
        errorName:
          cleanupError instanceof Error
            ? cleanupError.name
            : "UnknownError",
      });
    });
    throw error;
  }

  if (
    current.avatarUrl &&
    isStoredAvatar(userId, current.avatarUrl)
  ) {
    await deleteAvatar(current.avatarUrl).catch((error: unknown) => {
      log.warn("Could not delete the previous avatar object", {
        userId,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    });
  }

  return toAccountSettings(user);
}

export async function removeAccountAvatar(
  userId: string,
): Promise<AccountSettings> {
  const current = await getUser(userId);
  const user = await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: null },
  });

  if (
    current.avatarUrl &&
    isStoredAvatar(userId, current.avatarUrl)
  ) {
    await deleteAvatar(current.avatarUrl).catch((error: unknown) => {
      log.warn("Could not delete the removed avatar object", {
        userId,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    });
  }

  return toAccountSettings(user);
}

export async function updateAccountPreferences(
  userId: string,
  input: AccountPreferencesUpdateInput,
): Promise<AccountSettings> {
  const current = await getUser(userId);
  const next = { ...toAccountPreferences(current), ...input };

  if (next.publishingWindowStart >= next.publishingWindowEnd) {
    throw new HttpError(
      400,
      "Publishing window must end after it starts.",
      "VALIDATION_ERROR",
      { field: "publishingWindowEnd" },
    );
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: input,
  });

  return toAccountSettings(user);
}
