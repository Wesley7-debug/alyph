import type {
  ActivityPoint,
  DashboardResponse,
} from "@alyph/shared";
import { Router } from "express";
import { prisma } from "../lib/prisma";
import {
  toConversationSummary,
  toWhatsAppSummary,
} from "../lib/serializers";
import { listConversations } from "../services/conversations";
import { requireAuth } from "../middleware/auth";
import { requireBusiness } from "../middleware/business";

const router = Router();

router.use(requireAuth, requireBusiness);

router.get("/", async (req, res) => {
  const businessId = req.business!.id;
  const now = new Date();
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const activityStart = new Date(todayStart);
  activityStart.setUTCDate(activityStart.getUTCDate() - 6);

  const [
    contacts,
    openConversations,
    unread,
    messagesToday,
    recentMessages,
    whatsapp,
    recentConversations,
  ] = await Promise.all([
    prisma.contact.count({ where: { businessId } }),
    prisma.conversation.count({
      where: { businessId, status: "OPEN" },
    }),
    prisma.conversation.aggregate({
      where: { businessId, status: { not: "CLOSED" } },
      _sum: { unreadCount: true },
    }),
    prisma.message.count({
      where: { businessId, createdAt: { gte: todayStart } },
    }),
    prisma.message.findMany({
      where: { businessId, createdAt: { gte: activityStart } },
      select: { createdAt: true, direction: true },
    }),
    prisma.whatsAppAccount.findUnique({ where: { businessId } }),
    listConversations(businessId, { take: 5 }),
  ]);

  const activity: ActivityPoint[] = [];

  for (let index = 0; index < 7; index += 1) {
    const date = new Date(activityStart);
    date.setUTCDate(date.getUTCDate() + index);
    activity.push({
      date: date.toISOString().slice(0, 10),
      inbound: 0,
      outbound: 0,
    });
  }

  const byDate = new Map(activity.map((point) => [point.date, point]));

  for (const message of recentMessages) {
    const point = byDate.get(message.createdAt.toISOString().slice(0, 10));
    if (!point) continue;

    if (message.direction === "INBOUND") {
      point.inbound += 1;
    } else {
      point.outbound += 1;
    }
  }

  const payload: DashboardResponse = {
    stats: {
      contacts,
      openConversations,
      unreadMessages: unread._sum.unreadCount ?? 0,
      messagesToday,
    },
    activity,
    recentConversations: recentConversations.map(toConversationSummary),
    whatsapp: toWhatsAppSummary(whatsapp),
  };

  res.json(payload);
});

export { router as dashboardRouter };
