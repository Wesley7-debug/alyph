import type { Brand, ListeningMention, MentionAnalysis } from "@prisma/client";
import type {
  ListeningIntent,
  ListeningUrgency,
  Sentiment,
} from "@alyph/shared";
import {
  LISTENING_INTENTS,
  LISTENING_URGENCIES,
  SENTIMENTS,
} from "@alyph/shared";
import { env } from "../../../config/env";
import { prisma } from "../../../infrastructure/database/prisma";
import { logger } from "../../../infrastructure/logging/logger";
import { aiService } from "../../../integrations/ai/ai.service";

const log = logger.child({ module: "listening.analysis" });

const POSITIVE_WORDS = [
  "amazing",
  "awesome",
  "best",
  "brilliant",
  "excellent",
  "fantastic",
  "glad",
  "good",
  "great",
  "happy",
  "helpful",
  "impressed",
  "love",
  "lovely",
  "perfect",
  "recommend",
  "thanks",
  "thank you",
  "wonderful",
  "obsessed",
  "game changer",
];

const NEGATIVE_WORDS = [
  "angry",
  "awful",
  "bad",
  "broken",
  "cancel",
  "disappointed",
  "disappointing",
  "fail",
  "failed",
  "hate",
  "issue",
  "never again",
  "poor",
  "problem",
  "refund",
  "rude",
  "scam",
  "terrible",
  "unhappy",
  "worst",
  "not working",
  "doesn't work",
  "late",
  "ignored",
];

const COMPLAINT_WORDS = [
  ...NEGATIVE_WORDS,
  "complaint",
  "support",
  "customer service",
  "waiting",
  "still waiting",
  "no response",
];

const PURCHASE_WORDS = [
  "price",
  "pricing",
  "cost",
  "buy",
  "order",
  "shop",
  "link",
  "available",
  "availability",
  "shipping",
  "delivery",
  "discount",
  "where can i get",
  "where to buy",
  "how much",
  "sign up",
  "subscribe",
];

const SENSITIVE_WORDS = [
  "lawyer",
  "lawsuit",
  "legal action",
  "sue",
  "court",
  "police",
  "fraud",
  "scam",
  "data breach",
  "privacy",
  "discrimination",
  "harassment",
  "unsafe",
  "injury",
  "allergic",
  "medical",
  "death",
  "died",
  "threat",
  "gdpr",
];

const QUESTION_WORDS = [
  "who",
  "what",
  "when",
  "where",
  "why",
  "how",
  "can",
  "does",
  "do",
  "is",
  "are",
  "should",
  "could",
  "would",
  "anyone",
  "any idea",
];

const URGENCY_WEIGHT: Record<ListeningUrgency, number> = {
  low: 0.2,
  medium: 0.45,
  high: 0.75,
  critical: 1,
};

interface StructuredAnalysis {
  sentiment: Sentiment;
  sentimentScore: number;
  intent: ListeningIntent;
  relevance: number;
  urgency: ListeningUrgency;
  importance: number;
  opportunityScore: number;
  hasOpportunity: boolean;
  opportunitySummary: string | null;
  requiresHuman: boolean;
  sensitive: boolean;
  topics: string[];
  reasoning: string;
  source: "ai" | "heuristic";
  provider: string | null;
  model: string | null;
}

function includesAny(text: string, words: string[]): number {
  return words.reduce((count, word) => (text.includes(word) ? count + 1 : count), 0);
}

function clamp(value: unknown, min = 0, max = 1): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}

function hasAny(text: string, words: string[]): boolean {
  return words.some((word) => text.includes(word));
}

function extractTopics(text: string, keyword: string): string[] {
  const hashtags = text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  const topics = new Set<string>([keyword, ...hashtags.slice(0, 5)]);
  return [...topics].slice(0, 8);
}

export function heuristicAnalysis(
  mention: ListeningMention,
  brand: Brand,
): StructuredAnalysis {
  const text = mention.text.toLowerCase();
  const positiveHits = includesAny(text, POSITIVE_WORDS);
  const negativeHits = includesAny(text, NEGATIVE_WORDS);
  const rawScore =
    (positiveHits - negativeHits) /
    Math.max(1, positiveHits + negativeHits);
  const sentimentScore = Math.max(-1, Math.min(1, rawScore));
  const sentiment: Sentiment =
    sentimentScore > 0.15
      ? "positive"
      : sentimentScore < -0.15
        ? "negative"
        : "neutral";

  const sensitive = hasAny(text, SENSITIVE_WORDS);
  const isQuestion = text.includes("?") || hasAny(text, QUESTION_WORDS);
  const purchase = hasAny(text, PURCHASE_WORDS);
  const complaint = hasAny(text, COMPLAINT_WORDS);
  const recommendation = hasAny(text, ["recommend", "suggest", "alternative"]);
  const praise = sentiment === "positive" && !isQuestion;

  let intent: ListeningIntent = "general_discussion";
  if (sensitive || (complaint && sentiment !== "positive")) intent = "complaint";
  else if (purchase) intent = "purchase_interest";
  else if (isQuestion) intent = "question";
  else if (recommendation) intent = "recommendation";
  else if (praise) intent = "praise";

  const brandName = brand.name.toLowerCase();
  const keywordKind = mention.matchedKeywordKind;
  let relevance =
    keywordKind === "brand"
      ? 0.82
      : keywordKind === "product" || keywordKind === "service"
        ? 0.76
        : keywordKind === "campaign" || keywordKind === "hashtag"
          ? 0.7
          : keywordKind === "competitor"
            ? 0.46
            : 0.52;

  if (brandName && text.includes(brandName)) relevance += 0.08;
  if (intent === "purchase_interest") relevance += 0.08;
  if (intent === "complaint") relevance += 0.05;
  relevance = clamp(relevance);

  const engagement =
    mention.likeCount +
    mention.replyCount +
    mention.repostCount +
    mention.quoteCount +
    mention.shareCount;

  let urgency: ListeningUrgency = "low";
  if (sensitive) urgency = "critical";
  else if (intent === "complaint" && sentiment === "negative") urgency = "high";
  else if (intent === "purchase_interest" || intent === "question") urgency = "medium";
  else if (intent === "complaint") urgency = "medium";

  if (engagement >= 50 && urgency === "low") urgency = "medium";
  if (engagement >= 250 && urgency !== "critical") urgency = "high";

  const importance = clamp(
    URGENCY_WEIGHT[urgency] * 0.5 +
      relevance * 0.35 +
      Math.min(engagement / 100, 1) * 0.15,
  );
  const opportunityScore = clamp(
    intent === "purchase_interest"
      ? 0.92
      : intent === "question"
        ? 0.72
        : intent === "recommendation"
          ? 0.56
          : intent === "praise"
            ? 0.42
            : intent === "complaint"
              ? 0.32
              : 0.24,
  );
  const hasOpportunity =
    intent === "purchase_interest" ||
    (intent === "question" && relevance >= 0.6) ||
    opportunityScore >= 0.55;
  const requiresHuman =
    sensitive ||
    (intent === "complaint" && urgency === "critical") ||
    relevance < 0.4;

  return {
    sentiment,
    sentimentScore,
    intent,
    relevance,
    urgency,
    importance,
    opportunityScore,
    hasOpportunity,
    opportunitySummary: hasOpportunity
      ? intent === "purchase_interest"
        ? "The author is showing purchase interest and may need product or pricing help."
        : intent === "question"
          ? "The author asked a question the business can answer directly."
          : "The conversation is relevant enough to join or recommend the business."
      : null,
    requiresHuman,
    sensitive,
    topics: extractTopics(mention.text, mention.matchedKeyword),
    reasoning: [
      `Keyword "${mention.matchedKeyword}" (${mention.matchedKeywordKind}) matched.`,
      `Sentiment is ${sentiment}.`,
      `Intent looks like ${intent.replaceAll("_", " ")}.`,
      sensitive ? "Sensitive or legal language was detected." : "",
    ]
      .filter(Boolean)
      .join(" "),
    source: "heuristic",
    provider: null,
    model: null,
  };
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");

  if (start < 0 || end <= start) return null;

  try {
    const parsed: unknown = JSON.parse(trimmed.slice(start, end + 1));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function validateAiAnalysis(
  raw: Record<string, unknown>,
  mention: ListeningMention,
  brand: Brand,
  provider: string,
  model: string,
): StructuredAnalysis | null {
  const fallback = heuristicAnalysis(mention, brand);
  const sentiment = SENTIMENTS.includes(raw.sentiment as Sentiment)
    ? (raw.sentiment as Sentiment)
    : fallback.sentiment;
  const intent = LISTENING_INTENTS.includes(raw.intent as ListeningIntent)
    ? (raw.intent as ListeningIntent)
    : fallback.intent;
  const urgency = LISTENING_URGENCIES.includes(raw.urgency as ListeningUrgency)
    ? (raw.urgency as ListeningUrgency)
    : fallback.urgency;
  const topics = Array.isArray(raw.topics)
    ? raw.topics
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter(Boolean)
        .slice(0, 8)
    : fallback.topics;
  const sensitive = raw.sensitive === true || fallback.sensitive;
  const aiRequiresHuman = raw.requiresHuman === true;
  const relevance = clamp(raw.relevance, 0, 1);
  const hasOpportunity = raw.hasOpportunity === true;

  if (
    !SENTIMENTS.includes(raw.sentiment as Sentiment) ||
    !LISTENING_INTENTS.includes(raw.intent as ListeningIntent) ||
    !LISTENING_URGENCIES.includes(raw.urgency as ListeningUrgency)
  ) {
    return null;
  }

  return {
    sentiment,
    sentimentScore: clamp(raw.sentimentScore, -1, 1),
    intent,
    relevance,
    urgency,
    importance: clamp(raw.importance, 0, 1),
    opportunityScore: clamp(raw.opportunityScore, 0, 1),
    hasOpportunity,
    opportunitySummary:
      typeof raw.opportunitySummary === "string" && raw.opportunitySummary.trim()
        ? raw.opportunitySummary.trim().slice(0, 500)
        : fallback.opportunitySummary,
    requiresHuman:
      aiRequiresHuman ||
      sensitive ||
      (intent === "complaint" && urgency === "critical") ||
      relevance < 0.4,
    sensitive,
    topics,
    reasoning:
      typeof raw.reasoning === "string" && raw.reasoning.trim()
        ? raw.reasoning.trim().slice(0, 1000)
        : fallback.reasoning,
    source: "ai",
    provider,
    model,
  };
}

async function aiAnalysis(
  mention: ListeningMention,
  brand: Brand,
): Promise<StructuredAnalysis | null> {
  if (!env.AI_API_KEY) return null;

  try {
    const result = await aiService.generate({
      task: "mention-analysis",
      brandId: brand.id,
      metadata: {
        feature: "listening-analysis",
        mentionId: mention.id,
        platform: mention.platform,
      },
      system: [
        "You are Alyph, a careful social media analyst for one real business.",
        "Classify the conversation using only the supplied text and business context.",
        "Never invent facts. Flag legal, safety, privacy or otherwise sensitive topics for a human.",
        "Return one valid JSON object with no markdown fences.",
      ].join(" "),
      prompt: [
        "Analyse this social mention for the business.",
        "Return JSON with exactly these fields:",
        '{"sentiment":"positive|neutral|negative","sentimentScore":-1..1,"intent":"complaint|question|recommendation|praise|purchase_interest|general_discussion","relevance":0..1,"urgency":"low|medium|high|critical","importance":0..1,"opportunityScore":0..1,"hasOpportunity":boolean,"opportunitySummary":string|null,"requiresHuman":boolean,"sensitive":boolean,"topics":string[],"reasoning":string}',
        "BUSINESS:",
        JSON.stringify({
          name: brand.name,
          description: brand.description,
          industry: brand.industry,
          audience: brand.audience,
          voice: brand.voice,
          summary: brand.summary,
          offerings: brand.offerings,
          objectives: brand.objectives,
        }),
        "MENTION:",
        JSON.stringify({
          platform: mention.platform,
          author: mention.author,
          text: mention.text,
          matchedKeyword: mention.matchedKeyword,
          keywordKind: mention.matchedKeywordKind,
          metrics: {
            likes: mention.likeCount,
            replies: mention.replyCount,
            reposts: mention.repostCount,
            quotes: mention.quoteCount,
          },
        }),
      ].join("\n\n"),
    });

    const raw = parseJsonObject(result.text);
    if (!raw) return null;

    return validateAiAnalysis(
      raw,
      mention,
      brand,
      result.provider,
      result.model,
    );
  } catch (error) {
    log.warn("AI mention analysis failed; using validated heuristic", {
      mentionId: mention.id,
      error: error instanceof Error ? error.message : error,
    });
    return null;
  }
}

export async function analyzeMention(
  userId: string,
  mention: ListeningMention,
  brand: Brand,
): Promise<{ analysis: StructuredAnalysis; saved: MentionAnalysis }> {
  const analysis =
    (await aiAnalysis(mention, brand)) ?? heuristicAnalysis(mention, brand);

  const saved = await prisma.mentionAnalysis.upsert({
    where: { mentionId: mention.id },
    create: {
      mentionId: mention.id,
      userId,
      brandId: mention.brandId,
      sentiment: analysis.sentiment,
      sentimentScore: analysis.sentimentScore,
      intent: analysis.intent,
      relevance: analysis.relevance,
      urgency: analysis.urgency,
      importance: analysis.importance,
      opportunityScore: analysis.opportunityScore,
      hasOpportunity: analysis.hasOpportunity,
      opportunitySummary: analysis.opportunitySummary,
      requiresHuman: analysis.requiresHuman,
      sensitive: analysis.sensitive,
      topics: analysis.topics,
      reasoning: analysis.reasoning,
      source: analysis.source,
      provider: analysis.provider,
      model: analysis.model,
      validated: true,
    },
    update: {
      sentiment: analysis.sentiment,
      sentimentScore: analysis.sentimentScore,
      intent: analysis.intent,
      relevance: analysis.relevance,
      urgency: analysis.urgency,
      importance: analysis.importance,
      opportunityScore: analysis.opportunityScore,
      hasOpportunity: analysis.hasOpportunity,
      opportunitySummary: analysis.opportunitySummary,
      requiresHuman: analysis.requiresHuman,
      sensitive: analysis.sensitive,
      topics: analysis.topics,
      reasoning: analysis.reasoning,
      source: analysis.source,
      provider: analysis.provider,
      model: analysis.model,
      validated: true,
    },
  });

  await prisma.listeningMention.update({
    where: { id: mention.id },
    data: { analysisStatus: "ANALYZED", analysisError: null },
  });

  return { analysis, saved };
}

export async function markAnalysisFailed(
  mentionId: string,
  message: string,
): Promise<void> {
  await prisma.listeningMention.updateMany({
    where: { id: mentionId },
    data: { analysisStatus: "FAILED", analysisError: message.slice(0, 1000) },
  });
}
