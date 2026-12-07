import assert from "node:assert/strict";
import {
  claimAction,
  executeEligibleActions,
} from "../src/agent/agent.execution.service";
import { prisma } from "../src/infrastructure/database/prisma";

/**
 * Verifies the Autopilot hand without ever sending anything:
 * a high-risk proposal must stay a proposal, untouched, while execution runs.
 * Run with AGENT_DRY_RUN=false; the row is deleted afterwards.
 */
async function main() {
  const policy = await prisma.agentPolicy.findFirst({
    where: { enabled: true },
  });
  assert(policy, "expected an enabled agent policy in this database");
  assert.equal(policy.mode, "autopilot", "expected autopilot agent mode");

  const brand = await prisma.brand.findFirst({
    where: { id: policy.brandId, userId: policy.userId },
    select: { autonomyMode: true, user: { select: { timezone: true } } },
  });
  assert(brand, "expected the brand to exist");
  assert.equal(
    brand.autonomyMode,
    "autopilot",
    "expected brand Autopilot so execution is allowed to run",
  );

  const held = await prisma.agentAction.create({
    data: {
      userId: policy.userId,
      brandId: policy.brandId,
      observationKey: `verify:hold:${Date.now()}`,
      observation: {
        key: "verify:hold",
        platform: "x",
        kind: "mention",
        externalId: "verify-hold-000",
        author: "Verification",
        authorHandle: "verify",
        text: "How do I reset my password?",
        url: "https://example.com/verify-hold",
        observedAt: new Date().toISOString(),
        sourcePublishedAt: new Date().toISOString(),
        metrics: null,
        payload: null,
      },
      actionType: "reply",
      status: "PROPOSED",
      risk: "high",
      rationale: "Verification row: a complaint is important and needs a person.",
      targetPlatform: "x",
      targetExternalId: "verify-hold-000",
    },
  });

  try {
    const summary = await executeEligibleActions(policy.userId, policy.brandId);
    console.log("summary:", JSON.stringify(summary));

    const row = await prisma.agentAction.findUniqueOrThrow({
      where: { id: held.id },
    });
    assert.equal(row.status, "PROPOSED", "an important proposal must be held");
    assert.equal(row.approvedAt, null, "nothing may claim an important proposal");
    assert.equal(row.executedAt, null, "nothing may execute an important proposal");

    if (summary) {
      assert.equal(summary.executed, 0, "no reply may be sent by this check");
      assert(summary.held >= 1, "the important proposal must be reported as held");
    }

    // The operator claim is atomic: two callers cannot both win it.
    assert.equal(await claimAction(held.id, "operator"), true);
    assert.equal(await claimAction(held.id, "operator"), false);

    console.log("Autopilot held the important proposal; claim is atomic.");
  } finally {
    await prisma.agentAction.delete({ where: { id: held.id } });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
