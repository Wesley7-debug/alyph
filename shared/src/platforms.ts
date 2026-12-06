/* ------------------------------------------------------------------ */
/* Platforms                                                           */
/* ------------------------------------------------------------------ */

/**
 * Platforms Alyph knows about. X and Bluesky ship first; the rest
 * are reserved so the data model and UI do not need a migration to add them.
 */
export const PLATFORMS = [
  "x",
  "bluesky",
  "linkedin",
  "instagram",
  "tiktok",
  "youtube",
  "threads",
] as const;

export type Platform = (typeof PLATFORMS)[number];

export type InitialPlatform = Extract<Platform, "x" | "bluesky" | "linkedin">;
