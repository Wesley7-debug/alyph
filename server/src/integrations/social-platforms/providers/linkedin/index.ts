import type { InitialPlatform } from "../../platform.types";

/**
 * LinkedIn integration shell.
 *
 * Not implemented yet. Planned:
 * - OAuth 2.0 3-legged connection for personal profiles and company pages
 * - publish (text + image/video)
 * - organisation analytics
 *
 * See `docs/social-accounts.md`. Implement `SocialProvider` here, then call
 * `registerSocialProvider`.
 */
export const linkedinPlatform: InitialPlatform = "linkedin";
