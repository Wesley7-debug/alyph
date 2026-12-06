import type { Platform } from "./platforms";

/* ------------------------------------------------------------------ */
/* Content library                                                     */
/* ------------------------------------------------------------------ */

export type ContentAssetKind = "image" | "video";

/**
 * An uploaded asset. The bytes live in Neon Object Storage; the API returns a
 * short-lived signed read URL alongside the searchable metadata.
 */
export interface ContentAsset {
  id: string;
  kind: ContentAssetKind;
  url: string;
  thumbnailUrl: string | null;
  altText: string | null;
  tags: string[];
  originalName: string;
  contentType: string;
  sizeBytes: number;
  description: string | null;
  category: string | null;
  campaign: string | null;
  campaignEndsAt: string | null;
  /** Number of confirmed publications that used this asset. */
  usageCount: number;
  lastUsedAt: string | null;
  lastPlatform: Platform | null;
  createdAt: string;
  updatedAt: string;
}

/** Editable metadata for an existing asset. At least one field is required. */
export interface ContentAssetUpdateInput {
  altText?: string | null;
  tags?: string[];
  description?: string | null;
  category?: string | null;
  campaign?: string | null;
  campaignEndsAt?: string | null;
}

export interface ContentAssetFilters {
  q?: string;
  kind?: ContentAssetKind;
  campaign?: string;
  category?: string;
  limit?: number;
}
