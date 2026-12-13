import type { SocialAccount } from "@prisma/client";
import type { Platform, SocialAccountSummary } from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import { hasAnyScope } from "../../infrastructure/security/oauth-scopes";
import { prisma } from "../../infrastructure/database/prisma";
import { getSocialProvider } from "../../integrations/social-platforms/platform.registry";
import { isPlatformAllowedForPlan } from "../billing/platform-access";
import {
  toSocialAccountStatus,
  toSocialAccountSummary,
} from "./social-accounts.serializer";

const PLATFORM_LABELS: Record<string, string> = {
  x: "X",
  bluesky: "Bluesky",
  linkedin: "LinkedIn",
};

const PUBLISH_SCOPES: Partial<Record<Platform, readonly string[]>> = {
  x: ["tweet.write"],
  // AT Protocol currently grants this broad transition scope. Accept the
  // granular repo scope too, so a future switch does not break publishing.
  bluesky: ["transition:generic", "app.bsky.feed.post"],
  linkedin: ["w_member_social", "w_organization_social"],
};

function platformOf(value: string): Platform | null {
  return PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : null;
}

function labelOf(platform: string): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

function publishCapability(
  account: {
    platform: string;
    status: string;
    scope: string;
    allowPublishing: boolean;
  },
  hasSession: boolean,
  xPlanAllowed: boolean,
): { canPublish: boolean; publishUnavailableReason: string | null } {
  const platform = platformOf(account.platform);
  const label = labelOf(account.platform);
  const status = toSocialAccountStatus(account.status);

  if (!platform) {
    return {
      canPublish: false,
      publishUnavailableReason: `Publishing to ${label} is not available yet.`,
    };
  }

  if (platform === "x" && !xPlanAllowed) {
    return {
      canPublish: false,
      publishUnavailableReason: "X publishing is available on the Pro plan.",
    };
  }

  if (status !== "CONNECTED") {
    return {
      canPublish: false,
      publishUnavailableReason: `Reconnect ${label} to publish again.`,
    };
  }

  if (!account.allowPublishing) {
    return {
      canPublish: false,
      publishUnavailableReason: `Turn on “Publish posts” for this ${label} account.`,
    };
  }

  if (!getSocialProvider(platform)) {
    return {
      canPublish: false,
      publishUnavailableReason: `Publishing to ${label} is not available yet.`,
    };
  }

  if (!hasSession) {
    return {
      canPublish: false,
      publishUnavailableReason: `Reconnect ${label} to restore its session.`,
    };
  }

  const requiredScopes = PUBLISH_SCOPES[platform];

  if (
    requiredScopes &&
    !hasAnyScope(account.scope, requiredScopes)
  ) {
    return {
      canPublish: false,
      publishUnavailableReason: `Reconnect ${label} and grant permission to publish posts.`,
    };
  }

  return { canPublish: true, publishUnavailableReason: null };
}

export interface SocialAccountPublishState {
  account: SocialAccount;
  canPublish: boolean;
  publishUnavailableReason: string | null;
}

/**
 * Checks publish readiness for a specific set of owned accounts. Scheduling
 * uses this so it can reject a post before it enters the queue, with the same
 * explanations the account list shows.
 */
export async function getSocialAccountPublishStates(
  userId: string,
  accountIds: string[],
): Promise<Map<string, SocialAccountPublishState>> {
  const ids = [...new Set(accountIds)];

  if (ids.length === 0) return new Map();

  const accounts = await prisma.socialAccount.findMany({
    where: { userId, id: { in: ids } },
  });

  if (accounts.length === 0) return new Map();

  const hasX = accounts.some((account) => account.platform === "x");
  const [sessions, xPlanAllowed] = await Promise.all([
    prisma.oAuthSession.findMany({
      where: { did: { in: accounts.map((account) => account.did) } },
      select: { did: true },
    }),
    hasX ? isPlatformAllowedForPlan(userId, "x") : Promise.resolve(true),
  ]);
  const sessionDids = new Set(sessions.map((session) => session.did));

  return new Map(
    accounts.map((account) => [
      account.id,
      {
        account,
        ...publishCapability(
          account,
          sessionDids.has(account.did),
          xPlanAllowed,
        ),
      },
    ]),
  );
}

export async function listSocialAccounts(
  userId: string,
): Promise<SocialAccountSummary[]> {
  const accounts = await prisma.socialAccount.findMany({
    where: { userId },
    orderBy: { connectedAt: "asc" },
  });

  if (accounts.length === 0) return [];

  const hasX = accounts.some((account) => account.platform === "x");
  const [sessions, xPlanAllowed] = await Promise.all([
    prisma.oAuthSession.findMany({
      where: { did: { in: accounts.map((account) => account.did) } },
      select: { did: true },
    }),
    hasX ? isPlatformAllowedForPlan(userId, "x") : Promise.resolve(true),
  ]);
  const sessionDids = new Set(sessions.map((session) => session.did));

  return accounts
    .sort(
      (left, right) =>
      (platformOf(left.platform)
        ? PLATFORMS.indexOf(platformOf(left.platform)!)
        : Number.MAX_SAFE_INTEGER) -
        (platformOf(right.platform)
          ? PLATFORMS.indexOf(platformOf(right.platform)!)
          : Number.MAX_SAFE_INTEGER),
    )
    .map((account) =>
      toSocialAccountSummary(
        account,
        publishCapability(
          account,
          sessionDids.has(account.did),
          xPlanAllowed,
        ),
      ),
    );
}
