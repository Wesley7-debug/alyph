import assert from "node:assert/strict";
import type {
  AiCharacterCandidate,
  CharacterCandidateSeed,
  CharacterContext,
} from "../src/agent/character/character.types";
import {
  chooseBestCharacterEvaluation,
  evaluateCharacterCandidate,
} from "../src/agent/character/character-decision";
import { discoverCharacterCandidates } from "../src/agent/character/character-opportunities";
import { assessReplyCandidate } from "../src/agent/character/conversation-intelligence";

function baseContext(now: Date): CharacterContext {
  return {
    generatedAt: now.toISOString(),
    timezone: "UTC",
    brand: {
      id: "brand-character-test",
      name: "Ledgerline",
      description: "A calm planning tool for independent studios.",
      industry: "software",
      audience: "independent studio owners",
      voice: "direct, dry, specific",
      personality: "observant and quietly funny",
      summary: "Ledgerline helps small studios plan work without a noisy calendar.",
      pillars: ["calm planning", "studio operations"],
      values: ["clarity", "craft"],
      offerings: ["planning workspace"],
      objectives: ["be useful without posting filler"],
      autonomyMode: "autopilot",
    },
    profile: {
      summary: "A calm, specific studio-planning brand.",
      voice: {
        signature: "Short, concrete observations with a dry edge.",
        tone: ["measured", "warm"],
        rhythm: "short sentences",
        sentenceStyle: "plain",
        pointOfView: "we",
        emojiUse: "rare",
        callToActionStyle: "none",
      },
      beliefs: ["Small studios need fewer tools, not more dashboards."],
      disagreements: ["Weekly planning should not become a content quota."],
      humor: {
        style: "Dry observations about studio chaos.",
        boundaries: ["Never punch down."],
      },
      vocabulary: {
        signature: ["studio", "workflow", "calm"],
        avoid: ["game-changer", "unlock"],
      },
      confidence: { level: "measured", rules: ["Prefer evidence."] },
      audience: {
        who: "independent studio owners",
        frustrations: ["too many planning tools"],
        interests: ["craft", "workflow"],
        aspirations: ["calmer weeks"],
        objections: ["another dashboard"],
      },
      differentiation: ["Planning is treated as editorial judgement, not volume."],
      topics: {
        natural: ["studio workflow", "planning", "client work"],
        never: ["politics", "medical advice"],
      },
      contentBoundaries: ["No invented client stories."],
      antiPatterns: ["generic productivity advice"],
    },
    antiPatterns: ["generic productivity advice"],
    memory: [
      {
        id: "memory-1",
        kind: "opinion",
        key: "belief:fewer-tools",
        content: "Small studios need fewer tools, not more dashboards.",
        metadata: null,
        confidence: 0.8,
        evidenceCount: 1,
        source: "brand_profile",
        firstSeenAt: now.toISOString(),
        lastSeenAt: now.toISOString(),
        expiresAt: null,
      },
    ],
    recentDecisions: [],
    recentPosts: [],
    findings: [],
    opportunities: [],
    conversations: [],
    accounts: [
      {
        id: "account-x",
        platform: "x",
        handle: "ledgerline",
        canPublish: true,
      },
    ],
    policy: {
      mode: "autopilot",
      allowedActions: ["post"],
      quietHoursStart: null,
      quietHoursEnd: null,
      maxActionsPerDay: 12,
    },
  };
}

const dayScenarios = [
  {
    behavior: "observation" as const,
    topic: "the folder of unfinished briefs",
    caption:
      "Three unfinished briefs are open in the studio folder. The work is not blocked by software; it is blocked by one unanswered client question.",
  },
  {
    behavior: "humor" as const,
    topic: "calendar Tetris",
    caption:
      "The studio calendar just played Tetris with a dentist appointment and a print deadline. Somehow the printer still won.",
  },
  {
    behavior: "opinion" as const,
    topic: "planning as judgement",
    caption:
      "A weekly plan is editorial judgement, not a race to fill every slot. Fewer, better decisions are easier to defend to a client.",
  },
  {
    behavior: "question" as const,
    topic: "client feedback loops",
    caption:
      "What is the smallest piece of client feedback that has actually changed a project in your studio? Not the survey — the one sentence.",
  },
  {
    behavior: "reaction" as const,
    topic: "tool sprawl",
    caption:
      "Another studio tool launched today with four dashboards. The useful part is one shared queue; the rest is a second place to check.",
  },
  {
    behavior: "update" as const,
    topic: "weekly review",
    caption:
      "We changed the weekly review to one page: what moved, what stalled, and the single question blocking each stalled item. The meeting is shorter.",
  },
];

const start = new Date("2026-01-05T09:00:00.000Z");
const context = baseContext(start);
const selectedBehaviors: string[] = [];
let waited = false;

for (let day = 0; day < 7; day += 1) {
  const now = new Date(start.getTime() + day * 25 * 60 * 60_000);
  context.generatedAt = now.toISOString();

  if (day === 6) {
    // No new signal: only a recycled educational angle. The character must not
    // invent a seventh reason to publish.
    const previous = context.recentPosts[0];
    const seed: CharacterCandidateSeed = {
      key: `finding:recycled`,
      sourceType: "finding",
      sourceId: "finding-recycled",
      title: "Repeat the same lesson",
      context: previous?.body ?? "A lesson already published.",
      suggestedAngle: "Say it again in slightly different words.",
      evidenceRefs: ["finding-recycled"],
      platformOptions: ["x"],
      behaviorOptions: ["educational"],
      relevance: 0.45,
      confidence: 0.55,
      timeliness: 0.2,
      expiresAt: null,
    };
    context.findings.push({
      id: "finding-recycled",
      kind: "content_gap",
      title: seed.title,
      summary: seed.context,
      angle: seed.suggestedAngle,
      topics: ["planning"],
      evidence: [],
      sourceKinds: ["observation"],
      confidence: 0.55,
      relevance: 0.45,
      observedAt: now.toISOString(),
      expiresAt: null,
    });
    const candidate: AiCharacterCandidate = {
      behaviorType: "educational",
      platform: "x",
      topic: "planning",
      angle: "Repeat the lesson",
      caption: previous?.body ?? "A lesson already published.",
      whyNow: "No new reason.",
      rationale: "Repeat the old lesson.",
      evidenceRefs: [seed.evidenceRefs[0]],
      sourceKey: seed.key,
      confidence: 0.55,
      risk: "low",
      memoryWrites: [],
    };
    const evaluation = evaluateCharacterCandidate({
      context,
      candidate,
      seed,
    });
    assert.equal(evaluation.recommendation, "WAIT");
    waited = true;
    continue;
  }

  const scenario = dayScenarios[day]!;
  const findingId = `finding-${day}`;
  const distinctSeed: CharacterCandidateSeed = {
    key: `finding:${findingId}`,
    sourceType: "finding",
    sourceId: findingId,
    title: scenario.topic,
    context: scenario.caption,
    suggestedAngle: scenario.caption,
    evidenceRefs: [findingId],
    platformOptions: ["x"],
    behaviorOptions: [scenario.behavior, "educational"],
    relevance: 0.86,
    confidence: 0.82,
    timeliness: 0.85,
    expiresAt: null,
  };
  const educationalId = `finding-education-${day}`;
  const educationalSeed: CharacterCandidateSeed = {
    key: `finding:${educationalId}`,
    sourceType: "finding",
    sourceId: educationalId,
    title: "A planning lesson",
    context: "Explain a general planning lesson.",
    suggestedAngle: "Teach the framework.",
    evidenceRefs: [educationalId],
    platformOptions: ["x"],
    behaviorOptions: ["educational"],
    relevance: 0.7,
    confidence: 0.62,
    timeliness: 0.6,
    expiresAt: null,
  };

  context.findings.push(
    {
      id: findingId,
      kind: "audience_conversation",
      title: scenario.topic,
      summary: scenario.caption,
      angle: scenario.caption,
      topics: [scenario.topic],
      evidence: [],
      sourceKinds: ["observation"],
      confidence: 0.82,
      relevance: 0.86,
      observedAt: now.toISOString(),
      expiresAt: null,
    },
    {
      id: educationalId,
      kind: "content_gap",
      title: educationalSeed.title,
      summary: educationalSeed.context,
      angle: educationalSeed.suggestedAngle,
      topics: ["planning"],
      evidence: [],
      sourceKinds: ["observation"],
      confidence: 0.62,
      relevance: 0.7,
      observedAt: now.toISOString(),
      expiresAt: null,
    },
  );

  const candidates: Array<{
    candidate: AiCharacterCandidate;
    seed: CharacterCandidateSeed;
  }> = [
    {
      seed: distinctSeed,
      candidate: {
        behaviorType: scenario.behavior,
        platform: "x",
        topic: scenario.topic,
        angle: scenario.caption,
        caption: scenario.caption,
        whyNow: `A concrete studio moment from today: ${scenario.topic}.`,
        rationale: "This is a specific observation, not a scheduled lesson.",
        evidenceRefs: [findingId],
        sourceKey: distinctSeed.key,
        confidence: 0.82,
        risk: "low",
        memoryWrites: [],
      },
    },
    {
      seed: educationalSeed,
      candidate: {
        behaviorType: "educational",
        platform: "x",
        topic: "planning",
        angle: "Teach the framework",
        caption: `A useful framework for independent studios: clarify the next decision before adding another planning surface to the workflow.`,
        whyNow: "A framework is always relevant.",
        rationale: "Teach the lesson.",
        evidenceRefs: [educationalId],
        sourceKey: educationalSeed.key,
        confidence: 0.62,
        risk: "low",
        memoryWrites: [],
      },
    },
  ];

  const evaluations = candidates.map(({ candidate, seed }) =>
    evaluateCharacterCandidate({ context, candidate, seed }),
  );
  const actionable = evaluations.filter(
    (evaluation) => evaluation.recommendation !== "WAIT",
  );
  const chosen = chooseBestCharacterEvaluation(actionable);
  assert.ok(chosen, `day ${day} should produce an actionable candidate`);

  selectedBehaviors.push(chosen.behaviorType);
  context.recentDecisions.push({
    decision: chosen.recommendation,
    behaviorType: chosen.behaviorType,
    sourceType: chosen.sourceType,
    sourceId: chosen.sourceId,
    topic: chosen.topic,
    angle: chosen.angle,
    platform: chosen.platform,
    createdAt: now.toISOString(),
    score: chosen.score,
  });
  context.recentPosts.push({
    platform: chosen.platform,
    body: chosen.caption,
    publishedAt: now.toISOString(),
    formatType: chosen.behaviorType,
    topic: chosen.topic,
    pillar: null,
    externalUrl: null,
    engagementRate: null,
  });
}

assert.equal(waited, true, "one day must end in an explicit WAIT decision");
assert.ok(
  new Set(selectedBehaviors).size >= 4,
  `expected at least four behaviours, got ${selectedBehaviors.join(", ")}`,
);
assert.ok(
  selectedBehaviors.filter((behavior) => behavior === "educational").length <= 2,
  "the week leaned too heavily on educational posts",
);

const emptyContext = baseContext(start);
emptyContext.memory = [];
assert.deepEqual(
  discoverCharacterCandidates(emptyContext, start),
  [],
  "a brand with no evidence and no durable character memory must have no candidate",
);

const generic = assessReplyCandidate("Thanks for sharing! Great point.", {
  topics: ["pricing"],
  brandName: "Ledgerline",
});
assert.equal(generic.ok, false);

const specific = assessReplyCandidate(
  "The studio plan now starts with one client question because that is the actual blocker; the rest of the checklist can wait.",
  { topics: ["studio planning"], brandName: "Ledgerline" },
);
assert.equal(specific.ok, true);

console.log("Character engine acceptance test passed.");
console.log(`Behaviours: ${selectedBehaviors.join(", ")}`);
console.log("No-publish day: 7");
