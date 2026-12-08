import type {
  Platform,
  StrategyFormat,
  StrategySlotStatus,
  StrategyStatus,
} from "@alyph/shared";

export const STRATEGY_STATUS_LABELS: Record<StrategyStatus, string> = {
  PROPOSED: "Needs approval",
  APPROVED: "Approved",
  PLANNED: "Posts created",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};

export const STRATEGY_STATUS_STYLES: Record<StrategyStatus, string> = {
  PROPOSED: "border-amber-200 bg-amber-50 text-amber-700",
  APPROVED: "border-brand-200 bg-brand-50 text-brand-700",
  PLANNED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  COMPLETED: "border-cream-300 bg-cream-100 text-ink-950/60",
  ARCHIVED: "border-slate-200 bg-slate-50 text-slate-500",
};

export const SLOT_STATUS_LABELS: Record<StrategySlotStatus, string> = {
  PLANNED: "Planned",
  READY: "Post created",
  PUBLISHED: "Published",
  SKIPPED: "Skipped",
};

export const SLOT_STATUS_STYLES: Record<StrategySlotStatus, string> = {
  PLANNED: "border-cream-300 bg-cream-100 text-ink-950/55",
  READY: "border-brand-200 bg-brand-50 text-brand-700",
  PUBLISHED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  SKIPPED: "border-red-200 bg-red-50 text-red-700",
};

export const FORMAT_LABELS: Record<StrategyFormat, string> = {
  text: "Text only",
  "single-image": "Single image",
  "multi-image": "Multi-image",
};

export const PLATFORM_LABELS: Record<Platform, string> = {
  x: "X",
  bluesky: "Bluesky",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
};

export const DAY_LABELS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export function platformLabel(platform: Platform): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

export function dayLabel(dayOfWeek: number): string {
  return DAY_LABELS[dayOfWeek - 1] ?? `Day ${dayOfWeek}`;
}

export function weekLabel(weekOf: string): string {
  const date = new Date(`${weekOf}T12:00:00.000Z`);

  if (Number.isNaN(date.getTime())) return weekOf;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function strategyErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}
