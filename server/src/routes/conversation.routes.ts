import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error";
import { prisma } from "../lib/prisma";
import {
  toConversationDetail,
  toConversationSummary,
  toMessage,
} from "../lib/serializers";
import {
  getConversationDetail,
  listConversations,
} from "../services/conversations";
import { sendWhatsAppText } from "../services/whatsapp";
import { requireAuth } from "../middleware/auth";
import { requireBusiness } from "../middleware/business";

const router = Router();

router.use(requireAuth, requireBusiness);

const listQuerySchema = z.object({
  status: z.enum(["OPEN", "PENDING", "CLOSED"]).optional(),
  search: z.string().trim().max(120).optional(),
});

const sendMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write a message first")
    .max(4096, "WhatsApp messages are limited to 4096 characters"),
});

const updateConversationSchema = z.object({
  status: z.enum(["OPEN", "PENDING", "CLOSED"]),
});

const createConversationSchema = z.object({
  contactId: z.string().min(1),
});

async function findConversation(businessId: string, id: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id, businessId },
    include: {
      contact: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!conversation) {
    throw new HttpError(
      404,
      "Conversation not found",
      "CONVERSATION_NOT_FOUND",
    );
  }

  return conversation;
}

router.get("/", async (req, res) => {
  const query = listQuerySchema.parse(req.query);

  const conversations = await listConversations(req.business!.id, {
    status: query.status,
    search: query.search,
  });

  res.json({
    conversations: conversations.map(toConversationSummary),
  });
});

router.post("/", async (req, res) => {
  const data = createConversationSchema.parse(req.body);
  const businessId = req.business!.id;

  const contact = await prisma.contact.findFirst({
    where: { id: data.contactId, businessId },
  });

  if (!contact) {
    throw new HttpError(404, "Contact not found", "CONTACT_NOT_FOUND");
  }

  const conversation = await prisma.conversation.upsert({
    where: {
      businessId_contactId: { businessId, contactId: contact.id },
    },
    create: {
      businessId,
      contactId: contact.id,
      status: "OPEN",
    },
    update: {
      status: "OPEN",
    },
    include: {
      contact: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  res.json({ conversation: toConversationSummary(conversation) });
});

router.get("/:conversationId", async (req, res) => {
  const conversation = await getConversationDetail(
    req.business!.id,
    req.params.conversationId,
  );

  if (!conversation) {
    throw new HttpError(
      404,
      "Conversation not found",
      "CONVERSATION_NOT_FOUND",
    );
  }

  res.json({ conversation: toConversationDetail(conversation) });
});

router.patch("/:conversationId", async (req, res) => {
  const data = updateConversationSchema.parse(req.body);
  const conversation = await findConversation(
    req.business!.id,
    req.params.conversationId,
  );

  const updated = await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      status: data.status,
      ...(data.status === "CLOSED" ? { unreadCount: 0 } : {}),
    },
    include: {
      contact: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  res.json({ conversation: toConversationSummary(updated) });
});

router.post("/:conversationId/read", async (req, res) => {
  const result = await prisma.conversation.updateMany({
    where: {
      id: req.params.conversationId,
      businessId: req.business!.id,
    },
    data: { unreadCount: 0 },
  });

  if (result.count === 0) {
    throw new HttpError(
      404,
      "Conversation not found",
      "CONVERSATION_NOT_FOUND",
    );
  }

  res.status(204).end();
});

router.post("/:conversationId/messages", async (req, res) => {
  const data = sendMessageSchema.parse(req.body);
  const businessId = req.business!.id;

  const conversation = await prisma.conversation.findFirst({
    where: { id: req.params.conversationId, businessId },
    include: { contact: true },
  });

  if (!conversation) {
    throw new HttpError(
      404,
      "Conversation not found",
      "CONVERSATION_NOT_FOUND",
    );
  }

  const account = await prisma.whatsAppAccount.findUnique({
    where: { businessId },
  });

  let result;

  try {
    result = await sendWhatsAppText({
      account,
      to: conversation.contact.waId,
      body: data.body,
    });
  } catch (error) {
    const failed = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        businessId,
        direction: "OUTBOUND",
        type: "text",
        body: data.body,
        status: "FAILED",
        error: error instanceof Error ? error.message : "Unknown error",
      },
    });

    if (error instanceof HttpError) {
      throw new HttpError(error.status, error.message, error.code, {
        message: toMessage(failed),
      });
    }

    throw error;
  }

  const message = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      businessId,
      direction: "OUTBOUND",
      type: "text",
      body: data.body,
      status: "SENT",
      waMessageId: result.waMessageId,
    },
  });

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      lastMessageAt: message.createdAt,
      status: "OPEN",
      unreadCount: 0,
    },
  });

  res.status(201).json({
    message: toMessage(message),
    simulated: result.simulated,
  });
});

export { router as conversationRouter };
