import { format, formatDistanceToNow } from "date-fns";

const PLATFORM_LABELS: Record<string, string> = {
  x: "X",
  bluesky: "Bluesky",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
};

export function platformLabel(value: string): string {
  return PLATFORM_LABELS[value] ?? value;
}

export function formatNumber(value: number | null, compact = false): string {
  if (value === null) return "—";

  return new Intl.NumberFormat("en-US", {
    notation: compact && value >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 0,
  }).format(value);
}

export function formatRate(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(2)}%`;
}

export function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? format(date, "MMM d, yyyy") : "—";
}

export function relativeTime(value: string | null): string {
  if (!value) return "Not synced yet";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Not synced yet";
  return formatDistanceToNow(date, { addSuffix: true });
}

export function postPreview(body: string): string {
  const clean = body.replace(/\s+/g, " ").trim();
  return clean.length > 120 ? `${clean.slice(0, 117).trimEnd()}…` : clean;
}
