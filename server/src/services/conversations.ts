import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

export function listConversations(
  businessId: string,
  options: {
    status?: string;
    search?: string;
    take?: number;
  } = {},
) {
  const where: Prisma.ConversationWhereInput = { businessId };

  if (options.status) {
    where.status = options.status;
  }

  if (options.search) {
    where.contact = {
      OR: [
        { name: { contains: options.search } },
        { waId: { contains: options.search } },
        { company: { contains: options.search } },
      ],
    };
  }

  return prisma.conversation.findMany({
    where,
    include: {
      contact: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { lastMessageAt: "desc" },
    take: options.take ?? 50,
  });
}

export async function getConversationDetail(
  businessId: string,
  conversationId: string,
) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, businessId },
    include: {
      contact: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 200,
      },
    },
  });

  if (!conversation) {
    return null;
  }

  return {
    ...conversation,
    messages: [...conversation.messages].reverse(),
  };
}
