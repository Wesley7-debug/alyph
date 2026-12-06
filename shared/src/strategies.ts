import type { ContentAsset } from "./content";
import type { Platform } from "./platforms";

/* ------------------------------------------------------------------ */
/* Weekly strategies                                                   */
/* ------------------------------------------------------------------ */

export const STRATEGY_STATUSES = [
  "PROPOSED",
  "APPROVED",
  "PLANNED",
  "COMPLETED",
  "ARCHIVED",
] as const;

export type StrategyStatus = (typeof STRATEGY_STATUSES)[number];

export const STRATEGY_SLOT_STATUSES = [
  "PLANNED",
  "READY",
  "PUBLISHED",
  "SKIPPED",
] as const;

export type StrategySlotStatus = (typeof STRATEGY_SLOT_STATUSES)[number];

export const STRATEGY_FORMATS = ["text", "single-image", "multi-image"] as const;

export type StrategyFormat = (typeof STRATEGY_FORMATS)[number];

export interface StrategySlotMedia {
  assetId: string;
  position: number;
  asset: ContentAsset;
}

export interface StrategySlot {
  id: string;
  dayOfWeek: number;
  scheduledTime: string;
  platform: Platform;
  pillar: string;
  objective: string;
  topic: string;
  angle: string;
  format: StrategyFormat;
  caption: string;
  hashtags: string[];
  mediaIntent: "none" | "image";
  status: StrategySlotStatus;
  planningNote: string | null;
  postId: string | null;
  media: StrategySlotMedia[];
}

/** One AI-generated week of content intent for the user's brand. */
export interface WeeklyStrategy {
  id: string;
  brandId: string;
  weekOf: string;
  timezone: string;
  summary: string;
  status: StrategyStatus;
  objectives: string[];
  pillars: string[];
  platforms: Platform[];
  recommendedFrequency: number;
  focus: string | null;
  aiProvider: string | null;
  aiModel: string | null;
  approvedAt: string | null;
  plannedAt: string | null;
  slots: StrategySlot[];
  createdAt: string;
  updatedAt: string;
}

export interface GenerateStrategyInput {
  /** Monday (or the user's week start) in `YYYY-MM-DD` form. */
  weekOf?: string;
  /** Optional brief that steers this week's plan. */
  focus?: string;
  platforms?: Platform[];
  /** Target number of planned slots. Defaults to 5. */
  postsPerWeek?: number;
  /** Replace an existing proposed or approved strategy for the same week. */
  regenerate?: boolean;
}

export interface StrategyFilters {
  weekOf?: string;
  status?: StrategyStatus;
  limit?: number;
}

export interface StrategyPlanningResult {
  created: number;
  scheduled: number;
  drafts: number;
  skipped: number;
  warnings: string[];
}

export interface ApproveStrategyResponse {
  strategy: WeeklyStrategy;
  planning: StrategyPlanningResult;
}
