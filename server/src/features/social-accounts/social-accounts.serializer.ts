import type { SocialAccount as PrismaSocialAccount } from "@prisma/client";
import type {
  BlueskyConnectionStatus,
  Platform,
  SocialAccount,
  SocialAccountPermissions,
  SocialAccountStatus,
  SocialAccountSummary,
} from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";

const STATUSES: SocialAccountStatus[] = [
  "CONNECTED",
  "EXPIRED",
  "DISCONNECTED",
];

export function toSocialAccountStatus(value: string): SocialAccountStatus {
  return STATUSES.includes(value as SocialAccountStatus)
    ? (value as SocialAccountStatus)
    : "EXPIRED";
}

function toPlatform(value: string): Platform {
  return PLATFORMS.includes(value as Platform)
    ? (value as Platform)
    : "bluesky";
}

function profileUrlOf(account: PrismaSocialAccount): string {
  if (account.platform === "bluesky") {
    return `https://bsky.app/profile/${account.handle}`;
  }

  return account.pdsUrl;
}

export function toSocialAccountPermissions(
  account: PrismaSocialAccount,
): SocialAccountPermissions {
  return {
    publishing: account.allowPublishing,
    comments: account.allowComments,
    analytics: account.allowAnalytics,
    updatedAt: account.permissionsUpdatedAt?.toISOString() ?? null,
  };
}

export function toSocialAccount(account: PrismaSocialAccount): SocialAccount {
  return {
    id: account.id,
    platform: toPlatform(account.platform),
    did: account.did,
    handle: account.handle,
    pdsUrl: account.pdsUrl,
    status: toSocialAccountStatus(account.status),
    connectedAt: account.connectedAt.toISOString(),
    tokenExpiresAt: account.tokenExpiresAt?.toISOString() ?? null,
    permissions: toSocialAccountPermissions(account),
  };
}

export function toSocialAccountSummary(
  account: PrismaSocialAccount,
  capability: {
    canPublish: boolean;
    publishUnavailableReason: string | null;
  },
): SocialAccountSummary {
  return {
    id: account.id,
    platform: toPlatform(account.platform),
    handle: account.handle,
    profileUrl: profileUrlOf(account),
    status: toSocialAccountStatus(account.status),
    connectedAt: account.connectedAt.toISOString(),
    tokenExpiresAt: account.tokenExpiresAt?.toISOString() ?? null,
    permissions: toSocialAccountPermissions(account),
    canPublish: capability.canPublish,
    publishUnavailableReason: capability.publishUnavailableReason,
  };
}

export function toBlueskyConnectionStatus(
  account: PrismaSocialAccount | null,
  connected: boolean,
): BlueskyConnectionStatus {
  return {
    platform: "bluesky",
    connected,
    account: account ? toSocialAccount(account) : null,
  };
}
