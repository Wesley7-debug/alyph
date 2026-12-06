import type { SocialProvider } from "../../platform.types";
import { getPlatformCapabilities } from "../../platform.capabilities";
import { publishToBluesky } from "./publish";
import { searchBlueskyMentions } from "./listening";
import { replyToBlueskyMention } from "./reply";
import {
  readBlueskyAccountMetrics,
  readBlueskyOwnMentions,
  readBlueskyPostMetrics,
} from "./observation";

/**
 * Bluesky integration.
 *
 * The SDK owns OAuth, DPoP and token refresh. This provider restores the
 * encrypted session for publishing and replies, and uses the public AppView
 * for keyword search and observation.
 */
export const blueskyProvider: SocialProvider = {
  platform: "bluesky",
  capabilities: getPlatformCapabilities("bluesky"),
  publish: publishToBluesky,
  searchMentions: searchBlueskyMentions,
  replyToMention: replyToBlueskyMention,
  readOwnMentions: readBlueskyOwnMentions,
  readPostMetrics: readBlueskyPostMetrics,
  readAccountMetrics: readBlueskyAccountMetrics,
};
