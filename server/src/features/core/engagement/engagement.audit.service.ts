import type { Prisma } from "@prisma/client";
import { prisma } from "../../../infrastructure/database/prisma";

export interface AuditInput {
  userId: string;
  brandId: string;
  engagementItemId?: string | null;
  mentionId?: string | null;
  recommendationId?: string | null;
  actorType?: "ai" | "user" | "system";
  actorUserId?: string | null;
  action: string;
  summary?: string;
  details?: Record<string, unknown> | null;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  await prisma.engagementAuditEvent.create({
    data: {
      userId: input.userId,
      brandId: input.brandId,
      engagementItemId: input.engagementItemId ?? null,
      mentionId: input.mentionId ?? null,
      recommendationId: input.recommendationId ?? null,
      actorType: input.actorType ?? "system",
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      summary: input.summary ?? "",
      details: (input.details ?? undefined) as
        | Prisma.InputJsonValue
        | undefined,
    },
  });
}
