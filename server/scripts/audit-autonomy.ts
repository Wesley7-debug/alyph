import { prisma } from "../src/infrastructure/database/prisma";

/**
 * Read-only report on how much of Alyph's own marketing is actually switched
 * on in this database: brand autonomy, agent and engagement policy, connected
 * accounts, listening, the content pipeline and the background workers.
 *
 *   npx tsx scripts/audit-autonomy.ts
 */

const line = (label: string) => console.log(`\n=== ${label} ===`);

async function safe(label: string, run: () => Promise<unknown>) {
  line(label);
  try {
    console.log(JSON.stringify(await run(), null, 2));
  } catch (error) {
    console.log(`FAILED: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (!user) {
    console.log("No user in this database.");
    return;
  }

  await safe("USER", async () => ({
    id: user.id,
    name: user.name,
    email: user.email,
    timezone: user.timezone,
    publishingWindowStart: user.publishingWindowStart,
  }));

  await safe("BRAND", () => prisma.brand.findUnique({ where: { userId: user.id } }));
  await safe("AGENT POLICY", () => prisma.agentPolicy.findUnique({ where: { userId: user.id } }));
  await safe("ENGAGEMENT POLICY", () => prisma.engagementPolicy.findUnique({ where: { userId: user.id } }));

  await safe("ACCOUNTS", () => prisma.socialAccount.findMany({
    where: { userId: user.id },
    select: {
      platform: true, handle: true, status: true, allowPublishing: true,
      allowComments: true, allowAnalytics: true, tokenExpiresAt: true,
      connectedAt: true,
    },
  }));

  await safe("LISTENING KEYWORDS", () => prisma.listeningKeyword.findMany({
    where: { userId: user.id },
    select: { value: true, isActive: true, platforms: true, lastSyncedAt: true },
  }));

  await safe("LAST LISTENING RUNS", () => prisma.listeningSyncRun.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 3,
  }));

  await safe("STRATEGIES", () => prisma.weeklyStrategy.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 4,
  }));

  await safe("POSTS BY STATUS", () => prisma.post.groupBy({ by: ["status"], where: { userId: user.id }, _count: { _all: true } }));

  await safe("NEXT SCHEDULED POSTS", () => prisma.post.findMany({
    where: { userId: user.id, scheduledFor: { gte: new Date() } },
    orderBy: { scheduledFor: "asc" },
    take: 5,
    select: { id: true, status: true, scheduledFor: true, body: true },
  }));

  await safe("POSTS NEVER PUBLISHED (past due)", () => prisma.post.findMany({
    where: { userId: user.id, scheduledFor: { lt: new Date() }, status: { notIn: ["PUBLISHED", "CANCELLED"] } },
    orderBy: { scheduledFor: "desc" },
    take: 5,
    select: { id: true, status: true, scheduledFor: true },
  }));

  await safe("PUBLICATIONS BY STATUS", () => prisma.postPublication.groupBy({ by: ["status"], where: { post: { userId: user.id } }, _count: { _all: true } }));

  await safe("RECENT PUBLISH FAILURES", () => prisma.postPublication.findMany({
    where: { post: { userId: user.id }, status: { in: ["FAILED", "NEEDS_REVIEW"] } },
    orderBy: { updatedAt: "desc" },
    take: 5,
    select: { status: true, accountHandle: true, lastErrorMessage: true, updatedAt: true },
  }));

  await safe("AGENT TASKS BY STATUS", () => prisma.agentTask.groupBy({ by: ["status"], where: { userId: user.id }, _count: { _all: true } }));

  await safe("AGENT ACTIONS BY STATUS", () => prisma.agentAction.groupBy({ by: ["status"], where: { userId: user.id }, _count: { _all: true } }));

  await safe("ENGAGEMENT ITEMS BY STATUS", () => prisma.engagementItem.groupBy({ by: ["status"], where: { userId: user.id }, _count: { _all: true } }));

  await safe("REPLIES PUBLISHED", () => prisma.engagementReply.count({ where: { userId: user.id, publishedAt: { not: null } } }));

  await safe("WORKER HEARTBEATS", () => prisma.workerHeartbeat.findMany({
    orderBy: { updatedAt: "desc" },
    take: 12,
  }));

  await safe("RECENT MONITORING EVENTS", () => prisma.monitoringEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: 8,
  }));

  await safe("KEEP ALIVE PINGS", () => prisma.keepAlivePing.findMany({
    orderBy: { createdAt: "desc" },
    take: 3,
  }));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
