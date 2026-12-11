import type { AiGenerateInput, AiGenerateResult } from "../ai.types";
import { env } from "../../../config/env";
import { HttpError } from "../../../infrastructure/errors/http-error";
import { logger } from "../../../infrastructure/logging/logger";
import { registerAiProvider } from "./index";

const log = logger.child({ module: "ai-provider" });

function contentOf(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;

  const choices = (payload as { choices?: unknown }).choices;

  if (!Array.isArray(choices) || choices.length === 0) return null;

  const first = choices[0];

  if (typeof first !== "object" || first === null) return null;

  const message = (first as { message?: unknown }).message;

  if (typeof message !== "object" || message === null) return null;

  const content = (message as { content?: unknown }).content;

  return typeof content === "string" && content.trim() ? content : null;
}

function modelOf(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;

  const model = (payload as { model?: unknown }).model;

  return typeof model === "string" && model.trim() ? model : null;
}

async function postCompletion(
  input: AiGenerateInput,
  jsonMode: boolean,
  apiKey: string,
): Promise<Response> {
  const messages: Array<{ role: "system" | "user"; content: string }> = [];

  if (input.system) {
    messages.push({ role: "system", content: input.system });
  }

  messages.push({ role: "user", content: input.prompt });

  try {
    return await fetch(`${env.AI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: input.model || env.AI_MODEL,
        messages,
        temperature: input.temperature ?? 0.5,
        max_tokens: input.maxTokens ?? 4096,
        ...((input.json ?? jsonMode)
          ? { response_format: { type: "json_object" } }
          : {}),
      }),
      signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");

    log.warn("AI provider request failed", {
      provider: env.AI_PROVIDER,
      model: env.AI_MODEL,
      timedOut,
      error: error instanceof Error ? error.message : error,
    });

    throw new HttpError(
      502,
      timedOut
        ? "The AI provider took too long to respond. Please try again."
        : "The AI provider could not be reached.",
      timedOut ? "AI_PROVIDER_TIMEOUT" : "AI_PROVIDER_UNAVAILABLE",
    );
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postCompletionWithRetry(
  input: AiGenerateInput,
  jsonMode: boolean,
  apiKey: string,
): Promise<{ response: Response; attempts: number }> {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await postCompletion(input, jsonMode, apiKey);
    const transient = [429, 500, 502, 503, 504].includes(response.status);

    if (!transient || attempt === maxAttempts) {
      return { response, attempts: attempt };
    }

    const retryAfter = Number(response.headers.get("retry-after"));
    const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1000, 2_000)
      : attempt * 500;
    await wait(delayMs);
  }

  throw new Error("AI retry loop ended unexpectedly.");
}

/**
 * OpenAI-compatible chat completions adapter. It works with OpenAI, Azure
 * OpenAI-compatible gateways, OpenRouter, local vLLM/Ollama gateways and any
 * other server that implements `POST /chat/completions`.
 */
export function registerOpenAiCompatibleProvider(): void {
  const apiKey = env.AI_API_KEY;

  if (!apiKey) return;

  registerAiProvider({
    id: env.AI_PROVIDER,
    async generate(input: AiGenerateInput): Promise<AiGenerateResult> {
      const startedAt = Date.now();
      let response = await postCompletionWithRetry(input, env.AI_JSON_MODE, apiKey);
      let attempts = response.attempts;

      // A few compatible servers reject `response_format`. The prompt still
      // asks for JSON, so retrying without the flag is safe.
      if (!response.response.ok && env.AI_JSON_MODE && response.response.status === 400) {
        response = await postCompletionWithRetry(input, false, apiKey);
        attempts += response.attempts;
      }

      if (!response.response.ok) {
        const body = await response.response.text().catch(() => "");
        log.warn("AI provider returned an error", {
          provider: env.AI_PROVIDER,
          model: input.model || env.AI_MODEL,
          status: response.response.status,
          body: body.slice(0, 500),
        });

        if (response.response.status === 429 || response.response.status === 503) {
          throw new HttpError(
            503,
            "The AI service is temporarily busy. Your request was not lost; please try again shortly.",
            "AI_PROVIDER_BUSY",
          );
        }

        throw new HttpError(502, "The AI provider could not generate a response.", "AI_PROVIDER_ERROR");
      }

      const payload: unknown = await response.response.json().catch(() => null);
      const text = contentOf(payload);

      if (!text) {
        throw new HttpError(
          502,
          "The AI provider returned an empty response.",
          "AI_PROVIDER_EMPTY",
        );
      }

      return {
        provider: env.AI_PROVIDER,
        model: modelOf(payload) ?? input.model ?? env.AI_MODEL,
        text,
        attempts,
        durationMs: Date.now() - startedAt,
      };
    },
  });
}
