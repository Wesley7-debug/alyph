import type {
  Brand,
  EngagementPolicy,
  ListeningMention,
  MentionAnalysis,
} from "@prisma/client";
import type {
  EngagementAction,
  EngagementPolicyDecision,
  ListeningIntent,
  ListeningPriority,
} from "@alyph/shared";
import { prisma } from "../../../infrastructure/database/prisma";
import { recordAudit } from "./engagement.audit.service";

export interface RecommendationDecision {
  action: EngagementAction;
  priority: ListeningPriority;
  autonomyDecision: EngagementPolicyDecision;
  requiresHuman: boolean;
  policyReason: string | null;
  rationale: string;
}

function priorityRank(priority: string): number {
  return priority === "urgent" ? 4 : priority === "high" ? 3 : priority === "medium" ? 2 : 1;
}

function urgencyRank(urgency: string): number {
  return urgency === "critical" ? 4 : urgency === "high" ? 3 : urgency === "medium" ? 2 : 1;
}

function actionFor(
  analysis: MentionAnalysis,
): EngagementAction {
  if (analysis.sensitive) return "escalate";
  switch (analysis.intent as ListeningIntent) {
    case "complaint":
      return "address_complaint";
    case "question":
      return "reply";
    case "praise":
      return "thank";
    case "purchase_interest":
      return "sales_outreach";
    case "recommendation":
      return "join_conversation";
    default:
      return analysis.relevance >= 0.55 ? "join_conversation" : "monitor";
  }
}

function priorityFor(analysis: MentionAnalysis): ListeningPriority {
  if (analysis.sensitive) return "urgent";
  if (analysis.urgency === "critical") return "urgent";
  if (analysis.urgency === "high") return "high";
  if (analysis.urgency === "medium") return "medium";
  if (
    analysis.intent === "purchase_interest" ||
    analysis.opportunityScore >= 0.8
  ) {
    return "high";
  }
  return "low";
}

export function decideRecommendation(
  analysis: MentionAnalysis,
  policy: EngagementPolicy,
  brand: Brand,
  platform: string,
): RecommendationDecision {
  const action = actionFor(analysis);
  const priority = priorityFor(analysis);
  const reasons: string[] = [];

  if (analysis.sensitive && policy.requireApprovalForSensitive) {
    reasons.push("Sensitive or legal language requires a human.");
  }
  if (
    analysis.intent === "complaint" &&
    policy.requireApprovalForComplaints
  ) {
    reasons.push("Complaints require human approval under the current policy.");
  }
  if (
    analysis.intent === "purchase_interest" &&
    policy.requireApprovalForSales
  ) {
    reasons.push("Sales outreach requires human approval under the current policy.");
  }
  if (analysis.requiresHuman) {
    reasons.push("The analysis marked this conversation as needing a human.");
  }

  if (reasons.length > 0) {
    return {
      action,
      priority,
      autonomyDecision: analysis.sensitive ? "blocked" : "approve",
      requiresHuman: true,
      policyReason: reasons.join(" "),
      rationale: `Recommended ${action.replaceAll("_", " ")}. ${reasons.join(" ")}`,
    };
  }

  const autopilot =
    policy.listeningEnabled &&
    policy.autopilotReplies &&
    policy.autoPublishEnabled &&
    brand.autonomyMode === "autopilot";

  if (!autopilot) {
    return {
      action,
      priority,
      autonomyDecision:
        "approve",
      requiresHuman: true,
      policyReason: "Autopilot replies are off for this brand.",
      rationale: `Recommended ${action.replaceAll("_", " ")}. A human should review the reply.`,
    };
  }

  if (!policy.autoPublishPlatforms.includes(platform)) {
    reasons.push("This platform is not enabled for automatic replies.");
  }
  if (!policy.autoPublishIntents.includes(analysis.intent as ListeningIntent)) {
    reasons.push("This intent is not enabled for automatic replies.");
  }
  if (analysis.relevance < policy.minRelevance) {
    reasons.push("Relevance is below the automatic reply threshold.");
  }
  if (analysis.opportunityScore < policy.minOpportunityScore) {
    reasons.push("Opportunity score is below the automatic reply threshold.");
  }
  if (action === "monitor" || action === "ignore") {
    reasons.push("No reply is recommended for this conversation.");
  }

  if (reasons.length > 0) {
    return {
      action,
      priority,
      autonomyDecision: "approve",
      requiresHuman: true,
      policyReason: reasons.join(" "),
      rationale: `Recommended ${action.replaceAll("_", " ")}. ${reasons.join(" ")}`,
    };
  }

  return {
    action,
    priority,
    autonomyDecision: "auto_publish",
    requiresHuman: false,
    policyReason: null,
    rationale: `Autopilot will ${action.replaceAll("_", " ")} in the brand voice because the policy allows it.`,
  };
}

export async function upsertRecommendation(
  userId: string,
  mention: ListeningMention,
  analysis: MentionAnalysis,
  policy: EngagementPolicy,
  brand: Brand,
): Promise<{ id: string; decision: RecommendationDecision }> {
  const decision = decideRecommendation(analysis, policy, brand, mention.platform);

  const row = await prisma.engagementRecommendation.upsert({
    where: { mentionId: mention.id },
    create: {
      userId,
      brandId: mention.brandId,
      mentionId: mention.id,
      action: decision.action,
      priority: decision.priority,
      rationale: decision.rationale,
      autonomyDecision: decision.autonomyDecision,
      requiresHuman: decision.requiresHuman,
      policyReason: decision.policyReason,
      status: "OPEN",
      source: analysis.source === "ai" ? "ai" : "rules",
      provider: analysis.provider,
      model: analysis.model,
    },
    update: {
      action: decision.action,
      priority: decision.priority,
      rationale: decision.rationale,
      autonomyDecision: decision.autonomyDecision,
      requiresHuman: decision.requiresHuman,
      policyReason: decision.policyReason,
      provider: analysis.provider,
      model: analysis.model,
    },
    select: { id: true },
  });

  await recordAudit({
    userId,
    brandId: mention.brandId,
    mentionId: mention.id,
    recommendationId: row.id,
    actorType: "ai",
    action: "recommendation.created",
    summary: decision.rationale,
    details: {
      action: decision.action,
      priority: decision.priority,
      autonomyDecision: decision.autonomyDecision,
      requiresHuman: decision.requiresHuman,
    },
  });

  return { id: row.id, decision };
}

export async function importMentionToInbox(
  userId: string,
  mention: ListeningMention,
  analysis: MentionAnalysis,
  recommendationId: string,
  decision: RecommendationDecision,
): Promise<string | null> {
  if (decision.action === "monitor" || decision.action === "ignore") {
    return null;
  }

  if (analysis.relevance < 0.45 && analysis.urgency === "low") {
    return null;
  }

  const summary =
    analysis.opportunitySummary ??
    analysis.reasoning.split(".").slice(0, 2).join(".").trim();

  const item = await prisma.engagementItem.upsert({
    where: { mentionId: mention.id },
    create: {
      userId,
      brandId: mention.brandId,
      mentionId: mention.id,
      recommendationId,
      platform: mention.platform,
      kind: "mention",
      author: mention.author,
      authorHandle: mention.authorHandle,
      message: mention.text,
      sourceUrl: mention.url,
      externalId: mention.externalId,
      matchedKeyword: mention.matchedKeyword,
      sentiment: analysis.sentiment,
      listeningStatus: mention.listeningStatus,
      sourcePublishedAt: mention.postedAt,
      inInbox: true,
      intent: analysis.intent,
      urgency: analysis.urgency,
      priority: decision.priority,
      urgencyRank: urgencyRank(analysis.urgency),
      priorityRank: priorityRank(decision.priority),
      relevance: analysis.relevance,
      requiresHuman: decision.requiresHuman,
      policyDecision: decision.autonomyDecision,
      analysisSummary: summary || null,
      autoPublishEligible: decision.autonomyDecision === "auto_publish",
      status: "PENDING",
    },
    update: {
      recommendationId,
      message: mention.text,
      sourceUrl: mention.url,
      author: mention.author,
      authorHandle: mention.authorHandle,
      sentiment: analysis.sentiment,
      intent: analysis.intent,
      urgency: analysis.urgency,
      priority: decision.priority,
      urgencyRank: urgencyRank(analysis.urgency),
      priorityRank: priorityRank(decision.priority),
      relevance: analysis.relevance,
      requiresHuman: decision.requiresHuman,
      policyDecision: decision.autonomyDecision,
      analysisSummary: summary || null,
      autoPublishEligible: decision.autonomyDecision === "auto_publish",
      inInbox: true,
    },
    select: { id: true },
  });

  await recordAudit({
    userId,
    brandId: mention.brandId,
    engagementItemId: item.id,
    mentionId: mention.id,
    recommendationId,
    actorType: "system",
    action: "engagement.imported",
    summary: "Conversation imported into the engagement inbox.",
    details: { priority: decision.priority, action: decision.action },
  });

  return item.id;
}
