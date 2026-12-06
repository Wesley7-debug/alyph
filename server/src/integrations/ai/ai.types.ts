/** The AI jobs Alyph will run. Keeping them explicit makes routing testable. */
export type AiTask =
  | "brand-memory"
  | "weekly-strategy"
  | "caption"
  | "reply-draft"
  | "mention-analysis"
  | "engagement-reply"
  | "analytics-summary";

export interface AiGenerateInput {
  task: AiTask;
  prompt: string;
  system?: string;
  /** Optional scope so prompts can be traced back to a brand. */
  brandId?: string;
  metadata?: Record<string, unknown>;
}

export interface AiGenerateResult {
  provider: string;
  model: string;
  text: string;
}

/**
 * Provider-agnostic AI contract. Implementations (OpenAI, Anthropic, etc.)
 * live in `ai/providers/` and register themselves with the registry.
 */
export interface AiProvider {
  id: string;
  generate(input: AiGenerateInput): Promise<AiGenerateResult>;
}
