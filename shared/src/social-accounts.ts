import type { Platform } from "./platforms";

/* ------------------------------------------------------------------ */
/* Social accounts                                                     */
/* ------------------------------------------------------------------ */

export type SocialAccountStatus = "CONNECTED" | "EXPIRED" | "DISCONNECTED";

/**
 * What the user has allowed Alyph to do with a connected account. Every flag
 * is opt-in and is only effective while the platform OAuth scope grants the
 * matching action.
 */
export interface SocialAccountPermissions {
  /** Create and schedule new posts on the account. */
  publishing: boolean;
  /** Reply to and comment on posts as the account. */
  comments: boolean;
  /** Read the account's posts, replies and metrics. */
  analytics: boolean;
  /** The last time the user changed a permission, or `null` if never. */
  updatedAt: string | null;
}

export type SocialAccountPermissionKey =
  | "publishing"
  | "comments"
  | "analytics";

export interface SocialAccountPermissionsUpdate {
  publishing?: boolean;
  comments?: boolean;
  analytics?: boolean;
}

export interface SocialAccount {
  id: string;
  platform: Platform;
  did: string;
  handle: string;
  pdsUrl: string;
  status: SocialAccountStatus;
  connectedAt: string;
  tokenExpiresAt: string | null;
  permissions: SocialAccountPermissions;
}

/**
 * Provider-neutral account shape used by the composer and other features that
 * need every connected account in one list.
 */
export interface SocialAccountSummary {
  id: string;
  platform: Platform;
  handle: string;
  profileUrl: string;
  status: SocialAccountStatus;
  connectedAt: string;
  tokenExpiresAt: string | null;
  permissions: SocialAccountPermissions;
  /** True only when the account, permission flag, OAuth scope and provider all allow publishing. */
  canPublish: boolean;
  /** Friendly explanation when `canPublish` is false. */
  publishUnavailableReason: string | null;
}

export interface BlueskyConnectInput {
  /** A Bluesky handle such as `alice.bsky.social`, or an atproto DID. */
  identifier: string;
}

export interface BlueskyConnectResponse {
  authorizationUrl: string;
  expiresAt: string;
}

export interface BlueskyConnectionStatus {
  platform: "bluesky";
  connected: boolean;
  account: SocialAccount | null;
}

export interface XAccount {
  id: string;
  platform: "x";
  xUserId: string;
  username: string;
  profileUrl: string;
  status: SocialAccountStatus;
  connectedAt: string;
  tokenExpiresAt: string | null;
  permissions: SocialAccountPermissions;
}

export interface XConnectResponse {
  authorizationUrl: string;
  expiresAt: string;
}

export interface XConnectionStatus {
  platform: "x";
  connected: boolean;
  account: XAccount | null;
}
