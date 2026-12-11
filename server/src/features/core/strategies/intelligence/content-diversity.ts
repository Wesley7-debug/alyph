import type {
  BrandIntelligenceProfile,
  StrategyQualityIssue,
  StrategyQualityReport,
} from "@alyph/shared";
import type { AiStrategyOutput } from "./intelligence.types";
import type { BusinessContext } from "./intelligence.types";

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "this", "that", "your", "you", "our",
  "are", "was", "were", "into", "about", "how", "why", "what", "when", "where",
  "who", "will", "can", "just", "not", "but", "all", "any", "has", "have", "had",
  "its", "it's", "they", "their", "them", "than", "then", "too", "very", "more",
  "most", "some", "such", "only", "also", "been", "being", "does", "did", "doing",
  "would", "could", "should", "there", "here", "which", "while", "because",
]);

const GENERIC_PATTERNS = [
  "in today's fast-paced",
  "in today's world",
  "game-changer",
  "game changer",
  "unlock your potential",
  "unlock the power",
  "isn't just about",
  "is not just about",
  "here's why",
  "here is why",
  "the key is",
  "let that sink in",
  "what if i told you",
  "we're thrilled to announce",
  "we are thrilled to announce",
  "excited to share",
  "dive into",
  "level up",
  "leverage",
  "synergy",
  "at the end of the day",
  "food for thought",
  "take your business to the next level",
  "revolutionize",
  "seamlessly",
  "elevate your",
  "empower",
];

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
];

export function tokensOf(value: string): Set<string> {
  return new Set(
    value
      .toLocaleLowerCase()
      .split(/[^\p{L}\p{N}]+/gu)
      .filter((token) => token.length > 2 && !STOP_WORDS.has(token)),
  );
}

export function similarity(left: string, right: string): number {
  const a = tokensOf(left);
  const b = tokensOf(right);

  if (a.size === 0 || b.size === 0) return 0;

  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap += 1;

  return overlap / Math.min(a.size, b.size);
}

/** Returns the first recycled AI phrasing found in the text, if any. */
export function genericPhrasingOf(value: string): string | null {
  const text = value.toLocaleLowerCase();
  return GENERIC_PATTERNS.find((pattern) => text.includes(pattern)) ?? null;
}

function containsBannedTopic(
  text: string,
  intelligence: BrandIntelligenceProfile | null,
): string | null {
  if (!intelligence) return null;

  const normalized = text.toLocaleLowerCase();

  for (const topic of intelligence.topics.never) {
    const needle = topic.trim().toLocaleLowerCase();
    if (needle.length >= 4 && normalized.includes(needle)) return topic;
  }

  return null;
}

export interface StrategyEvaluationOptions {
  context: BusinessContext;
  postsPerWeek: number;
}

/**
 * Deterministic editorial gate. It cannot judge taste, but it reliably catches
 * the failure modes that made earlier plans repetitive: duplicate ideas,
 * recycled copy, generic AI phrasing, uninvented claims, forced questions and
 * a plan that is really one idea with five headlines.
 */
export function evaluateStrategyPlan(
  plan: AiStrategyOutput,
  options: StrategyEvaluationOptions,
): StrategyQualityReport {
  const issues: StrategyQualityIssue[] = [];
  const { context } = options;
  const intelligence = context.brandIntelligence;
  let maxTopicSimilarity = 0;

  if (plan.slots.length === 0) {
    issues.push({
      code: "EMPTY_PLAN",
      slotIndex: null,
      message: "The plan contains no posts.",
      severity: "blocking",
    });
  }

  if (plan.slots.length > options.postsPerWeek) {
    issues.push({
      code: "TOO_MANY_SLOTS",
      slotIndex: null,
      message: `The plan has ${plan.slots.length} posts but the cadence is ${options.postsPerWeek}.`,
      severity: "warning",
    });
  }

  for (const [index, slot] of plan.slots.entries()) {
    const text = `${slot.topic}\n${slot.caption}`;

    for (const phrase of GENERIC_PATTERNS) {
      if (text.toLocaleLowerCase().includes(phrase)) {
        issues.push({
          code: "GENERIC_PHRASE",
          slotIndex: index,
          message: `Slot ${index + 1} uses generic phrasing: “${phrase}”.`,
          severity: "warning",
        });
      }
    }

    if (!slot.rationale.trim()) {
      issues.push({
        code: "NO_RATIONALE",
        slotIndex: index,
        message: `Slot ${index + 1} does not explain why it deserves to exist.`,
        severity: "warning",
      });
    }

    const banned = containsBannedTopic(text, intelligence);
    if (banned) {
      issues.push({
        code: "BANNED_TOPIC",
        slotIndex: index,
        message: `Slot ${index + 1} touches a topic the brand never discusses: ${banned}.`,
        severity: "blocking",
      });
    }

    if (
      slot.evidenceRefs.length === 0 &&
      UNVERIFIED_CLAIM_PATTERNS.some((pattern) => pattern.test(slot.caption))
    ) {
      issues.push({
        code: "UNVERIFIED_CLAIM",
        slotIndex: index,
        message: `Slot ${index + 1} makes a first-hand or statistical claim without evidence.`,
        severity: "warning",
      });
    }

    if (
      (slot.formatType === "story" || slot.formatType === "lesson") &&
      slot.evidenceRefs.length === 0 &&
      /\b(i|we)\b/i.test(slot.caption)
    ) {
      issues.push({
        code: "UNSUPPORTED_STORY",
        slotIndex: index,
        message: `Slot ${index + 1} is framed as a story but is not grounded in supplied experience or evidence.`,
        severity: "warning",
      });
    }

    for (const recent of context.recentTopics) {
      const topicSimilarity = similarity(slot.topic, recent.topic);
      maxTopicSimilarity = Math.max(maxTopicSimilarity, topicSimilarity);

      if (topicSimilarity >= 0.8) {
        issues.push({
          code: "REPEATED_TOPIC",
          slotIndex: index,
          message: `Slot ${index + 1} repeats a topic already planned for the week of ${recent.weekOf}.`,
          severity: "blocking",
        });
      }

      if (
        similarity(slot.caption, recent.topic) >= 0.8 ||
        similarity(slot.topic, recent.angle) >= 0.8
      ) {
        issues.push({
          code: "RECYCLED_ANGLE",
          slotIndex: index,
          message: `Slot ${index + 1} recycles an angle from the week of ${recent.weekOf}.`,
          severity: "warning",
        });
      }
    }
  }

  for (let left = 0; left < plan.slots.length; left += 1) {
    for (let right = left + 1; right < plan.slots.length; right += 1) {
      const leftSlot = plan.slots[left]!;
      const rightSlot = plan.slots[right]!;
      const topicSimilarity = similarity(leftSlot.topic, rightSlot.topic);
      maxTopicSimilarity = Math.max(maxTopicSimilarity, topicSimilarity);

      if (topicSimilarity >= 0.85) {
        issues.push({
          code: "DUPLICATE_TOPIC",
          slotIndex: right,
          message: `Slot ${right + 1} repeats the idea in slot ${left + 1}.`,
          severity: "blocking",
        });
      }

      if (similarity(leftSlot.caption, rightSlot.caption) >= 0.9) {
        issues.push({
          code: "DUPLICATE_CAPTION",
          slotIndex: right,
          message: `Slot ${right + 1} is a rewording of slot ${left + 1}.`,
          severity: "blocking",
        });
      }
    }
  }

  const distinctFormats = new Set(plan.slots.map((slot) => slot.formatType)).size;
  const distinctPurposes = new Set(plan.slots.map((slot) => slot.purpose)).size;
  const educationalPosts = plan.slots.filter(
    (slot) =>
      slot.formatType === "educational" ||
      slot.formatType === "lesson" ||
      slot.formatType === "product_insight",
  ).length;

  if (plan.slots.length >= 4 && distinctFormats < 3) {
    issues.push({
      code: "LOW_FORMAT_DIVERSITY",
      slotIndex: null,
      message: "The week uses fewer than three distinct editorial formats.",
      severity: "blocking",
    });
  }

  if (
    plan.slots.length >= 3 &&
    educationalPosts >= Math.max(3, Math.ceil(plan.slots.length * 0.7))
  ) {
    issues.push({
      code: "EDUCATIONAL_MONOCULTURE",
      slotIndex: null,
      message:
        "Too much of the week is teaching or product explanation. Use observation, reaction, humour, story, community or opinion instead.",
      severity: "blocking",
    });
  }

  if (plan.slots.length >= 4 && distinctPurposes < 2) {
    issues.push({
      code: "SINGLE_PURPOSE",
      slotIndex: null,
      message: "Every post has the same objective.",
      severity: "warning",
    });
  }

  const questionPosts = plan.slots.filter((slot) =>
    slot.caption.trim().endsWith("?"),
  ).length;
  if (plan.slots.length >= 3 && questionPosts > plan.slots.length / 2) {
    issues.push({
      code: "QUESTION_BAIT_MIX",
      slotIndex: null,
      message: "More than half of the posts end in a question, which reads as engagement bait.",
      severity: "warning",
    });
  }

  const blocking = issues.filter((issue) => issue.severity === "blocking").length;
  const warnings = issues.length - blocking;
  const score = Math.max(0, 100 - blocking * 40 - warnings * 8);

  return {
    score,
    passed: blocking === 0 && score >= 60,
    issues,
    diversity: {
      distinctFormats,
      distinctPurposes,
      maxTopicSimilarity: Number(maxTopicSimilarity.toFixed(2)),
    },
  };
}

/** Human-readable critique appended to a regeneration prompt. */
export function critiqueText(report: StrategyQualityReport): string {
  if (report.issues.length === 0) return "";

  return [
    "The previous plan failed Alyph's editorial gate:",
    ...report.issues.map(
      (issue) =>
        `- [${issue.severity}] ${issue.slotIndex !== null ? `slot ${issue.slotIndex + 1}: ` : ""}${issue.message}`,
    ),
    "Rewrite the failing slots. Keep only ideas that are specific, defensible and grounded in the supplied evidence. Do not simply rephrase the rejected copy.",
  ].join("\n");
}
