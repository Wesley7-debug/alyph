import type { User } from "@prisma/client";
import type {
  AccountPreferences,
  AccountSettings,
} from "@alyph/shared";
import { toAutonomyMode } from "@alyph/shared";
import { toAuthUser } from "../auth/auth.serializer";

export function toAccountPreferences(user: User): AccountPreferences {
  return {
    timezone: user.timezone,
    weekStartsOn: user.weekStartsOn,
    defaultAutonomyMode: toAutonomyMode(user.defaultAutonomyMode),
    publishingWindowStart: user.publishingWindowStart,
    publishingWindowEnd: user.publishingWindowEnd,
    notifyApprovals: user.notifyApprovals,
    notifyFailures: user.notifyFailures,
  };
}

export async function toAccountSettings(
  user: User,
): Promise<AccountSettings> {
  return {
    profile: await toAuthUser(user),
    preferences: toAccountPreferences(user),
  };
}
