import type {
  EngagementAction,
  EngagementPolicyDecision,
  ListeningIntent,
  ListeningKeywordKind,
  ListeningMentionStatus,
  ListeningPriority,
  ListeningUrgency,
  MentionAnalysisStatus,
  Platform,
  Sentiment,
} from "@alyph/shared";

export const sentimentLabels: Record<Sentiment, string> = {
  positive: "Positive",
  neutral: "Neutral",
  negative: "Negative",
};

export const sentimentStyles: Record<Sentiment, string> = {
  positive: "border-emerald-200 bg-emerald-50 text-emerald-700",
  neutral: "border-cream-300 bg-cream-100 text-ink-950/55",
  negative: "border-red-200 bg-red-50 text-red-700",
};

export const mentionStatusLabels: Record<ListeningMentionStatus, string> = {
  NEW: "New",
  REVIEWED: "Reviewed",
  ARCHIVED: "Archived",
  IGNORED: "Ignored",
};

export const mentionStatusStyles: Record<ListeningMentionStatus, string> = {
  NEW: "border-brand-200 bg-brand-50 text-brand-700",
  REVIEWED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  ARCHIVED: "border-slate-200 bg-slate-50 text-slate-500",
  IGNORED: "border-slate-200 bg-slate-50 text-slate-400",
};

export const intentLabels: Record<ListeningIntent, string> = {
  complaint: "Complaint",
  question: "Question",
  recommendation: "Recommendation",
  praise: "Praise",
  purchase_interest: "Purchase interest",
  general_discussion: "Discussion",
};

export const urgencyLabels: Record<ListeningUrgency, string> = {
  low: "Low urgency",
  medium: "Medium urgency",
  high: "High urgency",
  critical: "Critical",
};

export const urgencyStyles: Record<ListeningUrgency, string> = {
  low: "border-slate-200 bg-slate-50 text-slate-500",
  medium: "border-amber-200 bg-amber-50 text-amber-700",
  high: "border-orange-200 bg-orange-50 text-orange-700",
  critical: "border-red-200 bg-red-50 text-red-700",
};

export const priorityLabels: Record<ListeningPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export const priorityStyles: Record<ListeningPriority, string> = {
  low: "border-slate-200 bg-slate-50 text-slate-500",
  medium: "border-brand-200 bg-brand-50 text-brand-700",
  high: "border-amber-200 bg-amber-50 text-amber-700",
  urgent: "border-red-200 bg-red-50 text-red-700",
};

export const analysisStatusLabels: Record<MentionAnalysisStatus, string> = {
  PENDING: "Analysis pending",
  ANALYZED: "Analyzed",
  FAILED: "Analysis failed",
  SKIPPED: "Skipped",
};

export const keywordKindLabels: Record<ListeningKeywordKind, string> = {
  brand: "Brand",
  product: "Product",
  service: "Service",
  campaign: "Campaign",
  hashtag: "Hashtag",
  competitor: "Competitor",
  industry: "Industry",
  other: "Other",
};

export const actionLabels: Record<EngagementAction, string> = {
  reply: "Reply",
  thank: "Thank",
  address_complaint: "Address complaint",
  join_conversation: "Join conversation",
  sales_outreach: "Sales outreach",
  escalate: "Escalate",
  monitor: "Monitor",
  ignore: "Ignore",
};

export const decisionLabels: Record<EngagementPolicyDecision, string> = {
  suggest: "Suggest only",
  approve: "Needs approval",
  auto_publish: "Autopilot",
  blocked: "Blocked for safety",
};

export const decisionStyles: Record<EngagementPolicyDecision, string> = {
  suggest: "border-cream-300 bg-cream-100 text-ink-950/55",
  approve: "border-amber-200 bg-amber-50 text-amber-700",
  auto_publish: "border-emerald-200 bg-emerald-50 text-emerald-700",
  blocked: "border-red-200 bg-red-50 text-red-700",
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

export function platformLabel(platform: Platform): string {
  return PLATFORM_LABELS[platform] ?? platform;
}

export function relativeTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60_000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function listeningErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}
