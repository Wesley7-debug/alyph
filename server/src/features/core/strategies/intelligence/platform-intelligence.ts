import type { Platform } from "@alyph/shared";
import { platformTextLength, splitPlatformGraphemes } from "@alyph/shared";
import type { PlatformSpec } from "./intelligence.types";

const SPECS: Partial<Record<Platform, PlatformSpec>> = {
  x: {
    platform: "x",
    label: "X",
    maxTextLength: 280,
    maxImages: 4,
    supportsVideo: false,
    publishImplemented: true,
  },
  bluesky: {
    platform: "bluesky",
    label: "Bluesky",
    maxTextLength: 300,
    maxImages: 4,
    supportsVideo: false,
    publishImplemented: true,
  },
  linkedin: {
    platform: "linkedin",
    label: "LinkedIn",
    maxTextLength: 3000,
    maxImages: 20,
    supportsVideo: false,
    publishImplemented: false,
  },
};

export function getPlatformSpec(platform: Platform): PlatformSpec | null {
  return SPECS[platform] ?? null;
}

export function supportedStrategyPlatforms(): Platform[] {
  return Object.keys(SPECS) as Platform[];
}

export function maxImagesForPlatform(platform: Platform): number {
  return Math.min(4, getPlatformSpec(platform)?.maxImages ?? 0);
}

/**
 * Deterministic safety net for AI copy. Providers still enforce their own
 * limits; this keeps an over-long model response from becoming an invalid post.
 */
export function fitCaptionToPlatform(
  caption: string,
  platform: Platform,
): { text: string; truncated: boolean } {
  const limit = getPlatformSpec(platform)?.maxTextLength ?? 3000;
  const text = caption.trim();

  if (platformTextLength(text, platform) <= limit) {
    return { text, truncated: false };
  }

  const parts = text.split(/(\s+)/);
  let cut = "";

  for (const part of parts) {
    const next = `${cut}${part}`;
    if (platformTextLength(`${next.trimEnd()}…`, platform) > limit) break;
    cut = next;
  }

  if (!cut) {
    for (const grapheme of splitPlatformGraphemes(text)) {
      const next = `${cut}${grapheme}`;
      if (platformTextLength(`${next}…`, platform) > limit) break;
      cut = next;
    }
  }

  let fitted = `${cut.trimEnd()}…`;
  while (cut && platformTextLength(fitted, platform) > limit) {
    const chunks = splitPlatformGraphemes(cut.trimEnd());
    chunks.pop();
    cut = chunks.join("");
    fitted = `${cut.trimEnd()}…`;
  }

  return { text: fitted, truncated: true };
}
