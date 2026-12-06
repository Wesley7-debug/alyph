import assert from "node:assert/strict";
import { registerAiProvider } from "../src/integrations/ai/providers";
import "../src/integrations/social-platforms/providers/register";
import { prisma } from "../src/infrastructure/database/prisma";
import { nextMondayDateKey } from "../src/infrastructure/time/timezone";
import {
  approveStrategy,
  generateStrategy,
  planStrategy,
} from "../src/features/core/strategies/strategies.service";

const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const fakeStrategy = JSON.stringify({
  summary:
    "A focused two-post week that introduces the product and shares one practical insight.",
  objectives: ["Introduce the core offer", "Start a useful conversation"],
  pillars: ["Product", "Insight"],
  platforms: ["x", "bluesky"],
  recommendedFrequency: 2,
  slots: [
    {
      dayOfWeek: 1,
      time: "10:00",
      platform: "x",
      pillar: "Product",
      objective: "Explain the core offer",
      topic: "A calmer way to plan social",
      angle: "Show the workflow, not a feature list",
      format: "single-image",
      caption:
        "Planning social should not take a whole afternoon. Here is the workflow we use to turn one clear idea into a week of posts.",
      hashtags: ["socialmedia"],
      mediaIntent: "image",
      mediaTags: ["product"],
    },
    {
      dayOfWeek: 3,
      time: "11:00",
      platform: "bluesky",
      pillar: "Insight",
      objective: "Share a practical lesson",
      topic: "One lesson from a week of publishing",
      angle: "Specific, useful and honest",
      format: "text",
      caption:
        "A useful lesson from last week: the best post was also the simplest one. Clear beats clever when you are trying to be understood.",
      hashtags: [],
      mediaIntent: "none",
      mediaTags: [],
    },
  ],
});

registerAiProvider({
  id: "intelligence-smoke",
  async generate() {
    return {
      provider: "intelligence-smoke",
      model: "deterministic-test",
      text: fakeStrategy,
    };
  },
});

async function main() {
  const userId = `smoke-user-${stamp}`;
  const xDid = `did:smoke:x:${stamp}`;
  const blueskyDid = `did:smoke:bluesky:${stamp}`;

  try {
    await prisma.user.create({
      data: {
        id: userId,
        email: `intelligence-smoke-${stamp}@example.com`,
        name: "Intelligence Smoke",
        timezone: "UTC",
      },
    });

    await prisma.brand.create({
      data: {
        userId,
        name: "Smoke Studio",
        description: "A small studio that helps teams publish better social content.",
        industry: "Creative services",
        audience: "Founders and small marketing teams",
        voice: "Calm, practical and specific",
        offerings: ["Social strategy", "Content planning"],
        objectives: ["Book discovery calls", "Publish consistently"],
        summary: "Practical social systems for small teams.",
        pillars: ["Product", "Insight", "Behind the scenes"],
        values: ["Clarity", "Usefulness"],
      },
    });

    await prisma.socialAccount.createMany({
      data: [
        {
          userId,
          platform: "x",
          did: xDid,
          handle: "@smokestudio",
          pdsUrl: "https://x.com",
          scope: "tweet.read tweet.write users.read",
          status: "CONNECTED",
          allowPublishing: true,
        },
        {
          userId,
          platform: "bluesky",
          did: blueskyDid,
          handle: "smokestudio.bsky.social",
          pdsUrl: "https://bsky.social",
          scope: "atproto transition:generic",
          status: "CONNECTED",
          allowPublishing: true,
        },
      ],
    });

    await prisma.oAuthSession.createMany({
      data: [
        {
          did: xDid,
          encryptedSession: "smoke-session",
          tokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          did: blueskyDid,
          encryptedSession: "smoke-session",
          tokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      ],
    });

    const asset = await prisma.contentAsset.create({
      data: {
        userId,
        kind: "image",
        bucketKey: `smoke/${stamp}/product.jpg`,
        contentType: "image/jpeg",
        sizeBytes: 12_345,
        originalName: "product.jpg",
        altText: "A product hero image",
        tags: ["product", "launch"],
        description: "A product hero image for launch posts.",
        category: "Product",
        campaign: "Smoke launch",
        campaignEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const strategy = await generateStrategy(userId, {
      weekOf: nextMondayDateKey("UTC"),
      postsPerWeek: 2,
      platforms: ["x", "bluesky"],
    });

    assert.equal(strategy.slots.length, 2);
    assert.equal(strategy.status, "PROPOSED");
    assert(
      strategy.slots.some((slot) => slot.media.some((item) => item.assetId === asset.id)),
      "the image slot should use the matching library asset",
    );

    const approval = await approveStrategy(userId, strategy.id);

    assert.equal(approval.planning.created, 2);
    assert.equal(approval.planning.scheduled, 2);
    assert.equal(approval.planning.drafts, 0);
    assert.equal(approval.strategy.status, "PLANNED");

    const posts = await prisma.post.findMany({
      where: { userId },
      include: { publications: true, mediaAttachments: true },
    });

    assert.equal(posts.length, 2);
    assert(posts.every((post) => post.status === "SCHEDULED"));
    assert(posts.every((post) => post.publications.length === 1));
    assert(posts.some((post) => post.mediaAttachments.length === 1));

    const slots = await prisma.strategySlot.findMany({
      where: { strategyId: strategy.id },
    });

    assert(slots.every((slot) => slot.postId !== null));
    assert(slots.every((slot) => slot.status === "READY"));

    assert.equal(
      await prisma.mediaUsage.count({ where: { contentAssetId: asset.id } }),
      0,
      "draft or scheduled posts must not count as media usage",
    );

    const replan = await planStrategy(userId, strategy.id);
    assert.equal(replan.created, 0, "planning again must be idempotent");

    console.log("Intelligence smoke test passed.");
    console.log(`Strategy: ${strategy.id}`);
    console.log(`Slots: ${strategy.slots.length}`);
    console.log(`Posts created: ${approval.planning.created}`);
    console.log(`Scheduled: ${approval.planning.scheduled}`);
    console.log("Media usage before publication: 0");
  } finally {
    await prisma.weeklyStrategy.deleteMany({ where: { userId } });
    await prisma.post.deleteMany({ where: { userId } });
    await prisma.contentAsset.deleteMany({ where: { userId } });
    await prisma.socialAccount.deleteMany({ where: { userId } });
    await prisma.brand.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.oAuthSession.deleteMany({
      where: { did: { in: [xDid, blueskyDid] } },
    });
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.stack ?? error.message : String(error),
  );
  process.exitCode = 1;
});
