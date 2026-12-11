/** The AI jobs Alyph will run. Keeping them explicit makes routing testable. */
export type AiTask =
  | "brand-memory"
  | "brand-intelligence"
  | "weekly-intelligence"
  | "weekly-strategy"
  | "character-cycle"
  | "content-plan"
  | "strategy-critique"
  | "research-synthesis"
  | "opportunity-discovery"
  | "performance-analysis"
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
  /** Optional caller scope for logs only. */
  userId?: string;
  metadata?: Record<string, unknown>;
  /** Per-task overrides. Providers apply their own safe defaults. */
  temperature?: number;
  maxTokens?: number;
  /** Ask the provider to emit a JSON object. */
  json?: boolean;
  /** Override the routed model for this call. */
  model?: string;
}

export interface AiGenerateResult {
  provider: string;
  model: string;
  text: string;
  /** Number of provider attempts including retries. */
  attempts?: number;
  durationMs?: number;
}

/**
 * Provider-agnostic AI contract. Implementations (OpenAI, Anthropic, etc.)
 * live in `ai/providers/` and register themselves with the registry.
 */
export interface AiProvider {
  id: string;
  generate(input: AiGenerateInput): Promise<AiGenerateResult>;
}
