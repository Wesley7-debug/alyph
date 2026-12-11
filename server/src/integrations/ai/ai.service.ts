import type { AiTask } from "./ai.types";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";
import { prisma } from "../../infrastructure/database/prisma";
import { getAiProvider } from "./providers";
import type { AiGenerateInput, AiGenerateResult } from "./ai.types";

const log = logger.child({ module: "ai.service" });

/** Tasks where reasoning quality matters more than latency and cost. */
const REASONING_TASKS = new Set<AiTask>([
  "brand-intelligence",
  "weekly-intelligence",
  "weekly-strategy",
  "character-cycle",
  "content-plan",
  "strategy-critique",
  "research-synthesis",
  "opportunity-discovery",
  "performance-analysis",
]);

/** Tasks where a smaller model is usually enough. */
const FAST_TASKS = new Set<AiTask>([
  "mention-analysis",
  "analytics-summary",
  "engagement-reply",
]);

/** Tasks whose prompts require a JSON object response. */
const JSON_TASKS = new Set<AiTask>([
  "brand-memory",
  "brand-intelligence",
  "weekly-intelligence",
  "weekly-strategy",
  "character-cycle",
  "content-plan",
  "strategy-critique",
  "research-synthesis",
  "opportunity-discovery",
  "performance-analysis",
  "caption",
  "mention-analysis",
]);

interface RoutedInput extends AiGenerateInput {
  temperature: number;
  maxTokens: number;
  json: boolean;
}

function route(input: AiGenerateInput): RoutedInput {
  const reasoning = REASONING_TASKS.has(input.task);
  const fast = FAST_TASKS.has(input.task);
  const model =
    input.model ??
    (reasoning
      ? env.AI_REASONING_MODEL ?? undefined
      : fast
        ? env.AI_FAST_MODEL ?? undefined
        : undefined);

  return {
    ...input,
    ...(model ? { model } : {}),
    temperature:
      input.temperature ??
      (input.task === "mention-analysis" || input.task === "analytics-summary"
        ? 0.2
        : reasoning
          ? 0.75
          : 0.6),
    maxTokens: input.maxTokens ?? (reasoning ? 7_000 : 4_096),
    json: input.json ?? JSON_TASKS.has(input.task),
  };
}

async function recordRun(data: {
  input: AiGenerateInput;
  provider: string;
  model: string;
  status: "SUCCEEDED" | "FAILED";
  attempts: number;
  durationMs: number;
  errorCode?: string | null;
  errorMessage?: string | null;
}): Promise<void> {
  try {
    await prisma.aiGenerationRun.create({
      data: {
        task: data.input.task,
        userId: data.input.userId ?? null,
        brandId: data.input.brandId ?? null,
        provider: data.provider,
        model: data.model,
        status: data.status,
        attempts: data.attempts,
        durationMs: data.durationMs,
        errorCode: data.errorCode ?? null,
        errorMessage: data.errorMessage?.slice(0, 1_000) ?? null,
        metadata: (data.input.metadata ?? null) as never,
      },
    });
  } catch (error) {
    // Observability must never break the user's request.
    log.warn("Could not record an AI generation run", {
      task: data.input.task,
      error: error instanceof Error ? error.message : error,
    });
  }
}

function retryableModel(): string | null {
  return env.AI_FALLBACK_MODEL;
}

/**
 * Single entry point for every AI capability in Alyph. Feature modules call
 * this instead of a vendor SDK, so swapping providers is a one-file change.
 *
 * Responsibilities:
 * - route each task to the right model, temperature and token budget;
 * - retry a failed generation once on an optional fallback model;
 * - record an append-only observability row for every call.
 */
export const aiService = {
  async generate(input: AiGenerateInput): Promise<AiGenerateResult> {
    const provider = getAiProvider(env.AI_PROVIDER) ?? getAiProvider();

    if (!provider) {
      throw new HttpError(
        501,
        "AI services are not configured yet.",
        "AI_NOT_CONFIGURED",
      );
    }

    const routed = route(input);
    const startedAt = Date.now();

    try {
      const result = await provider.generate(routed);
      await recordRun({
        input,
        provider: result.provider,
        model: result.model,
        status: "SUCCEEDED",
        attempts: result.attempts ?? 1,
        durationMs: result.durationMs ?? Date.now() - startedAt,
      });
      return result;
    } catch (error) {
      const fallback = retryableModel();

      if (fallback && routed.model !== fallback) {
        log.warn("Primary AI generation failed; trying the fallback model", {
          task: input.task,
          model: routed.model ?? env.AI_MODEL,
          fallback,
          error: error instanceof Error ? error.message : error,
        });

        try {
          const result = await provider.generate({ ...routed, model: fallback });
          await recordRun({
            input,
            provider: result.provider,
            model: result.model,
            status: "SUCCEEDED",
            attempts: (result.attempts ?? 1) + 1,
            durationMs: result.durationMs ?? Date.now() - startedAt,
          });
          return result;
        } catch (fallbackError) {
          error = fallbackError;
        }
      }

      await recordRun({
        input,
        provider: provider.id,
        model: routed.model ?? env.AI_MODEL,
        status: "FAILED",
        attempts: 1,
        durationMs: Date.now() - startedAt,
        errorCode: error instanceof HttpError ? error.code : "AI_PROVIDER_ERROR",
        errorMessage: error instanceof Error ? error.message : String(error),
      });

      throw error;
    }
  },
};

export type { AiGenerateInput, AiGenerateResult } from "./ai.types";
