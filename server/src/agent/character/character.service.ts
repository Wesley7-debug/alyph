import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { CharacterDecision as PrismaCharacterDecision } from "@prisma/client";
import type {
  CharacterDecision as SharedCharacterDecision,
  CharacterStatus,
  Platform,
  SocialBehaviorType,
} from "@alyph/shared";
import { SOCIAL_BEHAVIOR_TYPES } from "@alyph/shared";
import { env } from "../../config/env";
import { prisma } from "../../infrastructure/database/prisma";
import { logger } from "../../infrastructure/logging/logger";
import { generateStructured } from "../../integrations/ai/ai.structured";
import { createPost, schedulePost } from "../../features/posts/posts.service";
import { getOrCreateAgentPolicy } from "../agent.policy";
import { loadCharacterContext } from "./character-context.service";
import {
  chooseBestCharacterEvaluation,
  evaluateCharacterCandidate,
} from "./character-decision";
import {
  buildCharacterPrompt,
  parseCharacterOutput,
} from "./character-generation";
import {
  loadCharacterMemory,
  rememberBehavior,
  rememberCharacterMemories,
} from "./character-memory.service";
import { discoverCharacterCandidates } from "./character-opportunities";
import type {
  CharacterCandidateSeed,
  CharacterContext,
  CharacterEvaluation,
} from "./character.types";

const log = logger.child({ module: "character-engine" });
const DECISION_BUCKET_MS = 12 * 60 * 60_000;

export interface CharacterCycleSummary {
  considered: number;
  generated: number;
  decision: "ACT" | "RECOMMEND" | "WAIT";
  behaviorType: SocialBehaviorType;
  score: number;
  postId: string | null;
  scheduled: boolean;
  rationale: string;
  skipped: boolean;
}

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function bucket(now: Date): number {
  return Math.floor(now.getTime() / DECISION_BUCKET_MS);
}

function inQuietHours(context: CharacterContext, now: Date): boolean {
  const start = context.policy.quietHoursStart;
  const end = context.policy.quietHoursEnd;
  if (!start || !end) return false;

  try {
    const local = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: context.timezone,
    }).format(now);
    return start <= end
      ? local >= start && local < end
      : local >= start || local < end;
  } catch {
    return false;
  }
}

function canAutoPublish(context: CharacterContext, now: Date): boolean {
  return (
    env.AGENT_RUNTIME_ENABLED &&
    !env.AGENT_DRY_RUN &&
    context.policy.mode === "autopilot" &&
    context.brand.autonomyMode === "autopilot" &&
    context.policy.allowedActions.includes("post") &&
    !inQuietHours(context, now)
  );
}

async function recordDecision(input: {
  userId: string;
  brandId: string;
  context: CharacterContext;
  evaluation: CharacterEvaluation | null;
  finalDecision: "ACT" | "RECOMMEND" | "WAIT";
  rationale: string;
  now: Date;
  seed?: CharacterCandidateSeed | null;
  payload?: Record<string, unknown>;
}): Promise<PrismaCharacterDecision | null> {
  const evaluation = input.evaluation;
  const fingerprint =
    evaluation?.fingerprint ??
    shortHash(
      [
        input.brandId,
        "wait",
        input.seed?.key ?? "no-candidate",
        bucket(input.now),
      ].join("|"),
    );
  const behaviorType = evaluation?.behaviorType ?? "observation";

  try {
    return await prisma.characterDecision.create({
      data: {
        userId: input.userId,
        brandId: input.brandId,
        decision: input.finalDecision,
        behaviorType,
        sourceType: evaluation?.sourceType ?? input.seed?.sourceType ?? "memory",
        sourceId: evaluation?.sourceId ?? input.seed?.sourceId ?? null,
        platform: evaluation?.platform ?? null,
        title: evaluation?.title ?? input.seed?.title ?? "",
        topic: evaluation?.topic ?? "",
        angle: evaluation?.angle ?? "",
        score: evaluation?.score ?? 0,
        relevance: evaluation?.relevance ?? 0,
        novelty: evaluation?.novelty ?? 0,
        timeliness: evaluation?.timeliness ?? 0,
        continuity: evaluation?.continuity ?? 0,
        risk: evaluation?.risk ?? "low",
        confidence: evaluation?.confidence ?? 0.5,
        rationale: input.rationale.slice(0, 2000),
        payload: {
          draft: evaluation
            ? {
                behaviorType: evaluation.behaviorType,
                platform: evaluation.platform,
                topic: evaluation.topic,
                angle: evaluation.angle,
                caption: evaluation.caption,
                evidenceRefs: evaluation.evidenceRefs,
              }
            : null,
          reasons: evaluation?.reasons ?? [],
          ...input.payload,
        } as Prisma.InputJsonValue,
        fingerprint,
      },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return null;
    }
    throw error;
  }
}

async function createCharacterPost(input: {
  userId: string;
  brandId: string;
  context: CharacterContext;
  evaluation: CharacterEvaluation;
  accountIds: Map<Platform, string>;
  autoPublish: boolean;
  now: Date;
}): Promise<{ postId: string; scheduled: boolean } | null> {
  const accountId = input.accountIds.get(input.evaluation.platform);
  if (!accountId) return null;

  const post = await createPost(input.userId, {
    brandId: input.brandId,
    body: input.evaluation.caption,
    publications: [{ socialAccountId: accountId }],
  });

  if (!input.autoPublish) {
    return { postId: post.id, scheduled: false };
  }

  const scheduledFor = new Date(input.now.getTime() + 15 * 60_000);
  try {
    await schedulePost(input.userId, post.id, {
      scheduledFor: scheduledFor.toISOString(),
      timezone: input.context.timezone,
    });
    return { postId: post.id, scheduled: true };
  } catch (error) {
    log.warn("Character post was kept as a draft because scheduling failed", {
      brandId: input.brandId,
      postId: post.id,
      error: error instanceof Error ? error.message : error,
    });
    return { postId: post.id, scheduled: false };
  }
}

function decisionRationale(evaluation: CharacterEvaluation): string {
  const reasons = evaluation.reasons.slice(0, 4).join(" ");
  return [
    evaluation.risk === "low"
      ? "Take the opportunity."
      : "Proceed carefully; risk is not low.",
    `Score ${evaluation.score.toFixed(2)} (relevance ${evaluation.relevance.toFixed(2)}, novelty ${evaluation.novelty.toFixed(2)}, timeliness ${evaluation.timeliness.toFixed(2)}, continuity ${evaluation.continuity.toFixed(2)}).`,
    reasons,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * One character cycle. It can produce a scheduled post, a reviewable draft or
 * an explicit decision to stay quiet. At most one piece of content is created
 * per cycle, and daily cadence is enforced inside the deterministic gate.
 */
export async function runCharacterCycle(
  userId: string,
  brandId: string,
  now = new Date(),
): Promise<CharacterCycleSummary> {
  const loaded = await loadCharacterContext(userId, brandId, now);
  const { context, accountIds } = loaded;
  const seeds = discoverCharacterCandidates(context, now);

  if (seeds.length === 0) {
    const rationale =
      "No evidence-backed opportunity, live conversation or durable character thought justified speaking today. Staying quiet is the correct outcome.";
    await recordDecision({
      userId,
      brandId,
      context,
      evaluation: null,
      finalDecision: "WAIT",
      rationale,
      now,
    });

    return {
      considered: 0,
      generated: 0,
      decision: "WAIT",
      behaviorType: "observation",
      score: 0,
      postId: null,
      scheduled: false,
      rationale,
      skipped: true,
    };
  }

  let output: ReturnType<typeof parseCharacterOutput>;
  let provider = "unavailable";
  let model = "unavailable";

  try {
    const prompt = buildCharacterPrompt({ context, seeds });
    const generated = await generateStructured({
      input: {
        task: "character-cycle",
        brandId,
        userId,
        system: prompt.system,
        prompt: prompt.prompt,
        json: true,
        temperature: 0.7,
        maxTokens: 1800,
        metadata: { feature: "character-cycle", seeds: seeds.length },
      },
      parse: (text) => parseCharacterOutput(text, seeds),
    });
    output = generated.data;
    provider = generated.result.provider;
    model = generated.result.model;
  } catch (error) {
    const rationale =
      "The character editor could not produce a reliable, evidence-backed draft. Alyph did not publish filler or invent a reason to speak.";
    await recordDecision({
      userId,
      brandId,
      context,
      evaluation: null,
      finalDecision: "WAIT",
      rationale,
      now,
      payload: {
        error: error instanceof Error ? error.message : "unknown error",
        provider,
        model,
      },
    });

    log.warn("Character cycle produced no usable draft", {
      brandId,
      error: error instanceof Error ? error.message : error,
    });

    return {
      considered: seeds.length,
      generated: 0,
      decision: "WAIT",
      behaviorType: "observation",
      score: 0,
      postId: null,
      scheduled: false,
      rationale,
      skipped: true,
    };
  }

  const byKey = new Map(seeds.map((seed) => [seed.key, seed]));
  const evaluations = output.candidates
    .map((candidate) => {
      const seed = byKey.get(candidate.sourceKey);
      if (!seed) return null;
      return evaluateCharacterCandidate({ context, candidate, seed });
    })
    .filter((evaluation): evaluation is CharacterEvaluation => evaluation !== null);

  const actionable = evaluations.filter(
    (evaluation) => evaluation.recommendation !== "WAIT",
  );
  const chosen =
    chooseBestCharacterEvaluation(actionable) ??
    chooseBestCharacterEvaluation(evaluations);

  if (!chosen) {
    const rationale =
      output.decisionNote ||
      "The proposed ideas were too weak, repetitive or unsupported. The character stayed quiet.";
    await recordDecision({
      userId,
      brandId,
      context,
      evaluation: null,
      finalDecision: "WAIT",
      rationale,
      now,
      payload: { provider, model, generated: output.candidates.length },
    });

    return {
      considered: seeds.length,
      generated: output.candidates.length,
      decision: "WAIT",
      behaviorType: "observation",
      score: 0,
      postId: null,
      scheduled: false,
      rationale,
      skipped: true,
    };
  }

  const seed = seeds.find(
    (item) =>
      item.sourceType === chosen.sourceType && item.sourceId === chosen.sourceId,
  );
  const autoPublish =
    chosen.recommendation === "ACT" && canAutoPublish(context, now);
  const finalDecision: "ACT" | "RECOMMEND" | "WAIT" =
    chosen.recommendation === "WAIT"
      ? "WAIT"
      : chosen.recommendation === "ACT" && autoPublish
        ? "ACT"
        : "RECOMMEND";
  const rationale =
    chosen.recommendation === "WAIT"
      ? `Stayed quiet. ${decisionRationale(chosen)}`
      : finalDecision === "ACT"
        ? `Acting now. ${decisionRationale(chosen)}`
        : `Prepared for review rather than publishing automatically. ${decisionRationale(chosen)}`;

  const decision = await recordDecision({
    userId,
    brandId,
    context,
    evaluation: chosen,
    finalDecision,
    rationale,
    now,
    seed: seed ?? null,
    payload: { provider, model, decisionNote: output.decisionNote },
  });

  if (!decision) {
    return {
      considered: seeds.length,
      generated: output.candidates.length,
      decision: finalDecision,
      behaviorType: chosen.behaviorType,
      score: chosen.score,
      postId: null,
      scheduled: false,
      rationale: "This exact decision was already recorded in the current window.",
      skipped: true,
    };
  }

  if (finalDecision === "WAIT") {
    return {
      considered: seeds.length,
      generated: output.candidates.length,
      decision: "WAIT",
      behaviorType: chosen.behaviorType,
      score: chosen.score,
      postId: null,
      scheduled: false,
      rationale,
      skipped: true,
    };
  }

  let post: { postId: string; scheduled: boolean } | null = null;
  const mayCreateDraft =
    finalDecision === "ACT" || context.policy.mode !== "shadow";
  let effectiveDecision = finalDecision;

  if (mayCreateDraft) {
    try {
      post = await createCharacterPost({
        userId,
        brandId,
        context,
        evaluation: chosen,
        accountIds,
        autoPublish: finalDecision === "ACT",
        now,
      });
      if (finalDecision === "ACT" && post && !post.scheduled) {
        effectiveDecision = "RECOMMEND";
      }
    } catch (error) {
      log.error("Character content could not be created", {
        brandId,
        decisionId: decision.id,
        error: error instanceof Error ? error.message : error,
      });
    }
  }

  if (post) {
    await Promise.all([
      rememberBehavior({
        userId,
        brandId,
        behaviorType: chosen.behaviorType,
        topic: chosen.topic,
        angle: chosen.angle,
        platform: chosen.platform,
        postId: post.postId,
        now,
      }),
      rememberCharacterMemories({
        userId,
        brandId,
        writes: chosen.memoryWrites,
        source: "character_ai",
        now,
      }),
      prisma.characterDecision.update({
        where: { id: decision.id },
        data: {
          decision: effectiveDecision,
          payload: {
            draft: {
              behaviorType: chosen.behaviorType,
              platform: chosen.platform,
              topic: chosen.topic,
              angle: chosen.angle,
              caption: chosen.caption,
              evidenceRefs: chosen.evidenceRefs,
            },
            reasons: chosen.reasons,
            provider,
            model,
            postId: post.postId,
            scheduled: post.scheduled,
            decisionNote: output.decisionNote,
          } as Prisma.InputJsonValue,
        },
      }),
      chosen.sourceType === "opportunity" && chosen.sourceId
        ? prisma.contentOpportunity
            .updateMany({
              where: { id: chosen.sourceId, brandId, status: "OPEN" },
              data: { status: "USED" },
            })
            .catch(() => undefined)
        : Promise.resolve(),
    ]);
  } else if (finalDecision === "ACT") {
    effectiveDecision = "RECOMMEND";
    await prisma.characterDecision.update({
      where: { id: decision.id },
      data: {
        decision: "RECOMMEND",
        rationale:
          "The opportunity was strong, but the post could not be created safely. It remains a recommendation only.",
      },
    });
  }

  return {
    considered: seeds.length,
    generated: output.candidates.length,
    decision: effectiveDecision,
    behaviorType: chosen.behaviorType,
    score: chosen.score,
    postId: post?.postId ?? null,
    scheduled: post?.scheduled ?? false,
    rationale,
    skipped: false,
  };
}

function sharedDecision(
  row: PrismaCharacterDecision,
): SharedCharacterDecision {
  return {
    id: row.id,
    decision:
      row.decision === "ACT" || row.decision === "RECOMMEND"
        ? row.decision
        : "WAIT",
    behaviorType: SOCIAL_BEHAVIOR_TYPES.includes(
      row.behaviorType as SocialBehaviorType,
    )
      ? (row.behaviorType as SocialBehaviorType)
      : "observation",
    sourceType:
      row.sourceType === "opportunity" ||
      row.sourceType === "finding" ||
      row.sourceType === "conversation" ||
      row.sourceType === "continuation" ||
      row.sourceType === "memory"
        ? row.sourceType
        : "memory",
    sourceId: row.sourceId,
    platform: row.platform,
    title: row.title,
    topic: row.topic,
    angle: row.angle,
    score: row.score,
    relevance: row.relevance,
    novelty: row.novelty,
    timeliness: row.timeliness,
    continuity: row.continuity,
    risk:
      row.risk === "critical"
        ? "critical"
        : row.risk === "high"
          ? "high"
          : row.risk === "medium"
            ? "medium"
            : "low",
    confidence: row.confidence,
    rationale: row.rationale,
    payload:
      typeof row.payload === "object" &&
      row.payload !== null &&
      !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getCharacterStatus(
  userId: string,
): Promise<CharacterStatus> {
  const policy = await getOrCreateAgentPolicy(userId);
  const [memory, decisions] = await Promise.all([
    loadCharacterMemory(policy.brandId),
    prisma.characterDecision.findMany({
      where: { userId, brandId: policy.brandId },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  const mix = new Map<SocialBehaviorType, number>();
  for (const decision of decisions) {
    if (decision.decision === "WAIT") continue;
    const behavior = SOCIAL_BEHAVIOR_TYPES.includes(
      decision.behaviorType as SocialBehaviorType,
    )
      ? (decision.behaviorType as SocialBehaviorType)
      : "observation";
    mix.set(behavior, (mix.get(behavior) ?? 0) + 1);
  }

  return {
    memory,
    decisions: decisions.map(sharedDecision),
    behaviorMix: [...mix.entries()]
      .map(([behaviorType, count]) => ({ behaviorType, count }))
      .sort((left, right) => right.count - left.count),
    lastDecision: decisions[0] ? sharedDecision(decisions[0]) : null,
  };
}
