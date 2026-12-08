import type {
  Platform,
  PostPublicationStatus,
  PostStatus,
} from "@alyph/shared";

const POST_STATUS_LABELS: Record<PostStatus, string> = {
  DRAFT: "Draft",
  SCHEDULED: "Scheduled",
  PUBLISHING: "Publishing",
  PUBLISHED: "Published",
  PARTIAL: "Partial",
  FAILED: "Failed",
  NEEDS_REVIEW: "Needs review",
  CANCELLED: "Cancelled",
};

const POST_STATUS_STYLES: Record<PostStatus, string> = {
  DRAFT: "border-cream-300 bg-cream-100 text-ink-950/65",
  SCHEDULED: "border-brand-200 bg-brand-50 text-brand-700",
  PUBLISHING: "border-amber-200 bg-amber-50 text-amber-700",
  PUBLISHED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PARTIAL: "border-orange-200 bg-orange-50 text-orange-700",
  FAILED: "border-red-200 bg-red-50 text-red-700",
  NEEDS_REVIEW: "border-purple-200 bg-purple-50 text-purple-700",
  CANCELLED: "border-slate-200 bg-slate-50 text-slate-500",
};

const PUBLICATION_STATUS_STYLES: Record<PostPublicationStatus, string> = {
  PENDING: "border-cream-300 bg-cream-100 text-ink-950/55",
  PUBLISHING: "border-amber-200 bg-amber-50 text-amber-700",
  PUBLISHED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-red-200 bg-red-50 text-red-700",
  NEEDS_REVIEW: "border-purple-200 bg-purple-50 text-purple-700",
  CANCELLED: "border-slate-200 bg-slate-50 text-slate-500",
};

const PLATFORM_LABELS: Record<Platform, string> = {
  x: "X",
  bluesky: "Bluesky",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
};

export function postStatusLabel(status: PostStatus): string {
  return POST_STATUS_LABELS[status];
}

export function postStatusStyle(status: PostStatus): string {
  return POST_STATUS_STYLES[status];
}

export function publicationStatusStyle(
  status: PostPublicationStatus,
): string {
  return PUBLICATION_STATUS_STYLES[status];
}

export function platformLabel(platform: Platform): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

export function isEditable(status: PostStatus): boolean {
  return status === "DRAFT" || status === "CANCELLED";
}

export function isSchedulable(status: PostStatus): boolean {
  return (
    status === "DRAFT" ||
    status === "SCHEDULED" ||
    status === "CANCELLED"
  );
}

export function isRetryable(status: PostStatus): boolean {
  return (
    status === "FAILED" ||
    status === "PARTIAL" ||
    status === "NEEDS_REVIEW"
  );
}

export function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}
