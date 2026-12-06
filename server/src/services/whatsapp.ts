import { randomUUID } from "node:crypto";
import type { WhatsAppAccount } from "@prisma/client";
import { env } from "../env";
import { HttpError } from "../lib/http-error";

interface SendResult {
  waMessageId: string;
  simulated: boolean;
}

interface MetaSendResponse {
  messages?: Array<{ id?: string }>;
  error?: { message?: string };
}

/**
 * Sends a text message through the WhatsApp Cloud API.
 *
 * When no phone number ID / access token is configured (or
 * WHATSAPP_DEMO_MODE=true), the message is logged and given a local ID so the
 * inbox is fully usable without Meta credentials.
 */
export async function sendWhatsAppText(input: {
  account: WhatsAppAccount | null;
  to: string;
  body: string;
}): Promise<SendResult> {
  const { account, to, body } = input;

  const demoMode =
    env.WHATSAPP_DEMO_MODE === "true" ||
    !account?.phoneNumberId ||
    !account.accessToken;

  if (demoMode) {
    console.log(`[whatsapp:demo] -> +${to}: ${body}`);
    return { waMessageId: `demo_${randomUUID()}`, simulated: true };
  }

  const response = await fetch(
    `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${account.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${account.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: {
          preview_url: false,
          body,
        },
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );

  const payload = (await response
    .json()
    .catch(() => null)) as MetaSendResponse | null;

  if (!response.ok) {
    const detail =
      payload?.error?.message ??
      `WhatsApp responded with status ${response.status}`;

    throw new HttpError(
      502,
      `WhatsApp could not send that message: ${detail}`,
      "WHATSAPP_SEND_FAILED",
    );
  }

  const waMessageId = payload?.messages?.[0]?.id;

  if (!waMessageId) {
    throw new HttpError(
      502,
      "WhatsApp did not return a message ID",
      "WHATSAPP_SEND_FAILED",
    );
  }

  return { waMessageId, simulated: false };
}
