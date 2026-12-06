import type { AutonomyMode, BrandInput, BrandUpdateInput } from "@alyph/shared";
import { HttpError } from "../../infrastructure/errors/http-error";

const AUTONOMY_MODES: AutonomyMode[] = ["approve", "autopilot"];
const MAX_PILLARS = 12;
const MAX_LIST_ITEM_LENGTH = 80;

function invalid(message: string, field?: string): never {
  throw new HttpError(
    400,
    message,
    "VALIDATION_ERROR",
    field ? { field } : undefined,
  );
}

function asRecord(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    invalid("We couldn't read that request. Please try again.");
  }

  return body as Record<string, unknown>;
}

function readName(value: unknown): string {
  if (typeof value !== "string") {
    invalid("Give your brand a name.", "name");
  }

  const name = value.trim().replace(/\s+/g, " ");

  if (!name) {
    invalid("Give your brand a name.", "name");
  }

  if (name.length > 80) {
    invalid("Brand names can be at most 80 characters.", "name");
  }

  return name;
}

function readText(
  value: unknown,
  field: string,
  label: string,
  max: number,
): string {
  if (typeof value !== "string") {
    invalid(`${label} must be text.`, field);
  }

  const text = value.trim();

  if (text.length > max) {
    invalid(`${label} can be at most ${max} characters.`, field);
  }

  return text;
}

function readOptionalText(
  record: Record<string, unknown>,
  field: string,
  label: string,
  max: number,
): string | null | undefined {
  const value = record[field];

  if (value === undefined) return undefined;
  if (value === null) return null;

  const text = readText(value, field, label, max);
  return text || null;
}

function readAutonomyMode(value: unknown): AutonomyMode {
  if (
    typeof value !== "string" ||
    !AUTONOMY_MODES.includes(value as AutonomyMode)
  ) {
    invalid("Choose approve or autopilot.", "autonomyMode");
  }

  return value as AutonomyMode;
}

export function parseBrandInput(body: unknown): BrandInput {
  const record = asRecord(body);

  return {
    name: readName(record.name),
    description:
      record.description === undefined
        ? ""
        : readText(record.description, "description", "Description", 2000),
    industry: readOptionalText(record, "industry", "Industry", 80),
    audience: readOptionalText(record, "audience", "Audience", 500),
    voice: readOptionalText(record, "voice", "Voice", 500),
    personality: readOptionalText(record, "personality", "Personality", 1000),
    autonomyMode:
      record.autonomyMode === undefined
        ? "approve"
        : readAutonomyMode(record.autonomyMode),
    offerings: readList(record.offerings, "offerings", "Products and services"),
    objectives: readList(record.objectives, "objectives", "Objectives"),
    summary:
      record.summary === undefined
        ? ""
        : readText(record.summary, "summary", "Summary", 2000),
    pillars: readList(record.pillars, "pillars", "Content pillars"),
    values: readList(record.values, "values", "Brand values"),
    listeningKeywords: readList(
      record.listeningKeywords,
      "listeningKeywords",
      "Listening keywords",
    ),
  };
}

export function parseBrandGenerationBrief(body: unknown): string {
  const record = asRecord(body);

  if (typeof record.brief !== "string") {
    invalid("Describe the business you want Alyph to understand.", "brief");
  }

  const brief = record.brief.trim();

  if (brief.length < 10) {
    invalid("Add a little more detail about the business.", "brief");
  }

  if (brief.length > 2000) {
    invalid("The business brief can be at most 2000 characters.", "brief");
  }

  return brief;
}

export function parseBrandUpdateInput(body: unknown): BrandUpdateInput {
  const record = asRecord(body);
  const input: BrandUpdateInput = {};

  if (record.name !== undefined) input.name = readName(record.name);

  if (record.description !== undefined) {
    input.description = readText(
      record.description,
      "description",
      "Description",
      2000,
    );
  }

  const industry = readOptionalText(record, "industry", "Industry", 80);
  if (industry !== undefined) input.industry = industry;

  const audience = readOptionalText(record, "audience", "Audience", 500);
  if (audience !== undefined) input.audience = audience;

  const voice = readOptionalText(record, "voice", "Voice", 500);
  if (voice !== undefined) input.voice = voice;

  const personality = readOptionalText(record, "personality", "Personality", 1000);
  if (personality !== undefined) input.personality = personality;

  if (record.autonomyMode !== undefined) {
    input.autonomyMode = readAutonomyMode(record.autonomyMode);
  }

  if (record.offerings !== undefined) {
    input.offerings = readList(
      record.offerings,
      "offerings",
      "Products and services",
    );
  }

  if (record.objectives !== undefined) {
    input.objectives = readList(record.objectives, "objectives", "Objectives");
  }

  if (record.summary !== undefined) {
    input.summary = readText(record.summary, "summary", "Summary", 2000);
  }

  if (record.pillars !== undefined) {
    input.pillars = readList(record.pillars, "pillars", "Content pillars");
  }

  if (record.values !== undefined) {
    input.values = readList(record.values, "values", "Brand values");
  }

  if (record.listeningKeywords !== undefined) {
    input.listeningKeywords = readList(
      record.listeningKeywords,
      "listeningKeywords",
      "Listening keywords",
    );
  }

  if (Object.keys(input).length === 0) {
    invalid("No brand changes were provided.");
  }

  return input;
}

function readList(value: unknown, field: string, label: string): string[] {
  // AI providers commonly return null for an optional list even when asked
  // for an array. Treat absent/null lists as empty; reject other wrong types.
  if (value === undefined || value === null) return [];

  if (!Array.isArray(value)) {
    invalid(`${label} must be a list.`, field);
  }

  const seen = new Set<string>();
  const items: string[] = [];

  for (const item of value) {
    if (typeof item !== "string") {
      invalid(`${label} must be text.`, field);
    }

    const text = item.trim();

    if (!text) continue;

    if (text.length > MAX_LIST_ITEM_LENGTH) {
      invalid(
        `${label} can be at most ${MAX_LIST_ITEM_LENGTH} characters each.`,
        field,
      );
    }

    const key = text.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);
    items.push(text);
  }

  if (items.length > MAX_PILLARS) {
    invalid(`${label} can have at most ${MAX_PILLARS} items.`, field);
  }

  return items;
}

export function parseBrandId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 64 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new HttpError(404, "That brand no longer exists.", "BRAND_NOT_FOUND");
  }

  return value;
}
