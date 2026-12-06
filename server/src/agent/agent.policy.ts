import type {
  AgentPolicy as PrismaAgentPolicy,
  Brand,
} from "@prisma/client";
import type {
  AgentActionType,
  AgentMode,
  AgentPolicy as AgentPolicyDto,
} from "@alyph/shared";
import { AGENT_ACTION_TYPES, AGENT_MODES } from "@alyph/shared";
import { prisma } from "../infrastructure/database/prisma";
import { HttpError } from "../infrastructure/errors/http-error";

export function toAgentMode(value: string): AgentMode {
  return AGENT_MODES.includes(value as AgentMode)
    ? (value as AgentMode)
    : "shadow";
}

function toAgentActionTypes(values: string[]): AgentActionType[] {
  return values.filter((value): value is AgentActionType =>
    AGENT_ACTION_TYPES.includes(value as AgentActionType),
  );
}

export function toAgentPolicy(row: PrismaAgentPolicy): AgentPolicyDto {
  return {
    enabled: row.enabled,
    mode: toAgentMode(row.mode),
    observeIntervalMinutes: row.observeIntervalMinutes,
    analyzeIntervalMinutes: row.analyzeIntervalMinutes,
    maxActionsPerHour: row.maxActionsPerHour,
    maxActionsPerDay: row.maxActionsPerDay,
    maxProposalsPerRun: row.maxProposalsPerRun,
    allowedActions: toAgentActionTypes(row.allowedActions),
    quietHoursStart: row.quietHoursStart,
    quietHoursEnd: row.quietHoursEnd,
    lastObservedAt: row.lastObservedAt?.toISOString() ?? null,
    lastAnalyzedAt: row.lastAnalyzedAt?.toISOString() ?? null,
  };
}

/** Resolves the single brand owned by this user. */
export async function requireBrand(
  userId: string,
  brandId?: string,
): Promise<Brand> {
  const brand = brandId
    ? await prisma.brand.findFirst({ where: { id: brandId, userId } })
    : await prisma.brand.findFirst({ where: { userId } });

  if (!brand) {
    throw new HttpError(
      brandId ? 404 : 400,
      brandId
        ? "That brand no longer exists."
        : "Create your brand before using the agent.",
      brandId ? "BRAND_NOT_FOUND" : "BRAND_REQUIRED",
    );
  }

  return brand;
}

/**
 * Reads the brand's agent policy, creating the default (disabled, shadow) row
 * on first access. The default is deliberately off: enabling the agent is an
 * explicit decision.
 */
export async function getOrCreateAgentPolicy(
  userId: string,
): Promise<PrismaAgentPolicy> {
  const brand = await requireBrand(userId);

  return prisma.agentPolicy.upsert({
    where: { userId },
    create: {
      userId,
      brandId: brand.id,
    },
    update: {
      // One brand per user is an invariant, but keep the relation correct if
      // the brand row was recreated.
      brandId: brand.id,
    },
  });
}
