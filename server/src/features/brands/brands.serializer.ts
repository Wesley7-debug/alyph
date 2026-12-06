import type { Brand as PrismaBrand } from "@prisma/client";
import type { Brand } from "@alyph/shared";
import { toAutonomyMode } from "@alyph/shared";

export function toBrand(brand: PrismaBrand): Brand {
  return {
    id: brand.id,
    name: brand.name,
    description: brand.description,
    industry: brand.industry,
    audience: brand.audience,
    voice: brand.voice,
    personality: brand.personality,
    autonomyMode: toAutonomyMode(brand.autonomyMode),
    offerings: brand.offerings,
    objectives: brand.objectives,
    summary: brand.summary,
    pillars: brand.pillars,
    values: brand.values,
    listeningKeywords: brand.listeningKeywords,
    createdAt: brand.createdAt.toISOString(),
    updatedAt: brand.updatedAt.toISOString(),
  };
}
