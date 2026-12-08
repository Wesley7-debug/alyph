import type {
  EngagementAction,
  EngagementKind,
  EngagementPolicyDecision,
  EngagementStatus,
  ListeningIntent,
  ListeningPriority,
  ListeningUrgency,
  Platform,
  ReplyApprovalState,
  ReplyStatus,
} from "@alyph/shared";

export const engagementStatusLabels: Record<EngagementStatus, string> = {
  PENDING: "Needs review",
  DRAFTED: "Drafted",
  APPROVED: "Approved",
  REPLIED: "Replied",
  IGNORED: "Ignored",
};

export const engagementStatusStyles: Record<EngagementStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  DRAFTED: "border-brand-200 bg-brand-50 text-brand-700",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REPLIED: "border-brand-200 bg-brand-50 text-brand-700",
  IGNORED: "border-slate-200 bg-slate-50 text-slate-500",
};

export const engagementKindLabels: Record<EngagementKind, string> = {
  comment: "Comment",
  mention: "Mention",
  dm: "DM",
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

export const replyStatusLabels: Record<ReplyStatus, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  PUBLISHING: "Publishing / check platform",
  PUBLISHED: "Published",
  FAILED: "Failed",
  DISCARDED: "Discarded",
};

export const approvalStateLabels: Record<ReplyApprovalState, string> = {
  NOT_REQUIRED: "No approval needed",
  PENDING: "Waiting for approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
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

export function engagementTime(value: string): string {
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

export function engagementErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}
