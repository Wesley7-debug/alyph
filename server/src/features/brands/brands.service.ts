import type {
  Brand,
  BrandInput,
  BrandUpdateInput,
} from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";
import { aiService } from "../../integrations/ai/ai.service";
import { isUniqueConstraintError } from "../../infrastructure/database/prisma-errors";
import { prisma } from "../../infrastructure/database/prisma";
import { toBrand } from "./brands.serializer";
import { logger } from "../../infrastructure/logging/logger";

const log = logger.child({ module: "brands.service" });
const AUTOPILOT_SAFE_INTENTS = [
  "question",
  "recommendation",
  "praise",
  "general_discussion",
];

type JsonRecord = Record<string, unknown>;
type BrandDraftField =
  | "name"
  | "description"
  | "industry"
  | "audience"
  | "voice"
  | "personality"
  | "offerings"
  | "objectives"
  | "summary"
  | "pillars"
  | "values"
  | "listeningKeywords";

const BRAND_FIELD_ALIASES: Record<BrandDraftField, string[]> = {
  name: ["name", "brandname", "businessname", "companyname", "brand", "business"],
  description: [
    "description",
    "branddescription",
    "businessdescription",
    "companydescription",
    "about",
    "overview",
    "whatwedo",
  ],
  industry: ["industry", "industrysector", "sector", "category", "niche"],
  audience: [
    "audience",
    "targetaudience",
    "targetmarket",
    "idealcustomer",
    "customerpersona",
    "customers",
  ],
  voice: [
    "voice",
    "brandvoice",
    "voiceandtone",
    "brandvoiceandtone",
    "brandvoicetone",
    "toneofvoice",
    "tone",
    "communicationstyle",
  ],
  personality: [
    "personality",
    "brandpersonality",
    "brandpersonalityandinterests",
    "brandpersonalityinterests",
    "character",
    "humancharacter",
    "interests",
    "personalityandinterests",
  ],
  offerings: [
    "offerings",
    "productsandservices",
    "productsservices",
    "productservice",
    "products",
    "services",
    "offers",
  ],
  objectives: [
    "objectives",
    "goals",
    "businessgoals",
    "businessobjectives",
    "marketinggoals",
    "marketingobjectives",
    "currentobjectives",
  ],
  summary: [
    "summary",
    "brandsummary",
    "distilledsummary",
    "positioning",
    "memory",
    "brandmemory",
    "aimemory",
    "ainemory",
  ],
  pillars: ["pillars", "contentpillars", "contentthemes", "themes"],
  values: ["values", "brandvalues", "corevalues", "nonnegotiables"],
  listeningKeywords: [
    "listeningkeywords",
    "keywords",
    "monitoringkeywords",
    "monitoringterms",
    "searchterms",
  ],
};

const BRAND_WRAPPER_KEYS = new Set([
  "brand",
  "brandprofile",
  "profile",
  "business",
  "businessprofile",
  "data",
  "result",
  "output",
  "response",
]);

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizedKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pickField(record: JsonRecord, field: BrandDraftField): unknown {
  const aliases = BRAND_FIELD_ALIASES[field];

  for (const [key, value] of Object.entries(record)) {
    if (aliases.includes(normalizedKey(key))) return value;
  }

  return undefined;
}

function unwrapBrandRecord(record: JsonRecord): JsonRecord {
  for (const [key, value] of Object.entries(record)) {
    if (BRAND_WRAPPER_KEYS.has(normalizedKey(key)) && isRecord(value)) {
      return value;
    }
  }

  const entries = Object.entries(record);

  if (entries.length === 1 && isRecord(entries[0][1])) {
    return entries[0][1];
  }

  return record;
}

function textValue(value: unknown, maxLength: number): string {
  let text = "";

  if (typeof value === "string") {
    text = value;
  } else if (typeof value === "number" || typeof value === "boolean") {
    text = String(value);
  } else if (Array.isArray(value)) {
    text = value
      .map((item) => textValue(item, maxLength))
      .filter(Boolean)
      .join(", ");
  } else if (isRecord(value)) {
    for (const key of [
      "text",
      "value",
      "name",
      "title",
      "description",
      "summary",
      "content",
    ]) {
      const candidate = value[key];

      if (typeof candidate === "string" && candidate.trim()) {
        text = candidate;
        break;
      }
    }
  }

  return text
    .trim()
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .slice(0, maxLength)
    .trim();
}

function listValue(
  value: unknown,
  maxItems: number,
  maxLength: number,
): string[] {
  const candidates: string[] = [];

  function add(item: unknown) {
    if (typeof item === "string") {
      candidates.push(item);
    } else if (typeof item === "number") {
      candidates.push(String(item));
    } else if (isRecord(item)) {
      const text = textValue(item, maxLength);
      if (text) candidates.push(text);
    }
  }

  if (Array.isArray(value)) {
    value.forEach(add);
  } else if (typeof value === "string") {
    const lines = value
      .split(/\r?\n|;/)
      .map((line) => line.trim())
      .filter(Boolean);
    const parts =
      lines.length > 1
        ? lines
        : value
            .split(",")
            .map((line) => line.trim())
            .filter(Boolean);

    parts.forEach((line) => {
      line
        .split(/\s*[•·]\s*/)
        .map((item) => item.trim())
        .filter(Boolean)
        .forEach((item) => candidates.push(item));
    });
  } else if (isRecord(value)) {
    const nested = value.items ?? value.list ?? value.values;

    if (Array.isArray(nested)) {
      nested.forEach(add);
    } else {
      for (const [key, item] of Object.entries(value)) {
        if (typeof item === "string") {
          candidates.push(item);
        } else if (item === true) {
          candidates.push(key);
        } else if (isRecord(item)) {
          add(item);
        }
      }
    }
  } else if (value !== undefined && value !== null) {
    add(value);
  }

  const seen = new Set<string>();
  const items: string[] = [];

  for (const candidate of candidates) {
    const text = candidate
      .replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, "")
      .replace(/\s+/g, " ")
      .slice(0, maxLength)
      .trim();

    if (!text) continue;

    const key = text.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);
    items.push(text);

    if (items.length >= maxItems) break;
  }

  return items;
}

function fallbackBrandName(brief: string): string {
  const firstSentence = brief.split(/[\n.!?]/)[0]?.trim() ?? "";
  const words = firstSentence.split(/\s+/).filter(Boolean).slice(0, 6).join(" ");
  const name = words.replace(/[,;:]+$/, "").trim() || "My brand";

  return name.charAt(0).toUpperCase() + name.slice(1);
}

function normalizeBrandDraft(record: JsonRecord, brief: string): BrandInput {
  const data = unwrapBrandRecord(record);
  const name = textValue(pickField(data, "name"), 80) || fallbackBrandName(brief);
  const description =
    textValue(pickField(data, "description"), 2000) ||
    textValue(pickField(data, "summary"), 2000) ||
    brief.slice(0, 2000);
  const summary = textValue(pickField(data, "summary"), 2000) || description;
  const industry =
    textValue(pickField(data, "industry"), 80) || "General business";
  const audience =
    textValue(pickField(data, "audience"), 500) ||
    "People who need what this business offers.";
  const voice =
    textValue(pickField(data, "voice"), 500) || "Clear, warm and direct.";
  const personality =
    textValue(pickField(data, "personality"), 1000) ||
    "Curious, helpful and grounded. Interested in the everyday details behind the business.";
  const offerings = listValue(pickField(data, "offerings"), 12, 80);
  const objectives = listValue(pickField(data, "objectives"), 12, 80);
  const pillars = listValue(pickField(data, "pillars"), 12, 80);
  const values = listValue(pickField(data, "values"), 12, 80);
  const listeningKeywords = listValue(
    pickField(data, "listeningKeywords"),
    12,
    80,
  );

  return {
    name,
    description,
    industry,
    audience,
    voice,
    personality,
    autonomyMode: "approve",
    offerings:
      offerings.length > 0 ? offerings : ["Core product or service"],
    objectives:
      objectives.length > 0
        ? objectives
        : ["Build awareness", "Share useful expertise", "Grow the audience"],
    summary,
    pillars:
      pillars.length > 0
        ? pillars
        : ["Behind the scenes", "Useful tips", "Customer stories"],
    values: values.length > 0 ? values : ["Clarity", "Honesty", "Craft"],
    listeningKeywords:
      listeningKeywords.length > 0
        ? listeningKeywords
        : listValue([name, ...offerings], 12, 80),
  };
}

function extractObject(text: string): JsonRecord {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start < 0 || end <= start) {
    throw new HttpError(
      502,
      "The AI returned an incomplete brand profile. Please try again.",
      "BRAND_AI_INVALID_OUTPUT",
    );
  }

  const json = cleaned.slice(start, end + 1);
  let value: unknown;

  try {
    value = JSON.parse(json);
  } catch {
    try {
      // Models occasionally leave a trailing comma before a closing brace.
      value = JSON.parse(json.replace(/,\s*([}\]])/g, "$1"));
    } catch {
      throw new HttpError(
        502,
        "The AI returned an invalid brand profile. Please try again.",
        "BRAND_AI_INVALID_OUTPUT",
      );
    }
  }

  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      throw new HttpError(
        502,
        "The AI returned an invalid brand profile. Please try again.",
        "BRAND_AI_INVALID_OUTPUT",
      );
    }
  }

  if (Array.isArray(value) && value.length === 1 && isRecord(value[0])) {
    value = value[0];
  }

  if (!isRecord(value)) {
    throw new HttpError(
      502,
      "The AI returned an invalid brand profile. Please try again.",
      "BRAND_AI_INVALID_OUTPUT",
    );
  }

  return value;
}

export async function generateBrandProfile(
  userId: string,
  brief: string,
): Promise<BrandInput> {
  // One AI-generated profile per account. Once the brand exists, the profile
  // is edited directly instead of being regenerated.
  const existingBrand = await prisma.brand.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (existingBrand) {
    throw new HttpError(
      409,
      "Your brand profile is already set. Edit your brand fields instead.",
      "BRAND_PROFILE_ALREADY_GENERATED",
    );
  }

  const result = await aiService.generate({
    task: "brand-memory",
    system: [
      "You are Alyph's business onboarding strategist.",
      "Turn the user's own description into a complete, useful, editable brand profile.",
      "Do not invent addresses, awards, customer results, prices, product claims, or other facts.",
      "When the brief is silent, use a reasonable generic value so every field is useful, not a null.",
      "Return only one JSON object. Do not use markdown fences or commentary.",
    ].join(" "),
    prompt: [
      "Create a complete business profile from this brief.",
      "Return every field: name, description, industry, audience, voice, personality, offerings, objectives, summary, pillars, values, listeningKeywords.",
      "Output rules:",
      "- Return plain strings for name, description, industry, audience, voice, personality and summary. Never return null for these fields.",
      "- Return arrays of strings for offerings, objectives, pillars, values and listeningKeywords.",
      "- name: required, max 80 characters. If the business name is not stated, create a short, neutral working name from the brief.",
      "- description: max 2000 characters. This is what the business does.",
      "- industry: max 80 characters. Use a broad category if the exact industry is unclear.",
      "- audience: max 500 characters. Who the brand speaks to and what they need.",
      "- voice: max 500 characters. How the brand sounds, including things to avoid.",
      "- personality: max 1000 characters. A natural human character, interests and non-sales topics that fit the business; do not invent the owner's personal biography.",
      "- offerings: up to 12 items, each max 80 characters.",
      "- objectives: up to 12 items, each max 80 characters.",
      "- summary: max 2000 characters. A distilled positioning statement for Alyph's memory.",
      "- pillars: up to 12 items, each max 80 characters. Recurring content themes.",
      "- values: up to 12 items, each max 80 characters. Beliefs, boundaries and non-negotiables.",
      "- listeningKeywords: up to 12 search terms, each max 80 characters, for social listening.",
      "Fill all fields. Do not include autonomyMode; the user chooses that setting separately.",
      "BUSINESS BRIEF:",
      brief,
    ].join("\n\n"),
    metadata: { feature: "brand-profile-generation" },
  });

  try {
    return normalizeBrandDraft(extractObject(result.text), brief);
  } catch (error) {
    if (error instanceof HttpError) throw error;

    log.warn("AI brand profile normalization failed", {
      error: error instanceof Error ? error.message : error,
      // Avoid logging the user's business brief/profile content.
    });

    throw new HttpError(
      502,
      "The AI returned a brand profile that could not be validated. Please try again.",
      "BRAND_AI_INVALID_OUTPUT",
    );
  }
}

function brandNotFound(): never {
  throw new HttpError(
    404,
    "That brand no longer exists.",
    "BRAND_NOT_FOUND",
  );
}

async function findOwnedBrand(userId: string, brandId: string) {
  const brand = await prisma.brand.findFirst({
    where: { id: brandId, userId },
  });

  return brand ?? brandNotFound();
}

export async function listBrands(userId: string): Promise<Brand[]> {
  const brands = await prisma.brand.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return brands.map(toBrand);
}

export async function createBrand(
  userId: string,
  input: BrandInput,
): Promise<Brand> {
  const existingBrand = await prisma.brand.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (existingBrand) {
    throw new HttpError(
      409,
      "You already have a brand. Edit it instead.",
      "BRAND_ALREADY_EXISTS",
    );
  }

  try {
    const brand = await prisma.brand.create({
      data: {
        userId,
        name: input.name,
        description: input.description ?? "",
        industry: input.industry ?? null,
        audience: input.audience ?? null,
        voice: input.voice ?? null,
        personality: input.personality ?? null,
        autonomyMode: input.autonomyMode ?? "approve",
        offerings: input.offerings ?? [],
        objectives: input.objectives ?? [],
        summary: input.summary ?? "",
        pillars: input.pillars ?? [],
        values: input.values ?? [],
        listeningKeywords: input.listeningKeywords ?? [],
        // Keep the legacy field aligned while old deployments are being migrated.
        engagementAutonomy: input.autonomyMode ?? "approve",
      },
    });

    return toBrand(brand);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        "You already have a brand. Edit it instead.",
        "BRAND_ALREADY_EXISTS",
      );
    }

    throw error;
  }
}

export async function getBrand(
  userId: string,
  brandId: string,
): Promise<Brand> {
  return toBrand(await findOwnedBrand(userId, brandId));
}

export async function updateBrand(
  userId: string,
  brandId: string,
  input: BrandUpdateInput,
): Promise<Brand> {
  const existing = await findOwnedBrand(userId, brandId);
  const disablingAutopilot =
    existing.autonomyMode === "autopilot" &&
    input.autonomyMode !== undefined &&
    input.autonomyMode !== "autopilot";
  const autonomyMode = input.autonomyMode ?? existing.autonomyMode;

  const brand = await prisma.$transaction(async (tx) => {
    const updated = await tx.brand.update({
      where: { id: brandId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.industry !== undefined ? { industry: input.industry } : {}),
        ...(input.audience !== undefined ? { audience: input.audience } : {}),
        ...(input.voice !== undefined ? { voice: input.voice } : {}),
        ...(input.personality !== undefined
          ? { personality: input.personality }
          : {}),
        ...(input.autonomyMode !== undefined
          ? {
              autonomyMode: input.autonomyMode,
              engagementAutonomy: input.autonomyMode,
            }
          : {}),
        ...(input.offerings !== undefined
          ? { offerings: input.offerings }
          : {}),
        ...(input.objectives !== undefined
          ? { objectives: input.objectives }
          : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.pillars !== undefined ? { pillars: input.pillars } : {}),
        ...(input.values !== undefined ? { values: input.values } : {}),
        ...(input.listeningKeywords !== undefined
          ? { listeningKeywords: input.listeningKeywords }
          : {}),
      },
    });

    if (input.autonomyMode !== undefined) {
      const priorPolicy = await tx.engagementPolicy.findUnique({
        where: { brandId },
        select: { listeningEnabled: true, autoPublishPlatforms: true, autoPublishIntents: true },
      });
      const wasDefaultPraiseOnly =
        priorPolicy?.autoPublishIntents.length === 1 &&
        priorPolicy.autoPublishIntents[0] === "praise";
      const autoPublishPlatforms =
        priorPolicy?.autoPublishPlatforms.length
          ? priorPolicy.autoPublishPlatforms
          : autonomyMode === "autopilot"
            ? ["x", "bluesky"]
            : [];
      const autoPublishIntents =
        autonomyMode === "autopilot" &&
        (!priorPolicy || wasDefaultPraiseOnly)
          ? AUTOPILOT_SAFE_INTENTS
          : priorPolicy?.autoPublishIntents ?? ["praise"];

      await tx.engagementPolicy.upsert({
        where: { userId },
        create: {
          userId,
          brandId,
          listeningEnabled: autonomyMode === "autopilot",
          autopilotReplies: autonomyMode === "autopilot",
          autoPublishEnabled: autonomyMode === "autopilot",
          autoPublishPlatforms,
          autoPublishIntents,
        },
        update: {
          ...(autonomyMode === "autopilot" ? { listeningEnabled: true } : {}),
          autopilotReplies: autonomyMode === "autopilot",
          autoPublishEnabled: autonomyMode === "autopilot",
          autoPublishPlatforms,
          autoPublishIntents,
        },
      });

      // Brand Autopilot is the owner's single operating permission. Keep the
      // durable observe/research/analyze loop in sync with it so enabling the
      // product mode does not leave the AI operator silently paused.
      await tx.agentPolicy.upsert({
        where: { userId },
        create: {
          userId,
          brandId,
          enabled: autonomyMode === "autopilot",
          mode: autonomyMode === "autopilot" ? "autopilot" : "shadow",
          allowedActions: autonomyMode === "autopilot" ? ["reply", "post"] : [],
        },
        update: {
          brandId,
          enabled: autonomyMode === "autopilot",
          mode: autonomyMode === "autopilot" ? "autopilot" : "shadow",
          // Pausing revokes permission immediately. Re-enabling only restores
          // the explicitly supported post/reply action set.
          allowedActions: autonomyMode === "autopilot" ? ["reply", "post"] : [],
        },
      });
    }

    if (disablingAutopilot) {
      const slots = await tx.strategySlot.findMany({
        where: { strategy: { brandId, userId }, postId: { not: null } },
        select: { postId: true },
      });
      const postIds = slots
        .map((slot) => slot.postId)
        .filter((postId): postId is string => postId !== null);
      const scheduled = await tx.post.findMany({
        where: {
          id: { in: postIds },
          userId,
          status: "SCHEDULED",
          scheduledFor: { gt: new Date() },
        },
        select: { id: true },
      });
      const scheduledIds = scheduled.map((post) => post.id);

      if (scheduledIds.length > 0) {
        await tx.post.updateMany({
          where: { id: { in: scheduledIds }, status: "SCHEDULED" },
          data: { status: "CANCELLED" },
        });
        await tx.postPublication.updateMany({
          where: { postId: { in: scheduledIds }, status: "PENDING" },
          data: {
            status: "CANCELLED",
            nextAttemptAt: null,
            lockedAt: null,
            lockedBy: null,
          },
        });
      }
    }

    return updated;
  }, { maxWait: 5_000, timeout: 15_000 });

  return toBrand(brand);
}

export async function deleteBrand(
  userId: string,
  brandId: string,
): Promise<void> {
  const { count } = await prisma.brand.deleteMany({
    where: { id: brandId, userId },
  });

  if (count === 0) brandNotFound();
}
