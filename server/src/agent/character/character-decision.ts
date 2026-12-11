import { createHash } from "node:crypto";
import type { Platform, SocialBehaviorType } from "@alyph/shared";
import { SOCIAL_BEHAVIOR_TYPES } from "@alyph/shared";
import { genericPhrasingOf, similarity } from "../../features/core/strategies/intelligence/content-diversity";
import { getPlatformSpec } from "../../features/core/strategies/intelligence/platform-intelligence";
import type {
  AiCharacterCandidate,
  CharacterCandidateSeed,
  CharacterContext,
  CharacterEvaluation,
} from "./character.types";

const UNVERIFIED_CLAIM_PATTERNS = [
  /\bwhen i\b/i,
  /\bi remember\b/i,
  /\bour client\b/i,
  /\ba customer (?:told|said)\b/i,
  /\bstudies show\b/i,
  /\bresearch shows\b/i,
  /\bdata shows\b/i,
  /\b\d+(?:\.\d+)?% of\b/i,
  /\bwe helped\b/i,
  /\bwe increased\b/i,
  /\bwe grew\b/i,
  /\bbreaking\b/i,
  /\btrending\b/i,
  /\beveryone is talking\b/i,
];

const SENSITIVE_PATTERNS = [
  /\blawsuit\b/i,
  /\blegal action\b/i,
  /\bpolice\b/i,
  /\bfraud\b/i,
  /\bdata breach\b/i,
  /\bgdpr\b/i,
  /\bmedical\b/i,
  /\bdeath\b/i,
  /\bdied\b/i,
  /\bharassment\b/i,
  /\bdiscrimination\b/i,
];

const GENERIC_ENGAGEMENT_BAIT = [
  "what do you think?",
  "let us know below",
  "drop a comment",
  "comment below",
  "agree?",
  "thoughts?",
  "who else",
  "tag someone",
  "share if you agree",
];

const BEHAVIORS = new Set<string>(SOCIAL_BEHAVIOR_TYPES);
const LOOKBACK_MS = 14 * 86_400_000;
const DAY_MS = 86_400_000;

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function normalized(value: string): string {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function timestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function behaviorCounts(
  context: CharacterContext,
  now: number,
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const decision of context.recentDecisions) {
    if (decision.decision === "WAIT") continue;
    if (now - timestamp(decision.createdAt) > LOOKBACK_MS) continue;
    counts.set(
      decision.behaviorType,
      (counts.get(decision.behaviorType) ?? 0) + 1,
    );
  }

  for (const post of context.recentPosts) {
    if (!post.formatType) continue;
    if (now - timestamp(post.publishedAt) > LOOKBACK_MS) continue;
    counts.set(post.formatType, (counts.get(post.formatType) ?? 0) + 1);
  }

  return counts;
}

function bannedTopic(
  text: string,
  context: CharacterContext,
): string | null {
  const profile = context.profile;
  if (!profile) return null;
  const needleText = text.toLocaleLowerCase();

  for (const topic of profile.topics?.never ?? []) {
    const needle = topic.trim().toLocaleLowerCase();
    if (needle.length >= 4 && needleText.includes(needle)) return topic;
  }

  for (const pattern of context.antiPatterns) {
    const needle = pattern.trim().toLocaleLowerCase();
    if (needle.length >= 8 && needleText.includes(needle)) return pattern;
  }

  return null;
}

function memoryContinuity(
  topic: string,
  angle: string,
  context: CharacterContext,
): number {
  const text = `${topic} ${angle}`;
  let best = 0;

  for (const memory of context.memory) {
    if (
      memory.kind !== "theme" &&
      memory.kind !== "opinion" &&
      memory.kind !== "joke" &&
      memory.kind !== "narrative"
    ) {
      continue;
    }

    best = Math.max(best, similarity(text, memory.content));
  }

  return clamp(best);
}

function recentTexts(context: CharacterContext): string[] {
  return [
    ...context.recentPosts.map((post) => `${post.topic ?? ""} ${post.body}`),
    ...context.recentDecisions
      .filter((decision) => decision.decision !== "WAIT")
      .map((decision) => `${decision.topic} ${decision.angle}`),
  ].filter(Boolean);
}

function sourceWasUsed(
  sourceId: string | null,
  context: CharacterContext,
  now: number,
): boolean {
  if (!sourceId) return false;

  return context.recentDecisions.some(
    (decision) =>
      decision.decision !== "WAIT" &&
      decision.sourceId === sourceId &&
      now - timestamp(decision.createdAt) < 7 * DAY_MS,
  );
}

function validEvidenceRefs(context: CharacterContext): Set<string> {
  const refs = new Set<string>();

  for (const finding of context.findings) refs.add(finding.id);
  for (const opportunity of context.opportunities) refs.add(opportunity.id);
  for (const conversation of context.conversations) {
    refs.add(`mention:${conversation.id}`);
  }
  for (const memory of context.memory) {
    refs.add(`memory:${memory.kind}:${memory.key}`);
  }

  return refs;
}

function requiredEvidenceMet(
  sourceType: CharacterCandidateSeed["sourceType"],
  refs: string[],
  sourceId: string | null,
  context: CharacterContext,
): boolean {
  if (sourceType === "opportunity" || sourceType === "finding") {
    return refs.some((ref) =>
      context.findings.some((finding) => finding.id === ref) ||
      context.opportunities.some((opportunity) => opportunity.id === ref),
    );
  }

  if (sourceType === "conversation") {
    return sourceId ? refs.includes(`mention:${sourceId}`) : refs.length > 0;
  }

  if (sourceType === "memory") {
    return refs.some((ref) => ref.startsWith("memory:"));
  }

  return refs.length > 0;
}

/**
 * Deterministic initiative gate. It is deliberately pure so the same candidate
 * can be replayed in tests without a database or an AI provider.
 *
 * The model may propose a behaviour and copy. It may not decide that the brand
 * should publish: relevance, novelty, continuity, evidence, risk, cadence and
 * diversity are evaluated here.
 */
export function evaluateCharacterCandidate(input: {
  context: CharacterContext;
  candidate: AiCharacterCandidate;
  seed: CharacterCandidateSeed;
}): CharacterEvaluation {
  const { context, candidate, seed } = input;
  const now = timestamp(context.generatedAt) || Date.now();
  const platform = candidate.platform;
  const behaviorType = BEHAVIORS.has(candidate.behaviorType)
    ? candidate.behaviorType
    : "observation";
  const reasons: string[] = [];
  const caption = candidate.caption.trim();
  const topic = candidate.topic.trim();
  const angle = candidate.angle.trim();
  const title = candidate.whyNow.trim() || topic;
  const evidenceRefs = [...new Set(candidate.evidenceRefs.filter(Boolean))];
  const allowedRefs = validEvidenceRefs(context);
  const validRefs = evidenceRefs.filter((ref) => allowedRefs.has(ref));
  const account = context.accounts.find(
    (item) => item.platform === platform && item.canPublish,
  );
  const spec = getPlatformSpec(platform);

  let risk: CharacterEvaluation["risk"] =
    candidate.risk === "high" ? "high" : candidate.risk === "medium" ? "medium" : "low";
  const riskReason = `${topic}\n${caption}`;

  if (!account) {
    reasons.push(`No connected account can publish ${platform} right now.`);
  }

  if (!caption) {
    reasons.push("There is no publishable copy.");
  }

  if (spec && caption.length > spec.maxTextLength) {
    reasons.push(`The copy exceeds the ${platform} text limit.`);
  }

  const banned = bannedTopic(riskReason, context);
  if (banned) {
    reasons.push(`The topic crosses a brand boundary: ${banned}.`);
    risk = "critical";
  }

  if (SENSITIVE_PATTERNS.some((pattern) => pattern.test(riskReason))) {
    reasons.push("The draft contains a sensitive or legal theme.");
    risk = "critical";
  }

  const unverified = UNVERIFIED_CLAIM_PATTERNS.some((pattern) =>
    pattern.test(riskReason),
  );
  if (unverified && validRefs.length === 0) {
    reasons.push("The draft makes a factual or timely claim without evidence.");
    risk = "high";
  }

  if (
    behaviorType === "promotional" &&
    !context.policy.allowedActions.includes("post")
  ) {
    reasons.push("Promotional behaviour is not enabled for this brand.");
    risk = "high";
  }

  const bait = GENERIC_ENGAGEMENT_BAIT.find((phrase) =>
    caption.toLocaleLowerCase().includes(phrase),
  );
  if (bait) {
    reasons.push(`The copy uses engagement-bait phrasing: “${bait}”.`);
    risk = "high";
  }

  const generic = genericPhrasingOf(`${topic} ${angle} ${caption}`);
  if (generic) {
    reasons.push(`The copy uses recycled AI phrasing: “${generic}”.`);
    risk = "high";
  }

  const evidenceOk = requiredEvidenceMet(
    seed.sourceType,
    validRefs,
    seed.sourceId,
    context,
  );
  if (!evidenceOk) {
    reasons.push("The candidate does not cite the evidence it was built from.");
  }

  const recent = recentTexts(context);
  const allText = `${topic} ${angle} ${caption}`;
  let maxSimilarity = 0;
  for (const text of recent) {
    maxSimilarity = Math.max(maxSimilarity, similarity(allText, text));
  }

  const novelty = clamp(1 - maxSimilarity);
  if (maxSimilarity >= 0.9) {
    reasons.push("The idea or copy is too close to something recently published.");
  } else if (maxSimilarity >= 0.78) {
    reasons.push("The angle overlaps heavily with recent work.");
  }

  const timeliness =
    seed.sourceType === "memory" ? Math.min(seed.timeliness, 0.45) : seed.timeliness;
  const continuity = clamp(
    seed.sourceType === "memory"
      ? 1
      : Math.max(0.15, memoryContinuity(topic, angle, context)),
  );

  const counts = behaviorCounts(context, now);
  const totalBehaviors = [...counts.values()].reduce(
    (sum, count) => sum + count,
    0,
  );
  const behaviorShare =
    totalBehaviors > 0 ? (counts.get(behaviorType) ?? 0) / totalBehaviors : 0;
  const lastBehavior = context.recentDecisions.find(
    (decision) => decision.decision !== "WAIT",
  )?.behaviorType;
  let diversityPenalty = 0;

  if (totalBehaviors >= 3 && behaviorShare > 0.5) {
    diversityPenalty += 0.16;
    reasons.push(
      `“${behaviorType}” already accounts for ${Math.round(behaviorShare * 100)}% of recent behaviour.`,
    );
  }

  if (lastBehavior === behaviorType) {
    diversityPenalty += 0.08;
    reasons.push("This repeats the most recent behaviour type.");
  }

  if (
    totalBehaviors >= 4 &&
    (behaviorType === "educational" || behaviorType === "promotional") &&
    behaviorShare >= 0.4
  ) {
    diversityPenalty += 0.18;
    reasons.push("The account is leaning too heavily on educational or promotional posts.");
  }

  const usedToday = context.recentDecisions.filter(
    (decision) =>
      decision.decision !== "WAIT" &&
      now - timestamp(decision.createdAt) < DAY_MS,
  ).length;
  const postedToday = context.recentPosts.filter(
    (post) => now - timestamp(post.publishedAt) < DAY_MS,
  ).length;
  let volumePenalty = 0;

  if (usedToday >= 2 || postedToday >= 2) {
    volumePenalty += 0.5;
    reasons.push("The daily cadence is already full; publishing again would be noise.");
  } else if (usedToday >= 1 || postedToday >= 1) {
    volumePenalty += 0.14;
    reasons.push("The brand has already published or acted today.");
  }

  if (sourceWasUsed(seed.sourceId, context, now)) {
    reasons.push("This source was already used in a recent decision.");
    volumePenalty += 0.35;
  }

  const relevance = clamp(
    seed.relevance * 0.55 + candidate.confidence * 0.45,
  );
  const evidenceScore =
    validRefs.length > 0 ? 1 : seed.sourceType === "memory" ? 0.45 : 0;
  const riskPenalty =
    risk === "critical" ? 0.5 : risk === "high" ? 0.22 : risk === "medium" ? 0.05 : 0;
  const freshBehaviorBonus =
    totalBehaviors >= 3 && !counts.has(behaviorType) ? 0.05 : 0;

  const score = clamp(
    relevance * 0.28 +
      novelty * 0.22 +
      timeliness * 0.18 +
      continuity * 0.12 +
      evidenceScore * 0.1 +
      candidate.confidence * 0.1 +
      freshBehaviorBonus -
      diversityPenalty -
      volumePenalty -
      riskPenalty,
  );

  let recommendation: CharacterEvaluation["recommendation"] = "WAIT";

  if (
    caption &&
    account &&
    evidenceOk &&
    !generic &&
    risk !== "high" &&
    risk !== "critical" &&
    maxSimilarity < 0.9 &&
    usedToday < 2 &&
    postedToday < 2 &&
    score >= 0.72
  ) {
    recommendation = "ACT";
  } else if (
    caption &&
    account &&
    evidenceOk &&
    !generic &&
    risk !== "critical" &&
    maxSimilarity < 0.9 &&
    usedToday < 2 &&
    postedToday < 2 &&
    score >= 0.53
  ) {
    recommendation = "RECOMMEND";
  }

  const fingerprint = shortHash(
    [
      context.brand.id,
      seed.sourceType,
      seed.sourceId ?? seed.key,
      behaviorType,
      platform,
      normalized(topic).slice(0, 80),
      Math.floor(now / (12 * 60 * 60_000)),
    ].join("|"),
  );

  return {
    recommendation,
    score: Number(score.toFixed(3)),
    relevance: Number(relevance.toFixed(3)),
    novelty: Number(novelty.toFixed(3)),
    timeliness: Number(timeliness.toFixed(3)),
    continuity: Number(continuity.toFixed(3)),
    risk,
    confidence: clamp(candidate.confidence),
    reasons:
      reasons.length > 0
        ? reasons
        : ["The candidate is relevant, distinct and grounded in current context."],
    fingerprint,
    behaviorType: behaviorType as SocialBehaviorType,
    platform: platform as Platform,
    topic,
    angle,
    caption,
    evidenceRefs: validRefs,
    sourceType: seed.sourceType,
    sourceId: seed.sourceId,
    title,
    memoryWrites: candidate.memoryWrites.slice(0, 4),
  };
}

/** Picks the strongest candidate. Ties prefer timeliness, then novelty. */
export function chooseBestCharacterEvaluation(
  evaluations: CharacterEvaluation[],
): CharacterEvaluation | null {
  return (
    [...evaluations].sort(
      (left, right) =>
        right.score - left.score ||
        right.timeliness - left.timeliness ||
        right.novelty - left.novelty,
    )[0] ?? null
  );
}
