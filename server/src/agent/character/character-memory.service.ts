import type { Prisma } from "@prisma/client";
import type {
  BrandIntelligenceProfile,
  CharacterMemory,
  CharacterMemoryKind,
} from "@alyph/shared";
import { CHARACTER_MEMORY_KINDS } from "@alyph/shared";
import { prisma } from "../../infrastructure/database/prisma";
import { logger } from "../../infrastructure/logging/logger";
import type { CharacterMemoryWrite } from "./character.types";

const log = logger.child({ module: "character-memory" });

const DAY_MS = 86_400_000;
const MEMORY_LIFETIME: Record<string, number> = {
  habit: 365,
  theme: 180,
  opinion: 365,
  joke: 365,
  relationship: 365,
  narrative: 365,
  conversation: 21,
  behavior: 180,
};

function isMemoryKind(value: string): value is CharacterMemoryKind {
  return CHARACTER_MEMORY_KINDS.includes(value as CharacterMemoryKind);
}

function slug(value: string): string {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function toCharacterMemory(row: {
  id: string;
  kind: string;
  key: string;
  content: string;
  metadata: Prisma.JsonValue | null;
  confidence: number;
  evidenceCount: number;
  source: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  expiresAt: Date | null;
}): CharacterMemory {
  return {
    id: row.id,
    kind: isMemoryKind(row.kind) ? row.kind : "habit",
    key: row.key,
    content: row.content,
    metadata:
      typeof row.metadata === "object" &&
      row.metadata !== null &&
      !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null,
    confidence: row.confidence,
    evidenceCount: row.evidenceCount,
    source: row.source,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
  };
}

export async function loadCharacterMemory(
  brandId: string,
  now = new Date(),
): Promise<CharacterMemory[]> {
  const rows = await prisma.characterMemory.findMany({
    where: {
      brandId,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: [{ lastSeenAt: "desc" }, { confidence: "desc" }],
    take: 80,
  });

  return rows.map(toCharacterMemory);
}

export async function deleteExpiredCharacterMemory(
  brandId: string,
  now = new Date(),
): Promise<void> {
  await prisma.characterMemory.deleteMany({
    where: { brandId, expiresAt: { lte: now } },
  });
}

/**
 * Seeds stable character facts from the durable brand profile. It uses
 * `skipDuplicates` so a changed profile can add a new belief or topic without
 * rewriting the character's history or inflating evidence counts.
 */
export async function seedCharacterMemory(input: {
  userId: string;
  brandId: string;
  profile: BrandIntelligenceProfile;
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  const profile = input.profile;
  const rows: Prisma.CharacterMemoryCreateManyInput[] = [];

  function add(
    kind: CharacterMemoryKind,
    key: string,
    content: string,
    confidence: number,
  ): void {
    const clean = content.replace(/\s+/g, " ").trim().slice(0, 700);
    if (!clean || !key) return;
    rows.push({
      userId: input.userId,
      brandId: input.brandId,
      kind,
      key: key.slice(0, 120),
      content: clean,
      confidence: clamp(confidence),
      evidenceCount: 1,
      source: "brand_profile",
      lastSeenAt: now,
      expiresAt: new Date(
        now.getTime() + (MEMORY_LIFETIME[kind] ?? 180) * DAY_MS,
      ),
    });
  }

  add(
    "habit",
    "voice-signature",
    [
      profile.voice.signature,
      profile.voice.rhythm,
      profile.voice.sentenceStyle,
      profile.voice.emojiUse,
    ]
      .filter(Boolean)
      .join(" "),
    0.7,
  );
  add(
    "habit",
    "humor",
    [profile.humor?.style, (profile.humor?.boundaries ?? []).join("; ")]
      .filter(Boolean)
      .join(" "),
    0.65,
  );

  for (const belief of profile.beliefs ?? []) {
    add("opinion", `belief:${slug(belief)}`, belief, 0.7);
  }
  for (const disagreement of profile.disagreements ?? []) {
    add("opinion", `disagreement:${slug(disagreement)}`, disagreement, 0.65);
  }
  for (const topic of profile.topics?.natural ?? []) {
    add("theme", `topic:${slug(topic)}`, topic, 0.6);
  }
  for (const difference of profile.differentiation ?? []) {
    add("narrative", `difference:${slug(difference)}`, difference, 0.65);
  }
  if (profile.summary) {
    add("narrative", "brand-summary", profile.summary, 0.7);
  }

  if (rows.length === 0) return;

  await prisma.characterMemory.createMany({
    data: rows,
    skipDuplicates: true,
  });
}

export async function rememberCharacterMemories(input: {
  userId: string;
  brandId: string;
  writes: CharacterMemoryWrite[];
  source: string;
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  const unique = new Map<string, CharacterMemoryWrite>();

  for (const write of input.writes) {
    if (!isMemoryKind(write.kind)) continue;
    const key = write.key.replace(/\s+/g, " ").trim().slice(0, 120);
    const content = write.content.replace(/\s+/g, " ").trim().slice(0, 700);
    if (!key || !content || write.confidence < 0.45) continue;
    unique.set(`${write.kind}:${key}`, {
      kind: write.kind,
      key,
      content,
      confidence: clamp(write.confidence),
    });
  }

  for (const write of unique.values()) {
    const expiresAt = new Date(
      now.getTime() + (MEMORY_LIFETIME[write.kind] ?? 180) * DAY_MS,
    );

    try {
      await prisma.characterMemory.upsert({
        where: {
          brandId_kind_key: {
            brandId: input.brandId,
            kind: write.kind,
            key: write.key,
          },
        },
        create: {
          userId: input.userId,
          brandId: input.brandId,
          kind: write.kind,
          key: write.key,
          content: write.content,
          confidence: write.confidence,
          evidenceCount: 1,
          source: input.source,
          lastSeenAt: now,
          expiresAt,
        },
        update: {
          content: write.content,
          confidence: write.confidence,
          evidenceCount: { increment: 1 },
          lastSeenAt: now,
          expiresAt,
        },
      });
    } catch (error) {
      log.warn("Character memory write failed", {
        brandId: input.brandId,
        kind: write.kind,
        error: error instanceof Error ? error.message : error,
      });
    }
  }
}

/**
 * Records what the character actually did. This is the evidence the decision
 * engine uses to rotate behaviour and to avoid telling the same story twice.
 */
export async function rememberBehavior(input: {
  userId: string;
  brandId: string;
  behaviorType: string;
  topic: string;
  angle: string;
  platform: string;
  postId: string | null;
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  const topic = input.topic.replace(/\s+/g, " ").trim().slice(0, 180);
  if (!topic) return;

  await rememberCharacterMemories({
    userId: input.userId,
    brandId: input.brandId,
    writes: [
      {
        kind: "behavior",
        key: `${input.behaviorType}:${slug(topic)}`,
        content: `${input.behaviorType} on ${input.platform}: ${topic}. Angle: ${input.angle}`,
        confidence: 0.75,
      },
      {
        kind: "theme",
        key: `topic:${slug(topic)}`,
        content: topic,
        confidence: 0.65,
      },
    ],
    source: "character_behavior",
    now,
  });
}

/**
 * Builds relationship and conversation memory from a real interaction. The
 * author sees a reply; the character remembers the person and the thread.
 */
export async function rememberConversation(input: {
  userId: string;
  brandId: string;
  platform: string;
  author: string;
  authorHandle: string | null;
  mentionText: string;
  replyText: string;
  topics: string[];
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  const personKey = `person:${input.platform}:${
    input.authorHandle ?? input.author
  }`
    .toLocaleLowerCase()
    .slice(0, 110);
  const topicText = input.topics.filter(Boolean).slice(0, 4).join(", ");
  const context = `${input.author} ${
    input.authorHandle ? `(@${input.authorHandle}) ` : ""
  }was discussing ${topicText || "the brand's space"}. Their last message: “${input.mentionText
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220)}”`;

  await rememberCharacterMemories({
    userId: input.userId,
    brandId: input.brandId,
    writes: [
      {
        kind: "relationship",
        key: personKey,
        content: `${context} We replied: “${input.replyText
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 220)}”`,
        confidence: 0.8,
      },
      {
        kind: "conversation",
        key: `${personKey}:${slug(input.mentionText).slice(0, 40)}`,
        content: context,
        confidence: 0.7,
      },
    ],
    source: "conversation",
    now,
  });
}
