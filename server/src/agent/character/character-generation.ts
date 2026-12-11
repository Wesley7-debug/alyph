import type { Platform, SocialBehaviorType } from "@alyph/shared";
import {
  PLATFORMS,
  SOCIAL_BEHAVIOR_TYPES,
} from "@alyph/shared";
import { asRecord, extractJsonObject } from "../../integrations/ai/ai.structured";
import type {
  AiCharacterCandidate,
  AiCharacterOutput,
  CharacterCandidateSeed,
  CharacterContext,
  CharacterMemoryWrite,
} from "./character.types";

const MAX_CANDIDATES = 2;
const MAX_MEMORY_WRITES = 3;
const AI_MEMORY_KINDS = new Set([
  "opinion",
  "joke",
  "narrative",
  "relationship",
  "theme",
  "habit",
]);

function clean(value: unknown, limit: number): string {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, limit)
    : "";
}

function clamp(value: unknown, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : fallback;
}

function isBehavior(value: string): value is SocialBehaviorType {
  return SOCIAL_BEHAVIOR_TYPES.includes(value as SocialBehaviorType);
}

function isPlatform(value: string): value is Platform {
  return PLATFORMS.includes(value as Platform);
}

function memoryWrites(value: unknown): CharacterMemoryWrite[] {
  if (!Array.isArray(value)) return [];

  const writes: CharacterMemoryWrite[] = [];
  for (const entry of value.slice(0, MAX_MEMORY_WRITES)) {
    const item = typeof entry === "object" && entry !== null ? entry : null;
    if (!item) continue;
    const record = item as Record<string, unknown>;
    const kind = clean(record.kind, 24);
    const key = clean(record.key, 100);
    const content = clean(record.content, 500);
    if (!AI_MEMORY_KINDS.has(kind) || !key || !content) continue;
    writes.push({
      kind,
      key,
      content,
      confidence: clamp(record.confidence, 0.6),
    });
  }

  return writes;
}

function candidateJson(seed: CharacterCandidateSeed) {
  return {
    sourceKey: seed.key,
    sourceType: seed.sourceType,
    sourceId: seed.sourceId,
    title: seed.title,
    context: seed.context,
    suggestedAngle: seed.suggestedAngle,
    evidenceRefs: seed.evidenceRefs,
    platforms: seed.platformOptions,
    behaviorOptions: seed.behaviorOptions,
    relevance: seed.relevance,
    confidence: seed.confidence,
    timeliness: seed.timeliness,
  };
}

export function buildCharacterPrompt(input: {
  context: CharacterContext;
  seeds: CharacterCandidateSeed[];
}): { system: string; prompt: string } {
  const { context, seeds } = input;
  const profile = context.profile;
  const memory = context.memory.slice(0, 18).map((item) => ({
    kind: item.kind,
    content: item.content,
    confidence: item.confidence,
  }));
  const recentPosts = context.recentPosts.slice(0, 12).map((post) => ({
    platform: post.platform,
    body: post.body,
    format: post.formatType,
    topic: post.topic,
    publishedAt: post.publishedAt,
  }));
  const recentDecisions = context.recentDecisions.slice(0, 10).map((item) => ({
    decision: item.decision,
    behavior: item.behaviorType,
    topic: item.topic,
    angle: item.angle,
    createdAt: item.createdAt,
  }));

  const system = [
    `You are the continuing social character for ${context.brand.name}. You are not a content calendar and you do not owe the internet a post.`,
    "Your first duty is to decide whether there is a real, specific reason for this character to speak now.",
    "Stay recognisably the same person: reuse established positions, themes, humour and narratives, but never repeat a previous sentence or angle.",
    "A conversation is not a prompt for a compliment. Add substance, a useful correction, a concrete observation or a genuine question, or stay out.",
    "Never invent facts, customer stories, personal memories, statistics, quotes, awards or results.",
    "Never use engagement bait, generic motivational lines, AI hooks or hashtag stuffing.",
    "Prefer a specific observation over a lesson. Prefer a real reaction over a broadcast. Prefer silence over filler.",
    "Return JSON only. No markdown.",
  ].join("\n");

  const prompt = [
    `CURRENT TIME: ${context.generatedAt} (${context.timezone})`,
    "",
    `BRAND: ${context.brand.name}`,
    context.brand.summary || context.brand.description,
    context.brand.audience ? `AUDIENCE: ${context.brand.audience}` : "",
    context.brand.pillars.length
      ? `PILLARS: ${context.brand.pillars.join(", ")}`
      : "",
    profile
      ? [
          `VOICE: ${profile.voice.signature}`,
          `RHYTHM: ${profile.voice.rhythm}`,
          `BELIEFS: ${(profile.beliefs ?? []).join("; ")}`,
          `DISAGREEMENTS: ${(profile.disagreements ?? []).join("; ")}`,
          `HUMOUR: ${profile.humor?.style ?? ""}`,
          `NATURAL TOPICS: ${(profile.topics?.natural ?? []).join(", ")}`,
          `NEVER: ${(profile.topics?.never ?? []).join(", ")}`,
          `CONTENT BOUNDARIES: ${(profile.contentBoundaries ?? []).join("; ")}`,
        ]
          .filter(Boolean)
          .join("\n")
      : "",
    context.antiPatterns.length
      ? `ANTI-PATTERNS: ${context.antiPatterns.slice(0, 12).join("; ")}`
      : "",
    "",
    `CHARACTER MEMORY:\n${JSON.stringify(memory)}`,
    `RECENT BEHAVIOUR:\n${JSON.stringify(recentDecisions)}`,
    `RECENT POSTS:\n${JSON.stringify(recentPosts)}`,
    "",
    `CANDIDATE SIGNALS:\n${JSON.stringify(seeds.slice(0, 10).map(candidateJson))}`,
    "",
    "TASK:",
    `Choose AT MOST ${MAX_CANDIDATES} candidates worth acting on. If none deserve to exist, return an empty candidates array and explain why in decisionNote.`,
    "For each chosen candidate, write one platform-native post. Use only the evidenceRefs supplied by that candidate. The whyNow field must name the concrete trigger, not the weekday.",
    "Rotate the behaviour type. Do not choose educational or promotional if recent behaviour is already dominated by it.",
    "For sourceType=conversation, the post must acknowledge the actual point in the conversation without quoting it wholesale.",
    "For sourceType=memory, only continue it if the supplied context contains a concrete new trigger; otherwise skip it.",
    "You may add up to 3 memoryWrites only for genuinely new, durable opinions, running jokes, narratives or relationships. Do not write facts.",
    "",
    "OUTPUT SHAPE:",
    JSON.stringify({
      decisionNote: "why you acted or stayed quiet",
      candidates: [
        {
          sourceKey: "exact sourceKey from candidate",
          behaviorType: "observation|opinion|humor|question|reaction|update|story|community|educational|promotional",
          platform: "x|bluesky|linkedin",
          topic: "short topic",
          angle: "specific angle",
          caption: "publishable copy",
          whyNow: "concrete trigger",
          rationale: "why this character should say it",
          evidenceRefs: ["exact ref from the candidate"],
          confidence: 0.0,
          risk: "low|medium|high",
          memoryWrites: [
            {
              kind: "opinion|joke|narrative|relationship|theme|habit",
              key: "stable-key",
              content: "durable memory, not copy",
              confidence: 0.0,
            },
          ],
        },
      ],
    }),
  ]
    .filter(Boolean)
    .join("\n");

  return { system, prompt };
}

export function parseCharacterOutput(
  text: string,
  seeds: CharacterCandidateSeed[],
): AiCharacterOutput {
  const root = asRecord(extractJsonObject(text), "Character output");
  const rawCandidates = root.candidates;

  if (!Array.isArray(rawCandidates)) {
    throw new Error("candidates must be an array.");
  }

  const byKey = new Map(seeds.map((seed) => [seed.key, seed]));
  const candidates: AiCharacterCandidate[] = [];

  for (const raw of rawCandidates.slice(0, MAX_CANDIDATES)) {
    const item = typeof raw === "object" && raw !== null ? raw : null;
    if (!item) continue;
    const record = item as Record<string, unknown>;
    const sourceKey = clean(record.sourceKey, 160);
    const seed = byKey.get(sourceKey);
    if (!seed) continue;

    const behaviorType = clean(record.behaviorType, 32);
    if (!isBehavior(behaviorType)) continue;
    if (!seed.behaviorOptions.includes(behaviorType)) continue;

    const platform = clean(record.platform, 24);
    if (!isPlatform(platform)) continue;
    if (!seed.platformOptions.includes(platform)) continue;

    const caption = clean(record.caption, 3200);
    const topic = clean(record.topic, 180);
    const angle = clean(record.angle, 300);
    const whyNow = clean(record.whyNow, 300);
    if (!caption || !topic || !whyNow) continue;

    const allowedRefs = new Set(seed.evidenceRefs);
    const evidenceRefs = Array.isArray(record.evidenceRefs)
      ? [
          ...new Set(
            record.evidenceRefs
              .filter((ref): ref is string => typeof ref === "string")
              .map((ref) => ref.trim())
              .filter((ref) => allowedRefs.has(ref)),
          ),
        ]
      : [];

    candidates.push({
      behaviorType,
      platform,
      topic,
      angle,
      caption,
      whyNow,
      rationale: clean(record.rationale, 400),
      evidenceRefs,
      sourceKey,
      confidence: clamp(record.confidence, seed.confidence),
      risk:
        record.risk === "high"
          ? "high"
          : record.risk === "medium"
            ? "medium"
            : "low",
      memoryWrites: memoryWrites(record.memoryWrites),
    });
  }

  return {
    decisionNote: clean(root.decisionNote, 500),
    candidates,
  };
}
