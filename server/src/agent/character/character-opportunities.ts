import type {
  ContentFormatType,
  ContentOpportunity,
  Platform,
  ResearchFinding,
  SocialBehaviorType,
} from "@alyph/shared";
import type {
  CharacterCandidateSeed,
  CharacterContext,
} from "./character.types";

const FRESH_CONVERSATION_MS = 48 * 60 * 60_000;

const FORMAT_TO_BEHAVIOR: Partial<Record<ContentFormatType, SocialBehaviorType>> =
  {
    opinion: "opinion",
    observation: "observation",
    educational: "educational",
    story: "story",
    product_insight: "update",
    behind_the_scenes: "story",
    industry_commentary: "opinion",
    conversation_starter: "community",
    prediction: "opinion",
    lesson: "educational",
    humor: "humor",
    reaction: "reaction",
    update: "update",
    community: "community",
    question: "question",
  };

function behaviorForFormat(
  format: ContentFormatType | undefined,
): SocialBehaviorType {
  return (format && FORMAT_TO_BEHAVIOR[format]) || "observation";
}

function behaviorsForOpportunity(
  opportunity: ContentOpportunity,
): SocialBehaviorType[] {
  const mapped = opportunity.formatOptions.map(behaviorForFormat);
  const fallback: SocialBehaviorType[] = ["observation", "opinion"];
  return [...new Set(mapped.length > 0 ? mapped : fallback)];
}

function findingBehaviors(finding: ResearchFinding): SocialBehaviorType[] {
  switch (finding.kind) {
    case "industry_development":
      return ["observation", "opinion", "question"];
    case "audience_conversation":
    case "recurring_discussion":
      return ["reaction", "observation", "question", "community"];
    case "audience_frustration":
      return ["observation", "opinion", "community"];
    case "competitor_observation":
      return ["observation", "opinion"];
    case "performance_pattern":
      return ["update", "story", "observation"];
    case "content_gap":
      return ["educational", "question", "opinion"];
    default:
      return ["observation"];
  }
}

function timelinessFor(expiresAt: string | null, now: Date): number {
  if (!expiresAt) return 0.75;
  const remaining = Date.parse(expiresAt) - now.getTime();
  if (!Number.isFinite(remaining)) return 0.75;
  if (remaining <= 0) return 0;
  if (remaining <= 24 * 60 * 60_000) return 1;
  if (remaining <= 3 * 86_400_000) return 0.85;
  if (remaining <= 7 * 86_400_000) return 0.65;
  return 0.45;
}

function allowedPlatforms(
  context: CharacterContext,
  preferred: Platform[],
): Platform[] {
  const publishable = new Set(
    context.accounts
      .filter((account) => account.canPublish)
      .map((account) => account.platform),
  );
  const intersection = preferred.filter((platform) => publishable.has(platform));
  if (intersection.length > 0) return intersection;
  return [...publishable];
}

/**
 * Turns existing evidence into character-shaped opportunities. A day is not a
 * candidate. There is no template here that says "post something at 09:00";
 * if the pool is empty the decision engine will stay quiet.
 */
export function discoverCharacterCandidates(
  context: CharacterContext,
  now = new Date(),
): CharacterCandidateSeed[] {
  const candidates: CharacterCandidateSeed[] = [];
  const opportunityEvidence = new Set(
    context.opportunities.flatMap((item) => item.evidenceFindingIds),
  );

  for (const opportunity of context.opportunities) {
    const platforms = allowedPlatforms(context, opportunity.platformFit);
    if (platforms.length === 0) continue;

    candidates.push({
      key: `opportunity:${opportunity.id}`,
      sourceType: "opportunity",
      sourceId: opportunity.id,
      title: opportunity.title,
      context: [
        opportunity.thesis,
        opportunity.whyNow,
        `Suggested angle: ${opportunity.suggestedAngle}`,
        `Objective: ${opportunity.objective}`,
      ].join("\n"),
      suggestedAngle: opportunity.suggestedAngle,
      evidenceRefs: [
        opportunity.id,
        ...opportunity.evidenceFindingIds,
      ],
      platformOptions: platforms,
      behaviorOptions: behaviorsForOpportunity(opportunity),
      relevance: opportunity.score,
      confidence: opportunity.confidence,
      timeliness: timelinessFor(opportunity.expiresAt, now),
      expiresAt: opportunity.expiresAt,
    });
  }

  for (const finding of context.findings) {
    if (opportunityEvidence.has(finding.id)) continue;
    const platforms = allowedPlatforms(context, []);
    if (platforms.length === 0) continue;

    candidates.push({
      key: `finding:${finding.id}`,
      sourceType: "finding",
      sourceId: finding.id,
      title: finding.title,
      context: [finding.summary, finding.angle ? `Angle: ${finding.angle}` : ""]
        .filter(Boolean)
        .join("\n"),
      suggestedAngle: finding.angle ?? finding.summary,
      evidenceRefs: [finding.id],
      platformOptions: platforms,
      behaviorOptions: findingBehaviors(finding),
      relevance: finding.relevance,
      confidence: finding.confidence,
      timeliness: timelinessFor(finding.expiresAt, now),
      expiresAt: finding.expiresAt,
    });
  }

  for (const conversation of context.conversations.slice(0, 12)) {
    const postedAt = Date.parse(conversation.postedAt);
    if (!Number.isFinite(postedAt)) continue;
    if (now.getTime() - postedAt > FRESH_CONVERSATION_MS) continue;
    if ((conversation.relevance ?? 0) < 0.35) continue;
    if ((conversation.opportunityScore ?? 0) < 0.4) continue;
    if (!allowedPlatforms(context, [conversation.platform]).includes(conversation.platform)) {
      continue;
    }

    candidates.push({
      key: `conversation:${conversation.id}`,
      sourceType: "conversation",
      sourceId: conversation.id,
      title: `Conversation with ${conversation.author}`,
      context: [
        `${conversation.author} posted on ${conversation.platform}: “${conversation.text}”`,
        conversation.intent ? `Intent: ${conversation.intent}` : "",
        conversation.topics.length > 0
          ? `Topics: ${conversation.topics.join(", ")}`
          : "",
        `Matched listening term: ${conversation.matchedKeyword}`,
      ]
        .filter(Boolean)
        .join("\n"),
      suggestedAngle:
        "React to the substance of the conversation without repeating the author's words or hijacking the thread.",
      evidenceRefs: [`mention:${conversation.id}`],
      platformOptions: [conversation.platform],
      behaviorOptions: ["reaction", "observation", "opinion", "question"],
      relevance: conversation.relevance ?? 0.5,
      confidence: Math.min(1, (conversation.opportunityScore ?? 0.5) + 0.2),
      timeliness: 0.95,
      expiresAt: new Date(postedAt + FRESH_CONVERSATION_MS).toISOString(),
    });
  }

  const durableMemory = context.memory
    .filter(
      (memory) =>
        (memory.kind === "opinion" ||
          memory.kind === "joke" ||
          memory.kind === "narrative") &&
        memory.confidence >= 0.6,
    )
    .slice(0, 4);
  const recentlyActed = context.recentDecisions.some(
    (decision) =>
      decision.decision !== "WAIT" &&
      now.getTime() - Date.parse(decision.createdAt) < 36 * 60 * 60_000,
  );

  // Durable thoughts are a fallback for continuity, not a daily content well.
  // They are only considered when there is no fresher evidence and the brand
  // has not already acted or prepared something in the last day and a half.
  for (const memory of candidates.length === 0 && !recentlyActed ? durableMemory : []) {
    const platforms = allowedPlatforms(context, []);
    if (platforms.length === 0) continue;

    candidates.push({
      key: `memory:${memory.kind}:${memory.key}`,
      sourceType: "memory",
      sourceId: `${memory.kind}:${memory.key}`,
      title: `Established ${memory.kind}: ${memory.key}`,
      context: memory.content,
      suggestedAngle:
        "Continue an established opinion or narrative only if there is a concrete new trigger. Do not restate it for the sake of posting.",
      evidenceRefs: [`memory:${memory.kind}:${memory.key}`],
      platformOptions: platforms,
      behaviorOptions:
        memory.kind === "joke"
          ? ["humor", "observation"]
          : memory.kind === "narrative"
            ? ["story", "observation", "update"]
            : ["opinion", "observation"],
      relevance: 0.55,
      confidence: memory.confidence,
      timeliness: 0.25,
      expiresAt: null,
    });
  }

  return candidates.slice(0, 24);
}
