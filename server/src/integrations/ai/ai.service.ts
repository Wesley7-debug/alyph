import { HttpError } from "../../infrastructure/errors/http-error";
import { getAiProvider } from "./providers";
import type { AiGenerateInput, AiGenerateResult } from "./ai.types";

/**
 * Single entry point for every AI capability in Alyph. Feature modules call
 * this instead of a vendor SDK, so swapping providers is a one-file change.
 */
export const aiService = {
  async generate(input: AiGenerateInput): Promise<AiGenerateResult> {
    const provider = getAiProvider();

    if (!provider) {
      throw new HttpError(
        501,
        "AI services are not configured yet.",
        "AI_NOT_CONFIGURED",
      );
    }

    return provider.generate(input);
  },
};

export type { AiGenerateInput, AiGenerateResult } from "./ai.types";
