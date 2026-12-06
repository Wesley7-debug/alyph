/* ------------------------------------------------------------------ */
/* Brands                                                              */
/* ------------------------------------------------------------------ */

/**
 * How much Alyph is allowed to do without a human. One Alyph account owns one
 * brand, so this single value governs posts, comments, replies and DMs.
 * Use `resolveBusinessAutonomy` (see `autonomy.ts`) for per-action behaviour.
 */
export type AutonomyMode = "approve" | "autopilot";

export interface Brand {
  id: string;
  name: string;
  description: string;
  industry: string | null;
  audience: string | null;
  voice: string | null;
  /** Human character and adjacent interests that make the brand feel real. */
  personality: string | null;
  autonomyMode: AutonomyMode;
  /** Products or services the business sells. */
  offerings: string[];
  /** Current business and marketing objectives. */
  objectives: string[];
  /** Distilled context Alyph feeds into every AI prompt for this brand. */
  summary: string;
  pillars: string[];
  values: string[];
  /** Brand monitoring terms used by social listening. */
  listeningKeywords: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BrandInput {
  name: string;
  description?: string;
  industry?: string | null;
  audience?: string | null;
  voice?: string | null;
  personality?: string | null;
  autonomyMode?: AutonomyMode;
  offerings?: string[];
  objectives?: string[];
  summary?: string;
  pillars?: string[];
  values?: string[];
  listeningKeywords?: string[];
}

/** Partial update for an existing brand. At least one field is required. */
export interface BrandUpdateInput {
  name?: string;
  description?: string;
  industry?: string | null;
  audience?: string | null;
  voice?: string | null;
  personality?: string | null;
  autonomyMode?: AutonomyMode;
  offerings?: string[];
  objectives?: string[];
  summary?: string;
  pillars?: string[];
  values?: string[];
  listeningKeywords?: string[];
}

/** A rough business sketch used to draft a brand profile with AI. */
export interface GenerateBrandDraftInput {
  brief: string;
}

/**
 * Structured brand draft returned by the AI. It is never saved automatically;
 * the client reviews it and submits the normal brand create/update API.
 */
export interface BrandDraft {
  name: string;
  description: string;
  industry: string | null;
  audience: string | null;
  voice: string | null;
  personality: string | null;
  offerings: string[];
  objectives: string[];
  summary: string;
  pillars: string[];
  values: string[];
}
