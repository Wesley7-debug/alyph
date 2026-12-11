import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";
import { aiService } from "./ai.service";
import type { AiGenerateInput, AiGenerateResult } from "./ai.types";

const log = logger.child({ module: "ai.structured" });

export interface StructuredGenerationResult<T> {
  data: T;
  result: AiGenerateResult;
  attempts: number;
}

/**
 * Runs a JSON-producing AI task and validates it before returning. A model that
 * returns valid JSON with the wrong shape is retried with the validation error
 * appended to the prompt, instead of failing the whole user request or storing
 * unusable output.
 */
export async function generateStructured<T>(options: {
  input: AiGenerateInput;
  parse: (text: string) => T;
  maxAttempts?: number;
}): Promise<StructuredGenerationResult<T>> {
  const maxAttempts = options.maxAttempts ?? 2;
  let prompt = options.input.prompt;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const result = await aiService.generate({
      ...options.input,
      json: true,
      prompt,
    });

    try {
      return {
        data: options.parse(result.text),
        result,
        attempts: attempt,
      };
    } catch (error) {
      lastError = error;
      const message =
        error instanceof Error ? error.message : "The response was invalid.";

      log.warn("Structured AI output was rejected", {
        task: options.input.task,
        attempt,
        reason: message,
        characters: result.text.length,
      });

      if (attempt < maxAttempts) {
        prompt = [
          options.input.prompt,
          "",
          "CORRECTION REQUIRED:",
          `Your previous response was rejected because: ${message}`,
          "Return one corrected JSON object that exactly matches the requested shape. Do not include commentary.",
        ].join("\n");
      }
    }
  }

  if (lastError instanceof HttpError) throw lastError;

  throw new HttpError(
    502,
    "The AI returned output we could not validate. Please try again.",
    "AI_INVALID_STRUCTURED_OUTPUT",
  );
}

/** Extracts the first complete JSON object from a model response. */
export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");

  if (start === -1 || end <= start) {
    throw new Error("The response did not contain a JSON object.");
  }

  try {
    return JSON.parse(unfenced.slice(start, end + 1)) as unknown;
  } catch {
    throw new Error("The response was not valid JSON.");
  }
}

export function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }

  return value as Record<string, unknown>;
}
