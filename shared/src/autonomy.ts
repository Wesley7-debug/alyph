import type { AutonomyMode } from "./brands";

/* ------------------------------------------------------------------ */
/* Business autonomy                                                   */
/* ------------------------------------------------------------------ */

/**
 * Everything Alyph can do on a business's behalf. Autonomy is a single
 * business-level choice: `autopilot` runs all of these without approval,
 * `approve` drafts them and waits for a human.
 */
export const AUTONOMY_ACTIONS = ["post", "comment", "reply", "dm"] as const;

export type AutonomyAction = (typeof AUTONOMY_ACTIONS)[number];

/** What happens to an action under the current business autonomy. */
export type AutonomyDecision = "auto" | "review";

/**
 * Situations that always go back to a human, even on autopilot. These are
 * guardrails, not a second autonomy setting.
 */
export const AUTONOMY_ESCALATIONS = [
  "Legal, medical or safety-sensitive language",
  "Complaints and refund disputes",
  "Pricing, partnership and sales commitments",
  "Anything the AI marks as uncertain",
] as const;

export interface BusinessAutonomyPolicy {
  mode: AutonomyMode;
  /** True when approved actions run without a human in the loop. */
  autoActs: boolean;
  /** Per-action outcome for this business. */
  actions: Record<AutonomyAction, AutonomyDecision>;
  /** Guardrails that override autopilot and require review. */
  escalations: string[];
}

export const AUTONOMY_MODE_LABELS: Record<AutonomyMode, string> = {
  approve: "Approval",
  autopilot: "Autopilot",
};

export const AUTONOMY_MODE_DESCRIPTIONS: Record<AutonomyMode, string> = {
  approve:
    "Alyph plans, drafts and queues supported actions. Nothing is published or sent until you approve it.",
  autopilot:
    "Alyph publishes posts and handles supported comments and replies on its own, and still hands sensitive situations back to you.",
};

/** Normalizes stored or legacy values (`suggest`, unknown) to a real mode. */
export function toAutonomyMode(value: string | null | undefined): AutonomyMode {
  return value === "autopilot" ? "autopilot" : "approve";
}

/**
 * Resolves the single business autonomy into concrete per-action decisions.
 * Every server path and UI surface should call this instead of reading
 * autonomy flags directly.
 */
export function resolveBusinessAutonomy(
  mode: string | null | undefined,
): BusinessAutonomyPolicy {
  const resolved = toAutonomyMode(mode);
  const decision: AutonomyDecision =
    resolved === "autopilot" ? "auto" : "review";

  return {
    mode: resolved,
    autoActs: decision === "auto",
    actions: {
      post: decision,
      comment: decision,
      reply: decision,
      dm: decision,
    },
    escalations: [...AUTONOMY_ESCALATIONS],
  };
}
