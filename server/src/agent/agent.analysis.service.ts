import type { Prisma } from "@prisma/client";
import type { AgentRisk } from "@alyph/shared";
import { prisma } from "../infrastructure/database/prisma";
import { logger } from "../infrastructure/logging/logger";
import { getOrCreateAgentPolicy } from "./agent.policy";
import { executeEligibleActions, type AgentExecutionSummary } from "./agent.execution.service";
import { readMetricState, readObservationSnapshots } from "./agent.state";
import { learnFromPostPerformance } from "./agent.learning.service";
import {
  AGENT_TASK_KINDS,
  type AgentAccountMetricSample,
  type AgentMetricState,
  type AgentObservationSnapshot,
  type AgentPostMetricSample,
} from "./agent.types";

const log = logger.child({ module: "agent-analysis" });
const ANALYSIS_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_OBSERVATIONS_PER_RUN = 100;
const MAX_OBSERVE_TASKS = 50;

export interface AgentAnalysisStats {
  observationsScanned: number;
  proposalsCreated: number;
  proposalsSkipped: number;
  snapshots: number;
  postsReviewedForLearning: number;
  memoriesUpdated: number;
  /** Null while execution is off: dry run, shadow mode or a manual brand. */
  execution: AgentExecutionSummary | null;
  errors: Array<{ observationKey?: string; message: string }>;
}

type Intent = "question" | "complaint" | "legal" | "praise";

interface Classification {
  intent: Intent;
  risk: AgentRisk;
  signals: string[];
  rationale: string;
}

const LEGAL_SIGNALS = [
  "lawyer",
  "lawsuit",
  "legal action",
  "sue you",
  "suing",
  "police",
  "chargeback",
  "fraud",
  "scam",
  "hacked",
  "data breach",
  "gdpr",
  "attorney",
];

const COMPLAINT_SIGNALS = [
  "refund",
  "broken",
  "not working",
  "doesn't work",
  "does not work",
  "issue",
  "problem",
  "error",
  "complaint",
  "angry",
  "upset",
  "worst",
  "terrible",
  "awful",
  "cancel",
  "urgent",
  "failed",
  "outage",
  "downtime",
  "bug",
  "crash",
  "slow",
  "disappointed",
  "unacceptable",
  "frustrated",
  "missing",
  "charged twice",
  "overcharged",
];

const QUESTION_SIGNALS = [
  "?",
  "how ",
  "what ",
  "when ",
  "where ",
  "why ",
  "can you",
  "could you",
  "do you",
  "does ",
  "is there",
  "are you",
  "any chance",
  "any update",
  "help ",
];

const PRAISE_SIGNALS = [
  "love",
  "great",
  "awesome",
  "amazing",
  "thanks",
  "thank you",
  "appreciate",
  "brilliant",
  "excellent",
  "fantastic",
  "helpful",
  "nice work",
];

const SPAM_SIGNALS = [
  "follow me",
  "check my",
  "dm me",
  "click here",
  "free giveaway",
  "crypto",
  "forex",
  "investment opportunity",
  "buy followers",
  "sub4sub",
  "f4f",
  "l4l",
  "link in bio",
];

function matchedSignals(text: string, signals: string[]): string[] {
  const lower = text.toLowerCase();
  return signals.filter((signal) => lower.includes(signal));
}

/**
 * Deterministic first-pass classification. It is intentionally conservative:
 * the agent only proposes a reply when there is a clear question, complaint or
 * legal signal. Praise and chatter are left alone so the brand does not emit
 * generic "thanks for sharing" replies.
 */
function classify(observation: AgentObservationSnapshot): Classification | null {
  const text = observation.text?.trim() ?? "";
  if (text.length < 3) return null;

  const legal = matchedSignals(text, LEGAL_SIGNALS);
  const complaint = matchedSignals(text, COMPLAINT_SIGNALS);
  const question = matchedSignals(text, QUESTION_SIGNALS);
  const praise = matchedSignals(text, PRAISE_SIGNALS);
  const spam = matchedSignals(text, SPAM_SIGNALS);

  if (spam.length >= 2 || (spam.length === 1 && text.length < 80)) {
    return null;
  }

  if (legal.length > 0) {
    return {
      intent: "legal",
      risk: "critical",
      signals: legal,
      rationale:
        "Legal or safety language was detected. A human must review the facts before any public response.",
    };
  }

  if (complaint.length > 0) {
    return {
      intent: "complaint",
      risk: "high",
      signals: complaint,
      rationale:
        "This reads as a complaint or service issue. The proposal stays with a human so the response can be specific and accurate.",
    };
  }

  if (question.length > 0) {
    return {
      intent: "question",
      risk: "medium",
      signals: question,
      rationale:
        "This is a direct question from a mentioned account. A specific answer is appropriate; the wording is left to the approval step.",
    };
  }

  if (praise.length > 0) {
    // Deliberately no proposal: generic thank-you replies are the exact
    // behaviour the agent is meant to avoid.
    return null;
  }

  return null;
}

function policyReason(mode: string): string {
  return mode === "autopilot"
    ? "Autopilot: low and medium-risk replies are sent on their own; this proposal waits for a human because it is important."
    : "Shadow mode: proposals require human approval and nothing is sent automatically.";
}

async function createProposals(
  userId: string,
  brandId: string,
  taskId: string | null,
  policyMode: string,
  allowedActions: string[],
  maxProposals: number,
  observations: AgentObservationSnapshot[],
): Promise<{ created: number; skipped: number }> {
  if (allowedActions.length > 0 && !allowedActions.includes("reply")) {
    return { created: 0, skipped: observations.length };
  }

  const existing = await prisma.agentAction.findMany({
    where: {
      observationKey: { in: observations.map((observation) => observation.key) },
      actionType: "reply",
    },
    select: { observationKey: true },
  });
  const alreadyProposed = new Set(
    existing.map((action) => action.observationKey),
  );

  const proposals: Prisma.AgentActionCreateManyInput[] = [];
  let skipped = 0;

  for (const observation of observations) {
    if (proposals.length >= maxProposals) {
      skipped += 1;
      continue;
    }

    if (alreadyProposed.has(observation.key)) {
      skipped += 1;
      continue;
    }

    const classification = classify(observation);
    if (!classification) {
      skipped += 1;
      continue;
    }

    proposals.push({
      userId,
      brandId,
      taskId,
      observationKey: observation.key,
      observation: observation as unknown as Prisma.InputJsonValue,
      actionType: "reply",
      status: "PROPOSED",
      risk: classification.risk,
      requiresApproval: true,
      policyDecision: "approve",
      policyReason: policyReason(policyMode),
      rationale: classification.rationale,
      targetPlatform: observation.platform,
      targetExternalId: observation.externalId,
      targetUrl: observation.url,
      payload: {
        intent: classification.intent,
        signals: classification.signals,
        draft: null,
        nextStep: "review_and_draft",
      } as Prisma.InputJsonValue,
    });
  }

  if (proposals.length === 0) {
    return { created: 0, skipped };
  }

  const result = await prisma.agentAction.createMany({
    data: proposals,
    skipDuplicates: true,
  });

  return {
    created: result.count,
    skipped: skipped + (proposals.length - result.count),
  };
}

interface WindowDefinition {
  label: "24h" | "7d" | "30d";
  ms: number;
}

const WINDOWS: WindowDefinition[] = [
  { label: "24h", ms: 24 * 60 * 60 * 1000 },
  { label: "7d", ms: 7 * 24 * 60 * 60 * 1000 },
  { label: "30d", ms: 30 * 24 * 60 * 60 * 1000 },
];

/**
 * Builds a rolling aggregate from the latest metric sample per post/account.
 * The samples are already deduplicated by platform/external id in policy JSON,
 * so summing them cannot double-count the same post.
 */
async function captureMetricSnapshots(
  brandId: string,
  now: Date,
  metricState: AgentMetricState,
  observations: AgentObservationSnapshot[],
): Promise<{
  created: number;
  snapshots: Record<string, Record<string, unknown>>;
}> {
  const snapshots: Record<string, Record<string, unknown>> = {};

  for (const window of WINDOWS) {
    const start = new Date(now.getTime() - window.ms);

    const postRows: AgentPostMetricSample[] = Object.values(
      metricState.posts,
    ).filter(
      (sample) => {
        const capturedAt = Date.parse(sample.capturedAt);
        return Number.isFinite(capturedAt) && capturedAt >= start.getTime();
      },
    );

    const accountRows: AgentAccountMetricSample[] = Object.values(
      metricState.accounts,
    ).filter(
      (sample) => {
        const capturedAt = Date.parse(sample.capturedAt);
        return Number.isFinite(capturedAt) && capturedAt >= start.getTime();
      },
    );


    const observationsInWindow = observations.filter((observation) => {
      const observedAt = Date.parse(observation.observedAt);
      return Number.isFinite(observedAt) && observedAt >= start.getTime();
    });

    const proposalGroups = await prisma.agentAction.groupBy({
      by: ["status"],
      where: { brandId, createdAt: { gte: start } },
      _count: { _all: true },
    });

    const totals = {
      impressions: 0,
      likes: 0,
      replies: 0,
      reposts: 0,
      quotes: 0,
      shares: 0,
      engagements: 0,
    };

    for (const row of postRows) {
      totals.impressions += row.impressions;
      totals.likes += row.likes;
      totals.replies += row.replies;
      totals.reposts += row.reposts;
      totals.quotes += row.quotes;
      totals.shares += row.shares;
      totals.engagements += row.engagements;
    }

    const audience = {
      followers: 0,
      following: 0,
      posts: 0,
    };

    for (const row of accountRows) {
      audience.followers += row.followers;
      audience.following += row.following;
      audience.posts += row.posts;
    }

    const observationsByKind: Record<string, number> = {};
    for (const observation of observationsInWindow) {
      observationsByKind[observation.kind] =
        (observationsByKind[observation.kind] ?? 0) + 1;
    }

    const proposalsByStatus: Record<string, number> = {};
    for (const group of proposalGroups) {
      proposalsByStatus[group.status] = group._count._all;
    }

    const observationTotal = Object.values(observationsByKind).reduce(
      (sum, value) => sum + value,
      0,
    );
    const proposalTotal = Object.values(proposalsByStatus).reduce(
      (sum, value) => sum + value,
      0,
    );

    snapshots[window.label] = {
      window: window.label,
      periodStart: start.toISOString(),
      periodEnd: now.toISOString(),
      posts: {
        count: postRows.length,
        ...totals,
        engagementRate:
          totals.impressions > 0
            ? Number((totals.engagements / totals.impressions).toFixed(6))
            : null,
      },
      accounts: {
        count: accountRows.length,
        ...audience,
      },
      observations: {
        total: observationTotal,
        byKind: observationsByKind,
      },
      proposals: {
        total: proposalTotal,
        byStatus: proposalsByStatus,
      },
    };
  }

  return { created: WINDOWS.length, snapshots };
}

/**
 * Turns recent observations into reviewable proposals and records a fresh
 * metric snapshot. No provider call and no AI generation happens here: the
 * analysis is deterministic, cheap and reproducible.
 */
export async function analyzeBrand(
  userId: string,
  brandId: string,
  taskId: string | null = null,
): Promise<AgentAnalysisStats> {
  const now = new Date();
  const policy = await getOrCreateAgentPolicy(userId);
  const stats: AgentAnalysisStats = {
    observationsScanned: 0,
    proposalsCreated: 0,
    proposalsSkipped: 0,
    snapshots: 0,
    postsReviewedForLearning: 0,
    memoriesUpdated: 0,
    execution: null,
    errors: [],
  };

  const since = new Date(
    Math.max(
      policy.lastAnalyzedAt?.getTime() ?? 0,
      now.getTime() - ANALYSIS_LOOKBACK_MS,
    ),
  );

  const observeTasks = await prisma.agentTask.findMany({
    where: {
      brandId,
      kind: AGENT_TASK_KINDS.observe,
      status: "SUCCEEDED",
      finishedAt: { gte: since },
    },
    orderBy: { finishedAt: "desc" },
    take: MAX_OBSERVE_TASKS,
    select: { result: true },
  });

  const latestByKey = new Map<string, AgentObservationSnapshot>();
  for (const task of observeTasks) {
    for (const observation of readObservationSnapshots(task.result)) {
      const observedAt = Date.parse(observation.observedAt);
      if (!Number.isFinite(observedAt) || observedAt < since.getTime()) {
        continue;
      }

      const existing = latestByKey.get(observation.key);
      if (!existing || Date.parse(existing.observedAt) < observedAt) {
        latestByKey.set(observation.key, observation);
      }
    }
  }

  const observations = [...latestByKey.values()]
    .filter((observation) =>
      ["mention", "reply", "comment"].includes(observation.kind)
    )
    .sort(
      (left, right) =>
        Date.parse(right.observedAt) - Date.parse(left.observedAt),
    )
    .slice(0, MAX_OBSERVATIONS_PER_RUN);

  stats.observationsScanned = observations.length;

  try {
    const proposals = await createProposals(
      userId,
      brandId,
      taskId,
      policy.mode,
      policy.allowedActions,
      Math.max(policy.maxProposalsPerRun, 1),
      observations,
    );
    stats.proposalsCreated = proposals.created;
    stats.proposalsSkipped = proposals.skipped;
  } catch (error) {
    stats.errors.push({
      message:
        error instanceof Error ? error.message : "Proposal generation failed.",
    });
    log.warn("Agent could not create proposals", {
      userId,
      brandId,
      error: error instanceof Error ? error.message : error,
    });
  }

  // Second hand: on a brand with Autopilot the agent sends what the reply
  // policy already allows and keeps only the important proposals for a human.
  try {
    stats.execution = await executeEligibleActions(userId, brandId);
  } catch (error) {
    stats.errors.push({
      message:
        error instanceof Error ? error.message : "Automatic replies failed.",
    });
    log.warn("Agent could not execute eligible proposals", {
      userId,
      brandId,
      error: error instanceof Error ? error.message : error,
    });
  }

  const metricState = readMetricState(policy.metrics);
  let nextMetrics: Prisma.InputJsonValue | undefined;

  try {
    const captured = await captureMetricSnapshots(
      brandId,
      now,
      metricState,
      observations,
    );
    stats.snapshots = captured.created;
    nextMetrics = {
      ...metricState,
      snapshots: captured.snapshots,
    } as unknown as Prisma.InputJsonValue;
  } catch (error) {
    stats.errors.push({
      message:
        error instanceof Error ? error.message : "Metric snapshot failed.",
    });
    log.warn("Agent could not capture metric snapshots", {
      userId,
      brandId,
      error: error instanceof Error ? error.message : error,
    });
  }

  let nextMemory: Prisma.InputJsonValue | undefined;

  try {
    const learning = await learnFromPostPerformance(
      now,
      metricState,
      policy.memory,
    );
    stats.postsReviewedForLearning = learning.postsReviewed;
    stats.memoriesUpdated = learning.memoriesUpdated;
    nextMemory = learning.memory as unknown as Prisma.InputJsonValue;
  } catch (error) {
    stats.errors.push({
      message:
        error instanceof Error ? error.message : "Performance learning failed.",
    });
    log.warn("Agent could not update performance memory", {
      userId,
      brandId,
      error: error instanceof Error ? error.message : error,
    });
  }

  await prisma.agentPolicy.update({
    where: { id: policy.id },
    data: {
      lastAnalyzedAt: now,
      ...(nextMetrics !== undefined ? { metrics: nextMetrics } : {}),
      ...(nextMemory !== undefined ? { memory: nextMemory } : {}),
    },
  });

  return stats;
}
