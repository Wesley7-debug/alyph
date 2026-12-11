import { env } from "../config/env";
import { prisma } from "../infrastructure/database/prisma";
import { enqueueAgentTask, hasActiveTask } from "./agent.tasks";
import { AGENT_TASK_KINDS } from "./agent.types";

function isDue(
  lastRunAt: Date | null,
  intervalMinutes: number,
  now: Date,
): boolean {
  if (!lastRunAt) return true;

  // A small tolerance prevents a scheduler tick that lands a few seconds early
  // from skipping an interval.
  return (
    now.getTime() - lastRunAt.getTime() >=
    intervalMinutes * 60_000 * 0.9
  );
}

const RESEARCH_INTERVAL_MINUTES = 24 * 60;
const CHARACTER_INTERVAL_MINUTES = 6 * 60;

/**
 * Enqueues observation, listening discovery, weekly research synthesis and
 * analysis for enabled brands. Stable interval-bucket keys keep repeated worker
 * ticks idempotent.
 */
export async function scheduleAgentTasks(
  now: Date = new Date(),
): Promise<number> {
  const policies = await prisma.agentPolicy.findMany({
    where: { enabled: true },
    select: {
      userId: true,
      brandId: true,
      observeIntervalMinutes: true,
      analyzeIntervalMinutes: true,
      lastObservedAt: true,
      lastAnalyzedAt: true,
    },
  });

  if (policies.length === 0) return 0;

  const brandIds = policies.map((policy) => policy.brandId);
  const [listeningPolicies, activeKeywordGroups, researchRuns, characterRuns] = await Promise.all([
    prisma.engagementPolicy.findMany({
      where: { brandId: { in: brandIds }, listeningEnabled: true },
      select: { userId: true, brandId: true, lastListeningSyncAt: true },
    }),
    prisma.listeningKeyword.groupBy({
      by: ["brandId"],
      where: { brandId: { in: brandIds }, isActive: true },
      _count: { _all: true },
    }),
    prisma.agentTask.groupBy({
      by: ["brandId"],
      where: {
        brandId: { in: brandIds },
        kind: AGENT_TASK_KINDS.research,
        status: "SUCCEEDED",
      },
      _max: { finishedAt: true },
    }),
    prisma.agentTask.groupBy({
      by: ["brandId"],
      where: {
        brandId: { in: brandIds },
        kind: AGENT_TASK_KINDS.character,
        status: { in: ["SUCCEEDED", "SKIPPED"] },
      },
      _max: { finishedAt: true },
    }),
  ]);
  const listeningByBrand = new Map(
    listeningPolicies.map((policy) => [policy.brandId, policy]),
  );
  const lastResearchByBrand = new Map(
    researchRuns.map((run) => [run.brandId, run._max.finishedAt]),
  );
  const lastCharacterByBrand = new Map(
    characterRuns.map((run) => [run.brandId, run._max.finishedAt]),
  );
  const keywordsByBrand = new Set(
    activeKeywordGroups
      .filter((group) => group._count._all > 0)
      .map((group) => group.brandId),
  );
  const discoveryIntervalMinutes = Math.max(
    1,
    Math.floor(env.LISTENING_WORKER_INTERVAL_MS / 60_000),
  );

  let scheduled = 0;

  for (const policy of policies) {
    const work: Array<{
      kind: string;
      priority: number;
      intervalMinutes: number;
    }> = [];

    if (
      isDue(policy.lastObservedAt, policy.observeIntervalMinutes, now)
    ) {
      work.push({
        kind: AGENT_TASK_KINDS.observe,
        priority: 10,
        intervalMinutes: policy.observeIntervalMinutes,
      });
    }

    if (
      isDue(policy.lastAnalyzedAt, policy.analyzeIntervalMinutes, now)
    ) {
      work.push({
        kind: AGENT_TASK_KINDS.analyze,
        priority: 5,
        intervalMinutes: policy.analyzeIntervalMinutes,
      });
    }

    if (
      isDue(
        lastResearchByBrand.get(policy.brandId) ?? null,
        RESEARCH_INTERVAL_MINUTES,
        now,
      )
    ) {
      work.push({
        kind: AGENT_TASK_KINDS.research,
        priority: 6,
        intervalMinutes: RESEARCH_INTERVAL_MINUTES,
      });
    }

    if (
      isDue(
        lastCharacterByBrand.get(policy.brandId) ?? null,
        CHARACTER_INTERVAL_MINUTES,
        now,
      )
    ) {
      work.push({
        kind: AGENT_TASK_KINDS.character,
        priority: 7,
        intervalMinutes: CHARACTER_INTERVAL_MINUTES,
      });
    }

    const listening = listeningByBrand.get(policy.brandId);
    if (
      listening &&
      keywordsByBrand.has(policy.brandId) &&
      isDue(
        listening.lastListeningSyncAt,
        discoveryIntervalMinutes,
        now,
      )
    ) {
      work.push({
        kind: AGENT_TASK_KINDS.discover,
        priority: 8,
        intervalMinutes: discoveryIntervalMinutes,
      });
    }

    for (const item of work) {
      if (await hasActiveTask(policy.brandId, item.kind)) continue;

      const bucket = Math.floor(
        now.getTime() / (item.intervalMinutes * 60_000),
      );

      const owner =
        item.kind === AGENT_TASK_KINDS.discover
          ? listeningByBrand.get(policy.brandId)
          : policy;
      if (!owner) continue;

      await enqueueAgentTask({
        userId: owner.userId,
        brandId: policy.brandId,
        kind: item.kind,
        dedupeKey: `${item.kind}:${policy.brandId}:${bucket}`,
        priority: item.priority,
        payload: { trigger: "schedule" },
      });

      scheduled += 1;
    }
  }

  return scheduled;
}
