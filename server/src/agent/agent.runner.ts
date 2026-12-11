import type { AgentTask } from "@prisma/client";
import { env } from "../config/env";
import { logger } from "../infrastructure/logging/logger";
import {
  recordJobFailed,
  recordJobStarted,
  recordJobSucceeded,
  runMonitoredJob,
} from "../infrastructure/monitoring/worker-monitor";
import { getOrCreateAgentPolicy } from "./agent.policy";
import { scheduleAgentTasks } from "./agent.scheduler";
import {
  claimAgentTasks,
  completeAgentTask,
  failAgentTask,
} from "./agent.tasks";
import {
  AGENT_TASK_KINDS,
  type AgentHandlerResult,
  type AgentSweepResult,
  type AgentTaskOutcome,
} from "./agent.types";
import { observeBrand } from "./agent.observation.service";
import { analyzeBrand } from "./agent.analysis.service";
import { runCharacterCycle } from "./character/character.service";
import { runListeningForBrand } from "../features/core/listening/listening.service";
import { refreshBrandResearch } from "../features/core/strategies/intelligence/research-intelligence";

const log = logger.child({ module: "agent-runner" });

function monitorKeyForTaskKind(kind: string): string {
  if (kind === AGENT_TASK_KINDS.observe) return "agent.observe";
  if (kind === AGENT_TASK_KINDS.discover) return "agent.discover";
  if (kind === AGENT_TASK_KINDS.analyze) return "agent.analyze";
  if (kind === AGENT_TASK_KINDS.research) return "agent.research";
  if (kind === AGENT_TASK_KINDS.character) return "agent.character";
  return "agent.runtime";
}

async function dispatch(
  task: AgentTask,
  taskId: string,
): Promise<AgentHandlerResult> {
  if (task.kind === AGENT_TASK_KINDS.observe) {
    const stats = await observeBrand(task.userId, task.brandId);

    return {
      summary: `Observed ${stats.accountsObserved}/${stats.accounts} account(s); captured ${stats.observationsCreated} new observation(s) and ${stats.postMetrics} post metric sample(s).`,
      stats: { ...stats },
    };
  }

  if (task.kind === AGENT_TASK_KINDS.analyze) {
    const stats = await analyzeBrand(task.userId, task.brandId, taskId);
    const execution = stats.execution;
    const executed = execution
      ? ` Executed ${execution.executed} repl${execution.executed === 1 ? "y" : "ies"}, held ${execution.held} for review, retried ${execution.retried}, failed ${execution.failed}.`
      : "";

    return {
      summary: `Reviewed ${stats.observationsScanned} observation(s); created ${stats.proposalsCreated} proposal(s) and ${stats.snapshots} metric snapshot(s).${executed}`,
      stats: { ...stats },
    };
  }

  if (task.kind === AGENT_TASK_KINDS.discover) {
    const result = await runListeningForBrand(task.userId, task.brandId, 5);
    if (!result) {
      return {
        summary: "Discovery was skipped because listening is off or has no active keywords.",
        stats: { skipped: true, mentionsCreated: 0, analyzed: 0 },
        skipped: true,
      };
    }

    return {
      summary: `Researched ${result.keywords.length} keyword(s) across ${result.platforms.length} available platform(s); found ${result.created} new conversation(s), analyzed ${result.analyzed}, and handled replies through the engagement policy.`,
      stats: {
        keywords: result.keywords.length,
        platforms: result.platforms,
        mentionsCreated: result.created,
        mentionsUpdated: result.updated,
        analyzed: result.analyzed,
        analysisFailed: result.analysisFailed,
        platformResults: result.platformResults,
      },
    };
  }

  if (task.kind === AGENT_TASK_KINDS.research) {
    const result = await refreshBrandResearch(task.userId, task.brandId);

    if (!result) {
      return {
        summary: "Research was skipped because the brand no longer exists.",
        stats: { skipped: true, findings: 0, opportunities: 0 },
        skipped: true,
      };
    }

    return {
      summary: `Synthesized ${result.findings.length} finding(s) and ${result.opportunities.length} opportunity(ies) from ${result.evidenceCount} evidence item(s).`,
      stats: {
        findings: result.findings.length,
        opportunities: result.opportunities.length,
        evidenceCount: result.evidenceCount,
        provider: result.provider,
        model: result.model,
      },
    };
  }

  if (task.kind === AGENT_TASK_KINDS.character) {
    const result = await runCharacterCycle(task.userId, task.brandId);

    return {
      summary:
        result.decision === "WAIT"
          ? `Character cycle considered ${result.considered} signal(s) and chose to stay quiet. ${result.rationale}`
          : `Character cycle chose ${result.decision} (${result.behaviorType}, score ${result.score.toFixed(2)})${result.postId ? ` and prepared post ${result.postId}` : ""}${result.scheduled ? " for publishing" : ""}.`,
      stats: { ...result },
      skipped: result.skipped,
    };
  }

  throw new Error(`Unknown agent task kind: ${task.kind}`);
}

async function executeTask(task: AgentTask): Promise<AgentTaskOutcome> {
  const workerKey = monitorKeyForTaskKind(task.kind);
  const startedAt = Date.now();

  try {
    await recordJobStarted(
      workerKey,
      task.kind,
      `${task.kind}:${task.id}`,
    );
  } catch (error) {
    log.warn("Could not record agent task start", {
      taskId: task.id,
      kind: task.kind,
      error: error instanceof Error ? error.message : error,
    });
  }

  try {
    const policy = await getOrCreateAgentPolicy(task.userId);

    if (!policy.enabled) {
      await completeAgentTask(task.id, {
        summary: "The agent is disabled for this brand.",
        skipped: true,
        reason: "disabled",
      });
      await recordJobSucceeded(
        workerKey,
        task.kind,
        Date.now() - startedAt,
        {
          metadata: {
            taskId: task.id,
            brandId: task.brandId,
            skipped: true,
            reason: "disabled",
          },
        },
      ).catch((error: unknown) => {
        log.warn("Could not record skipped agent task", {
          taskId: task.id,
          error: error instanceof Error ? error.message : error,
        });
      });
      return "SKIPPED";
    }

    const result = await dispatch(task, task.id);
    const status = result.skipped ? "SKIPPED" : "SUCCEEDED";

    await completeAgentTask(task.id, {
      summary: result.summary,
      stats: result.stats,
      skipped: result.skipped ?? false,
    });

    await recordJobSucceeded(
      workerKey,
      task.kind,
      Date.now() - startedAt,
      {
        status: result.skipped ? "HEALTHY" : "HEALTHY",
        metadata: {
          taskId: task.id,
          brandId: task.brandId,
          skipped: result.skipped ?? false,
          summary: result.summary,
        },
      },
    ).catch((error: unknown) => {
      log.warn("Could not record agent task success", {
        taskId: task.id,
        error: error instanceof Error ? error.message : error,
      });
    });

    return status;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "The agent task failed.";

    const { retrying } = await failAgentTask(task.id, message);

    await recordJobFailed(
      workerKey,
      task.kind,
      error,
      Date.now() - startedAt,
      {
        metadata: {
          taskId: task.id,
          brandId: task.brandId,
          retrying,
        },
      },
    ).catch((monitorError: unknown) => {
      log.warn("Could not record agent task failure", {
        taskId: task.id,
        error:
          monitorError instanceof Error
            ? monitorError.message
            : monitorError,
      });
    });

    log.warn("Agent task failed", {
      taskId: task.id,
      brandId: task.brandId,
      kind: task.kind,
      retrying,
      error: message,
    });

    return "FAILED";
  }
}

/**
 * One pass of the agent loop: schedule due work, claim a small batch and run it.
 * The same function powers the background worker, manual API triggers and
 * operational scripts.
 */
export async function runAgentSweep(): Promise<AgentSweepResult> {
  return runMonitoredJob(
    "agent.runtime",
    "agent-sweep",
    async () => {
      const now = new Date();
      const scheduled = await scheduleAgentTasks(now);
      const tasks = await claimAgentTasks(env.AGENT_TASK_BATCH_SIZE, now);

      const result: AgentSweepResult = {
        scheduled,
        claimed: tasks.length,
        succeeded: 0,
        failed: 0,
        skipped: 0,
      };

      for (const task of tasks) {
        const outcome = await executeTask(task);

        if (outcome === "SUCCEEDED") result.succeeded += 1;
        else if (outcome === "FAILED") result.failed += 1;
        else result.skipped += 1;
      }

      if (scheduled > 0 || tasks.length > 0) {
        log.info("Agent sweep completed", { ...result });
      }

      return result;
    },
    {
      classify: (result) => ({
        status: result.failed > 0 ? "DEGRADED" : "HEALTHY",
        error:
          result.failed > 0
            ? `${result.failed} agent task(s) failed during the sweep.`
            : undefined,
        metadata: { ...result },
      }),
      emitEvent: false,
    },
  );
}
