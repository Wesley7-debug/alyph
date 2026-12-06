import assert from "node:assert/strict";
import { decideRecommendation } from "../src/features/core/engagement/engagement.recommendation.service";

const brand = {
  autonomyMode: "autopilot",
} as Parameters<typeof decideRecommendation>[2];

const policy = {
  listeningEnabled: true,
  autopilotReplies: true,
  autoPublishEnabled: true,
  autoPublishPlatforms: ["x", "bluesky"],
  autoPublishIntents: ["question", "recommendation", "praise", "general_discussion"],
  minRelevance: 0.6,
  minOpportunityScore: 0.55,
  requireApprovalForSensitive: true,
  requireApprovalForComplaints: true,
  requireApprovalForSales: true,
} as Parameters<typeof decideRecommendation>[1];

const safeQuestion = {
  intent: "question",
  urgency: "low",
  sensitive: false,
  requiresHuman: false,
  relevance: 0.9,
  opportunityScore: 0.8,
} as Parameters<typeof decideRecommendation>[0];

const permitted = decideRecommendation(safeQuestion, policy, brand, "x");
assert.equal(permitted.autonomyDecision, "auto_publish");
assert.equal(permitted.requiresHuman, false);

assert.equal(
  decideRecommendation(safeQuestion, policy, brand, "linkedin").autonomyDecision,
  "approve",
  "unimplemented platforms must never receive an automatic reply",
);

assert.equal(
  decideRecommendation(
    { ...safeQuestion, intent: "purchase_interest" },
    policy,
    brand,
    "x",
  ).autonomyDecision,
  "approve",
  "sales outreach requires a human",
);

assert.equal(
  decideRecommendation(
    { ...safeQuestion, sensitive: true },
    policy,
    brand,
    "x",
  ).autonomyDecision,
  "blocked",
  "sensitive conversations must be blocked from automatic replies",
);

assert.equal(
  decideRecommendation(
    { ...safeQuestion, relevance: 0.2 },
    policy,
    brand,
    "x",
  ).autonomyDecision,
  "approve",
  "low relevance must be held for review",
);

assert.equal(
  decideRecommendation(
    safeQuestion,
    { ...policy, autoPublishEnabled: false },
    brand,
    "x",
  ).autonomyDecision,
  "approve",
  "revoked automatic publishing permission must stop execution",
);

console.log("Agent autonomy policy checks passed.");
