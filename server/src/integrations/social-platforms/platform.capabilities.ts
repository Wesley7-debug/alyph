import type { Platform } from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import type { SocialAccount } from "@prisma/client";
import { hasAnyScope } from "../../infrastructure/security/oauth-scopes";
import type {
  AccountCapabilities,
  CapabilityDeclaration,
  CapabilityState,
  PlatformCapabilities,
} from "./platform.types";

function declaration(
  state: CapabilityState,
  reason: string | null,
  scopes: string[] = [],
): CapabilityDeclaration {
  return { state, reason, scopes };
}

const X = "https://docs.x.com/x-api";
const BSKY = "https://docs.bsky.app/docs/api/";
const LINKEDIN = "https://learn.microsoft.com/en-us/linkedin/";

/**
 * Static capability declarations. These describe the platform and the current
 * adapter, not one account's permissions. Account-level scopes are resolved by
 * `resolveAccountCapabilities`.
 */
const CAPABILITIES: Record<Platform, PlatformCapabilities> = {
  x: {
    platform: "x",
    label: "X",
    docsUrl: X,
    publish: declaration("supported", null, ["tweet.write"]),
    reply: declaration("supported", null, ["tweet.write"]),
    readMentions: declaration(
      "supported",
      "Recent search and the mentions endpoint require tweet.read and an X API plan that includes read access.",
      ["tweet.read"],
    ),
    readPostMetrics: declaration("supported", null, ["tweet.read"]),
    readAccountMetrics: declaration("supported", null, [
      "tweet.read",
      "users.read",
    ]),
    follow: declaration("requires_permission", "Follows are not requested by the current OAuth scope.", [
      "follows.write",
    ]),
    like: declaration("requires_permission", "Likes are not requested by the current OAuth scope.", [
      "like.write",
    ]),
    dm: declaration(
      "requires_app_review",
      "Direct messages require X API access that the current app has not been granted.",
      ["dm.write"],
    ),
    limits: { maxTextLength: 280, maxImages: 4, supportsVideo: false },
    notes: [
      "Recent search covers roughly the last seven days.",
      "Impression counts are only returned when the X plan exposes non-public metrics.",
    ],
  },
  bluesky: {
    platform: "bluesky",
    label: "Bluesky",
    docsUrl: BSKY,
    publish: declaration("supported", null, [
      "transition:generic",
      "app.bsky.feed.post",
    ]),
    reply: declaration("supported", null, [
      "transition:generic",
      "app.bsky.feed.post",
    ]),
    readMentions: declaration(
      "supported",
      "Uses the public AppView search endpoint. It only returns rich-text facet mentions.",
    ),
    readPostMetrics: declaration("supported", null),
    readAccountMetrics: declaration("supported", null),
    follow: declaration("not_implemented", "Alyph has not implemented follows on Bluesky yet."),
    like: declaration("not_implemented", "Alyph has not implemented likes on Bluesky yet."),
    dm: declaration("not_implemented", "Alyph has not implemented Bluesky direct messages yet."),
    limits: { maxTextLength: 300, maxImages: 4, supportsVideo: false },
    notes: [
      "Public AppView reads do not require an OAuth session.",
      "Mention search depends on rich-text facets, so plain-text handles may be missed.",
    ],
  },
  linkedin: {
    platform: "linkedin",
    label: "LinkedIn",
    docsUrl: LINKEDIN,
    publish: declaration(
      "not_implemented",
      "LinkedIn OAuth and publishing are not implemented yet.",
      ["w_member_social", "w_organization_social"],
    ),
    reply: declaration("not_implemented", "LinkedIn comments are not implemented yet.", [
      "w_member_social",
    ]),
    readMentions: declaration(
      "requires_app_review",
      "LinkedIn comment and mention read access requires an approved partner app.",
      ["r_organization_social", "r_member_social"],
    ),
    readPostMetrics: declaration(
      "requires_app_review",
      "LinkedIn post analytics require an approved partner app.",
    ),
    readAccountMetrics: declaration(
      "requires_app_review",
      "LinkedIn organization analytics require an approved partner app.",
    ),
    follow: declaration("unsupported", "LinkedIn does not expose a general follow action to this app."),
    like: declaration("not_implemented", "LinkedIn reactions are not implemented yet."),
    dm: declaration("requires_app_review", "LinkedIn messaging requires partner access."),
    limits: { maxTextLength: 3000, maxImages: 20, supportsVideo: false },
    notes: ["Publishing and read access both depend on LinkedIn app review."],
  },
  instagram: {
    platform: "instagram",
    label: "Instagram",
    docsUrl: "https://developers.facebook.com/docs/instagram-platform",
    publish: declaration(
      "requires_app_review",
      "Instagram publishing requires a Meta app with the Instagram Graph API permissions.",
    ),
    reply: declaration("requires_app_review", "Instagram comment replies require Meta app review."),
    readMentions: declaration("requires_app_review", "Instagram comments require Meta app review."),
    readPostMetrics: declaration("requires_app_review", "Instagram insights require Meta app review."),
    readAccountMetrics: declaration("requires_app_review", "Instagram insights require Meta app review."),
    follow: declaration("unsupported", "The Instagram API does not expose follows to this app."),
    like: declaration("requires_app_review", "Instagram likes require Meta app review."),
    dm: declaration("requires_app_review", "Instagram messaging requires Meta app review."),
    limits: { maxTextLength: 2200, maxImages: 10, supportsVideo: true },
    notes: ["Requires a Meta app, a linked professional account and app review."],
  },
  tiktok: {
    platform: "tiktok",
    label: "TikTok",
    docsUrl: "https://developers.tiktok.com/doc/content-posting-api-get-started",
    publish: declaration(
      "requires_app_review",
      "TikTok content posting requires an approved TikTok developer app.",
    ),
    reply: declaration("requires_app_review", "TikTok comment replies require approved access."),
    readMentions: declaration("requires_app_review", "TikTok comment read access requires approval."),
    readPostMetrics: declaration("requires_app_review", "TikTok video insights require approval."),
    readAccountMetrics: declaration("requires_app_review", "TikTok account insights require approval."),
    follow: declaration("unsupported", "TikTok does not expose follows to this app."),
    like: declaration("unsupported", "TikTok does not expose likes to this app."),
    dm: declaration("unsupported", "TikTok direct messages are not available to this app."),
    limits: { maxTextLength: 2200, maxImages: 0, supportsVideo: true },
    notes: ["Video-first platform; publishing and analytics need an approved app."],
  },
  youtube: {
    platform: "youtube",
    label: "YouTube",
    docsUrl: "https://developers.google.com/youtube/v3",
    publish: declaration(
      "requires_app_review",
      "YouTube uploads require Google OAuth verification and the YouTube Data API.",
    ),
    reply: declaration("requires_app_review", "YouTube comment replies require Google OAuth verification."),
    readMentions: declaration("requires_app_review", "YouTube comments require Google OAuth verification."),
    readPostMetrics: declaration("requires_app_review", "YouTube video statistics require OAuth verification."),
    readAccountMetrics: declaration("requires_app_review", "YouTube channel statistics require OAuth verification."),
    follow: declaration("unsupported", "YouTube does not expose follows to this app."),
    like: declaration("requires_app_review", "YouTube ratings require OAuth verification."),
    dm: declaration("unsupported", "YouTube does not expose direct messages."),
    limits: { maxTextLength: 5000, maxImages: 0, supportsVideo: true },
    notes: ["Video-first platform; all reads and writes require Google OAuth verification."],
  },
  threads: {
    platform: "threads",
    label: "Threads",
    docsUrl: "https://developers.facebook.com/docs/threads/",
    publish: declaration(
      "not_implemented",
      "Threads publishing is supported by Meta's API, but Alyph has not implemented the Threads adapter or Meta OAuth flow yet.",
      ["threads_content_publish"],
    ),
    reply: declaration(
      "not_implemented",
      "Threads replies require an implemented adapter and the applicable Threads permissions.",
      ["threads_manage_replies"],
    ),
    readMentions: declaration(
      "not_implemented",
      "Threads mention and keyword discovery are not wired into Alyph yet; Meta permissions include threads_manage_mentions and threads_keyword_search.",
      ["threads_manage_mentions", "threads_keyword_search"],
    ),
    readPostMetrics: declaration(
      "not_implemented",
      "Threads post insights are not wired into Alyph yet.",
      ["threads_manage_insights"],
    ),
    readAccountMetrics: declaration(
      "not_implemented",
      "Threads profile insights are not wired into Alyph yet.",
      ["threads_basic", "threads_manage_insights"],
    ),
    follow: declaration("unsupported", "Alyph does not implement a Threads follow action."),
    like: declaration("not_implemented", "Alyph has not implemented Threads likes."),
    dm: declaration("unsupported", "Alyph does not implement Threads direct messages."),
    limits: { maxTextLength: 500, maxImages: 10, supportsVideo: true },
    notes: [
      "Threads has its own Meta API, scopes and rate limits; it is not treated as Instagram publishing.",
      "Threads actions remain unavailable until the OAuth and adapter implementation is approved and connected.",
    ],
  },
};

export function getPlatformCapabilities(platform: Platform): PlatformCapabilities {
  return CAPABILITIES[platform];
}

export function listPlatformCapabilities(): PlatformCapabilities[] {
  return PLATFORMS.map((platform) => CAPABILITIES[platform]);
}

function platformOf(value: string): Platform | null {
  return PLATFORMS.includes(value as Platform) ? (value as Platform) : null;
}

function allowed(
  declarationValue: CapabilityDeclaration,
  account: SocialAccount,
  optIn: boolean,
  optInReason: string,
): { ok: boolean; reason: string | null } {
  if (declarationValue.state !== "supported") {
    return {
      ok: false,
      reason:
        declarationValue.reason ??
        `${declarationValue.state.replaceAll("_", " ")} for this platform.`,
    };
  }

  if (account.status !== "CONNECTED") {
    return { ok: false, reason: "Reconnect this account to restore access." };
  }

  if (!optIn) {
    return { ok: false, reason: optInReason };
  }

  if (
    declarationValue.scopes.length > 0 &&
    !hasAnyScope(account.scope, declarationValue.scopes)
  ) {
    return {
      ok: false,
      reason: `Reconnect and grant: ${declarationValue.scopes.join(", ")}.`,
    };
  }

  return { ok: true, reason: null };
}

/**
 * Resolves the actions one connected account may perform right now. Both the
 * platform declaration and the account's granted scopes/opt-ins must pass.
 */
export function resolveAccountCapabilities(
  account: SocialAccount,
): AccountCapabilities {
  const platform = platformOf(account.platform);

  if (!platform) {
    return {
      platform: account.platform as Platform,
      connected: false,
      canPublish: false,
      canReply: false,
      canReadMentions: false,
      canReadPostMetrics: false,
      canReadAccountMetrics: false,
      canFollow: false,
      canLike: false,
      canDm: false,
      reasons: {
        canPublish: "Publishing is not available for this platform.",
        canReply: "Replies are not available for this platform.",
        canReadMentions: "Mentions are not available for this platform.",
        canReadPostMetrics: "Post metrics are not available for this platform.",
        canReadAccountMetrics: "Account metrics are not available for this platform.",
        canFollow: "Follows are not available for this platform.",
        canLike: "Likes are not available for this platform.",
        canDm: "Direct messages are not available for this platform.",
      },
    };
  }

  const capabilities = CAPABILITIES[platform];
  const publish = allowed(
    capabilities.publish,
    account,
    account.allowPublishing,
    "Turn on “Publish posts” for this account.",
  );
  const reply = allowed(
    capabilities.reply,
    account,
    account.allowPublishing,
    "Turn on “Publish posts” to reply from this account.",
  );
  const readMentions = allowed(
    capabilities.readMentions,
    account,
    account.allowComments,
    "Turn on “Read and reply to comments” for this account.",
  );
  const readPostMetrics = allowed(
    capabilities.readPostMetrics,
    account,
    account.allowAnalytics,
    "Turn on “Analytics” for this account.",
  );
  const readAccountMetrics = allowed(
    capabilities.readAccountMetrics,
    account,
    account.allowAnalytics,
    "Turn on “Analytics” for this account.",
  );
  const follow = allowed(
    capabilities.follow,
    account,
    account.allowPublishing,
    "Follows are not enabled for this account.",
  );
  const like = allowed(
    capabilities.like,
    account,
    account.allowPublishing,
    "Likes are not enabled for this account.",
  );
  const dm = allowed(
    capabilities.dm,
    account,
    account.allowPublishing,
    "Direct messages are not enabled for this account.",
  );

  return {
    platform,
    connected: account.status === "CONNECTED",
    canPublish: publish.ok,
    canReply: reply.ok,
    canReadMentions: readMentions.ok,
    canReadPostMetrics: readPostMetrics.ok,
    canReadAccountMetrics: readAccountMetrics.ok,
    canFollow: follow.ok,
    canLike: like.ok,
    canDm: dm.ok,
    reasons: {
      ...(publish.reason ? { canPublish: publish.reason } : {}),
      ...(reply.reason ? { canReply: reply.reason } : {}),
      ...(readMentions.reason ? { canReadMentions: readMentions.reason } : {}),
      ...(readPostMetrics.reason
        ? { canReadPostMetrics: readPostMetrics.reason }
        : {}),
      ...(readAccountMetrics.reason
        ? { canReadAccountMetrics: readAccountMetrics.reason }
        : {}),
      ...(follow.reason ? { canFollow: follow.reason } : {}),
      ...(like.reason ? { canLike: like.reason } : {}),
      ...(dm.reason ? { canDm: dm.reason } : {}),
    },
  };
}
