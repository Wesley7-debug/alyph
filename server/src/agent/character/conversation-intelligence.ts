import type { CharacterMemory } from "@alyph/shared";
import { similarity } from "../../features/core/strategies/intelligence/content-diversity";
import { loadCharacterMemory } from "./character-memory.service";

const GENERIC_REPLY_PATTERNS = [
  "thanks for sharing",
  "thanks for the thoughtful",
  "great point",
  "great conversation",
  "couldn't agree more",
  "could not agree more",
  "well said",
  "interesting point",
  "this made our day",
  "we appreciate you",
  "let us know what you think",
  "what do you think?",
  "thoughts?",
  "happy to add context",
  "we're following the discussion",
  "we are following the discussion",
  "glad to add context",
];

function normalized(text: string): string {
  return text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ReplyCharacterContext {
  memory: CharacterMemory[];
  block: string;
}

/**
 * Loads the part of character memory that is relevant to one conversation:
 * the person, their previous exchanges and established positions on the topic.
 * It deliberately does not invent a relationship when there is none.
 */
export async function loadReplyCharacterContext(input: {
  brandId: string;
  author: string;
  authorHandle: string | null;
  topics: string[];
}): Promise<ReplyCharacterContext> {
  const memory = await loadCharacterMemory(input.brandId);
  const needle = `${input.author} ${input.authorHandle ?? ""}`
    .toLocaleLowerCase()
    .trim();
  const topicText = input.topics.join(" ");

  const relevant = memory
    .filter((item) => {
      if (item.kind === "relationship" || item.kind === "conversation") {
        const content = item.content.toLocaleLowerCase();
        return (
          (needle.length > 2 && content.includes(input.author.toLocaleLowerCase())) ||
          (input.authorHandle
            ? content.includes(input.authorHandle.toLocaleLowerCase())
            : false)
        );
      }

      if (
        item.kind === "opinion" ||
        item.kind === "theme" ||
        item.kind === "narrative" ||
        item.kind === "habit" ||
        item.kind === "joke"
      ) {
        return similarity(topicText, item.content) >= 0.12;
      }

      return false;
    })
    .slice(0, 8);

  const lines = relevant.map(
    (item) => `- [${item.kind}] ${item.content.slice(0, 300)}`,
  );

  return {
    memory: relevant,
    block:
      lines.length > 0
        ? lines.join("\n")
        : "No prior relationship. Treat this as a first conversation.",
  };
}

/**
 * Deterministic guard against the replies that make a brand sound like a
 * customer-service macro. It does not judge tone; it rejects content-free
 * acknowledgement, engagement bait and copy with no connection to the topic.
 */
export function assessReplyCandidate(
  text: string,
  input: { topics: string[]; brandName: string },
): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const clean = normalized(text);
  const lower = text.toLocaleLowerCase();

  if (!clean) {
    return { ok: false, reasons: ["The reply is empty."] };
  }

  const generic = GENERIC_REPLY_PATTERNS.find((phrase) =>
    lower.includes(phrase),
  );
  if (generic) {
    reasons.push(`It uses generic acknowledgement: “${generic}”.`);
  }

  if (
    /^(?:thanks|thank you|we appreciate|love this|great|nice|well said)[.! ]*$/i.test(
      text.trim(),
    )
  ) {
    reasons.push("It is only a compliment with no contribution.");
  }

  const anchors = [
    ...input.topics,
    input.brandName,
  ]
    .map((value) => normalized(value))
    .filter((value) => value.length >= 3);

  const hasAnchor = anchors.some((anchor) => clean.includes(anchor));
  const hasConcreteDetail = /\b(?:\d|today|yesterday|this week|because|instead|when|how|why|which|where)\b/i.test(
    text,
  );
  const isQuestionOrHelpRequest = /\?$/.test(text.trim());

  if (!hasAnchor && !hasConcreteDetail && !isQuestionOrHelpRequest) {
    reasons.push("It is not tied to the topic or a concrete detail.");
  }

  if (clean.split(" ").length < 5) {
    reasons.push("It is too thin to be a real contribution.");
  }

  return { ok: reasons.length === 0, reasons };
}
