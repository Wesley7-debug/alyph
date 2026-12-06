import type { Platform, SocialProvider } from "./platform.types";

const providers = new Map<Platform, SocialProvider>();

/** Called by a provider module once its OAuth and publish code is ready. */
export function registerSocialProvider(provider: SocialProvider): void {
  providers.set(provider.platform, provider);
}

export function getSocialProvider(platform: Platform): SocialProvider | null {
  return providers.get(platform) ?? null;
}

export function listRegisteredPlatforms(): Platform[] {
  return [...providers.keys()];
}
