import type { SocialProvider } from "../../platform.types";
import { getPlatformCapabilities } from "../../platform.capabilities";
import { publishToX } from "./publish";
import { searchXMentions } from "./listening";
import { replyToXMention } from "./reply";
import {
  readXAccountMetrics,
  readXOwnMentions,
  readXPostMetrics,
} from "./observation";

/**
 * X (Twitter) integration.
 *
 * OAuth and encrypted token storage live in the social-accounts module. This
 * provider owns the X API calls, media uploads and provider-specific errors.
 */
export const xProvider: SocialProvider = {
  platform: "x",
  capabilities: getPlatformCapabilities("x"),
  publish: publishToX,
  searchMentions: searchXMentions,
  replyToMention: replyToXMention,
  readOwnMentions: readXOwnMentions,
  readPostMetrics: readXPostMetrics,
  readAccountMetrics: readXAccountMetrics,
};
