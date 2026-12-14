import type { User } from "@prisma/client";
import type { AuthUser } from "@alyph/shared";
import { env } from "../../config/env";
import { logger } from "../../infrastructure/logging/logger";
import {
  isStoredAvatar,
  signAvatarUrl,
} from "../settings/avatar-storage";

const log = logger.child({ module: "auth.serializer" });

export async function toAuthUser(
  user: Pick<User, "id" | "email" | "name" | "avatarUrl">,
): Promise<AuthUser> {
  let avatarUrl = user.avatarUrl;

  if (avatarUrl && isStoredAvatar(user.id, avatarUrl)) {
    try {
      avatarUrl = await signAvatarUrl(avatarUrl);
    } catch (error) {
      log.warn("Could not sign the stored avatar URL", {
        userId: user.id,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      avatarUrl = null;
    }
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl,
    isAdmin: env.ADMIN_EMAILS.includes(user.email.toLowerCase()),
  };
}
