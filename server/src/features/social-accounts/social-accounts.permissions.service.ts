import type {
  Platform,
  SocialAccountPermissions,
  SocialAccountPermissionsUpdate,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";
import { prisma } from "../../infrastructure/database/prisma";
import { toSocialAccountPermissions } from "./social-accounts.serializer";

/**
 * Updates the opt-in permissions for one connected account. Permissions are
 * stored per user + platform, so reconnecting the same account keeps them;
 * connecting a different account resets them (see the OAuth services).
 *
 * The flags only grant actions the platform OAuth scope already allows; the
 * server checks both before publishing or commenting.
 */
export async function updateSocialAccountPermissions(
  userId: string,
  platform: Platform,
  input: SocialAccountPermissionsUpdate,
): Promise<SocialAccountPermissions> {
  const account = await prisma.socialAccount.findUnique({
    where: { userId_platform: { userId, platform } },
  });

  if (!account) {
    throw new HttpError(
      404,
      `No ${platform} account is connected.`,
      "SOCIAL_ACCOUNT_NOT_FOUND",
    );
  }

  const updated = await prisma.socialAccount.update({
    where: { id: account.id },
    data: {
      ...(input.publishing !== undefined
        ? { allowPublishing: input.publishing }
        : {}),
      ...(input.comments !== undefined
        ? { allowComments: input.comments }
        : {}),
      ...(input.analytics !== undefined
        ? { allowAnalytics: input.analytics }
        : {}),
      permissionsUpdatedAt: new Date(),
    },
  });

  return toSocialAccountPermissions(updated);
}
