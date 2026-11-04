import { createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../env";
import { HttpError } from "../lib/http-error";
import { isUniqueConstraintError } from "../lib/prisma-errors";
import { prisma } from "../lib/prisma";

const router = Router();

const mediaSchema = z
  .object({ caption: z.string().optional() })
  .passthrough();

const messageSchema = z
  .object({
    id: z.string(),
    from: z.string(),
    timestamp: z.string().optional(),
    type: z.string(),
    text: z.object({ body: z.string() }).passthrough().optional(),
    button: z.object({ text: z.string().optional() }).passthrough().optional(),
    interactive: z
      .object({
        button_reply: z
          .object({ title: z.string().optional() })
          .passthrough()
          .optional(),
        list_reply: z
          .object({ title: z.string().optional() })
          .passthrough()
          .optional(),
      })
      .passthrough()
      .optional(),
    image: mediaSchema.optional(),
    video: mediaSchema.optional(),
    document: z
      .object({
        caption: z.string().optional(),
        filename: z.string().optional(),
      })
      .passthrough()
      .optional(),
    audio: z.object({}).passthrough().optional(),
    location: z
      .object({
        name: z.string().optional(),
        address: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

type IncomingMessage = z.infer<typeof messageSchema>;

const webhookSchema = z
  .object({
    object: z.string(),
    entry: z.array(
      z
        .object({
          id: z.string().optional(),
          changes: z.array(
            z
              .object({
                field: z.string(),
                value: z
                  .object({
                    metadata: z
                      .object({ phone_number_id: z.string() })
                      .passthrough()
                      .optional(),
                    contacts: z
                      .array(
                        z
                          .object({
                            wa_id: z.string(),
                            profile: z
                              .object({ name: z.string().optional() })
                              .passthrough()
                              .optional(),
                          })
                          .passthrough(),
                      )
                      .optional(),
                    messages: z.array(messageSchema).optional(),
                    statuses: z
                      .array(
                        z
                          .object({
                            id: z.string(),
                            status: z.string(),
                            timestamp: z.string().optional(),
                          })
                          .passthrough(),
                      )
                      .optional(),
                  })
                  .passthrough(),
              })
              .passthrough(),
          ),
        })
        .passthrough(),
    ),
  })
  .passthrough();

const statusMap: Record<
  string,
  "SENT" | "DELIVERED" | "READ" | "FAILED"
> = {
  sent: "SENT",
  delivered: "DELIVERED",
  read: "READ",
  failed: "FAILED",
};

function extractBody(message: IncomingMessage): string {
  if (message.text?.body) return message.text.body;
  if (message.button?.text) return message.button.text;
  if (message.interactive?.button_reply?.title) {
    return message.interactive.button_reply.title;
  }
  if (message.interactive?.list_reply?.title) {
    return message.interactive.list_reply.title;
  }
  if (message.image?.caption) return message.image.caption;
  if (message.video?.caption) return message.video.caption;
  if (message.document?.caption) return message.document.caption;
  if (message.document?.filename) {
    return `[document] ${message.document.filename}`;
  }
  if (message.location?.name) return `[location] ${message.location.name}`;
  if (message.location?.address) {
    return `[location] ${message.location.address}`;
  }
  return `[${message.type}]`;
}

function verifySignature(
  rawBody: Buffer | undefined,
  signature: string | undefined,
): boolean {
  if (!env.WHATSAPP_APP_SECRET) return true;
  if (!signature) return false;

  const expected = `sha256=${createHmac("sha256", env.WHATSAPP_APP_SECRET)
    .update(rawBody ?? Buffer.from(""))
    .digest("hex")}`;

  const expectedBuffer = Buffer.from(expected);
  const signatureBuffer = Buffer.from(signature);

  if (expectedBuffer.length !== signatureBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, signatureBuffer);
}

/**
 * Meta webhook verification handshake.
 * https://developers.facebook.com/docs/graph-api/webhooks/getting-started
 */
router.get("/", async (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (
    mode !== "subscribe" ||
    typeof token !== "string" ||
    typeof challenge !== "string"
  ) {
    throw new HttpError(
      400,
      "Invalid WhatsApp verification request",
      "INVALID_WEBHOOK_REQUEST",
    );
  }

  const account = await prisma.whatsAppAccount.findFirst({
    where: { verifyToken: token },
    select: { id: true },
  });

  if (token !== env.WHATSAPP_VERIFY_TOKEN && !account) {
    throw new HttpError(403, "Webhook verification failed", "FORBIDDEN");
  }

  res.type("text/plain").send(challenge);
});

/**
 * Incoming messages and delivery status updates from Meta.
 */
router.post("/", async (req, res) => {
  const signature = req.header("x-hub-signature-256");

  if (!verifySignature(req.rawBody, signature)) {
    throw new HttpError(401, "Invalid webhook signature", "INVALID_SIGNATURE");
  }

  const payload = webhookSchema.parse(req.body);

  for (const entry of payload.entry) {
    for (const change of entry.changes) {
      if (change.field !== "messages") continue;
      await handleValue(change.value);
    }
  }

  res.status(200).json({ received: true });
});

type WebhookValue = z.infer<typeof webhookSchema>["entry"][number]["changes"][number]["value"];

async function handleValue(value: WebhookValue): Promise<void> {
  const phoneNumberId = value.metadata?.phone_number_id;

  if (!phoneNumberId) return;

  const account = await prisma.whatsAppAccount.findUnique({
    where: { phoneNumberId },
  });

  if (!account) {
    console.warn(
      `[whatsapp:webhook] No business is connected to phone number ID ${phoneNumberId}`,
    );
    return;
  }

  const businessId = account.businessId;

  if (value.statuses) {
    for (const status of value.statuses) {
      const mapped = statusMap[status.status];
      if (!mapped) continue;

      await prisma.message.updateMany({
        where: { waMessageId: status.id, businessId },
        data: { status: mapped },
      });
    }
  }

  if (!value.messages) return;

  const profileNames = new Map(
    (value.contacts ?? []).map((contact) => [
      contact.wa_id,
      contact.profile?.name,
    ]),
  );

  for (const message of value.messages) {
    try {
      const duplicate = await prisma.message.findUnique({
        where: { waMessageId: message.id },
        select: { id: true },
      });

      if (duplicate) continue;

      const waId = message.from;
      const profileName = profileNames.get(waId);
      const receivedAt = message.timestamp
        ? new Date(Number(message.timestamp) * 1000)
        : new Date();

      const contact = await prisma.contact.upsert({
        where: { businessId_waId: { businessId, waId } },
        create: {
          businessId,
          waId,
          name: profileName ?? `+${waId}`,
        },
        update: profileName ? { name: profileName } : {},
      });

      const conversation = await prisma.conversation.upsert({
        where: {
          businessId_contactId: {
            businessId,
            contactId: contact.id,
          },
        },
        create: {
          businessId,
          contactId: contact.id,
          status: "OPEN",
          unreadCount: 1,
          lastMessageAt: receivedAt,
        },
        update: {
          status: "OPEN",
          unreadCount: { increment: 1 },
          lastMessageAt: receivedAt,
        },
      });

      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          businessId,
          direction: "INBOUND",
          type: message.type,
          body: extractBody(message),
          status: "DELIVERED",
          waMessageId: message.id,
          createdAt: receivedAt,
        },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) continue;

      console.error(
        "[whatsapp:webhook] Failed to store incoming message",
        error,
      );
    }
  }
}

export { router as whatsappWebhookRouter };
