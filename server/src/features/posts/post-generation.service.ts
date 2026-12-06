import type {
  GeneratePostDraftInput,
  Platform,
  PostDraftSuggestion,
} from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import { aiService } from "../../integrations/ai/ai.service";
import { HttpError } from "../../infrastructure/errors/http-error";
import { prisma } from "../../infrastructure/database/prisma";
import {
  fitCaptionToPlatform,
  getPlatformSpec,
  supportedStrategyPlatforms,
} from "../core/strategies/intelligence/platform-intelligence";
import { loadPerformanceContext } from "../core/strategies/intelligence/performance-intelligence";

function objectOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseDraft(text: string, platforms: Platform[]): PostDraftSuggestion {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  let parsed: unknown;

  try {
    if (start < 0 || end <= start) throw new Error("Missing JSON object");
    parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
  } catch {
    throw new HttpError(502, "The AI returned an invalid post draft. Please try again.", "POST_AI_INVALID_OUTPUT");
  }

  const record = objectOf(parsed);
  if (!record || typeof record.body !== "string" || !record.body.trim()) {
    throw new HttpError(502, "The AI returned an empty post draft. Please try again.", "POST_AI_INVALID_OUTPUT");
  }

  const variations: PostDraftSuggestion["variations"] = [];
  if (!Array.isArray(record.variations)) {
    throw new HttpError(502, "The AI did not return platform variations. Please try again.", "POST_AI_INVALID_OUTPUT");
  }

  for (const value of record.variations) {
    const variation = objectOf(value);
    if (
      !variation ||
      typeof variation.platform !== "string" ||
      !platforms.includes(variation.platform as Platform) ||
      typeof variation.text !== "string" ||
      !variation.text.trim()
    ) {
      throw new HttpError(502, "The AI returned an invalid platform variation. Please try again.", "POST_AI_INVALID_OUTPUT");
    }

    const platform = variation.platform as Platform;
    if (variations.some((item) => item.platform === platform)) continue;
    variations.push({
      platform,
      text: fitCaptionToPlatform(variation.text, platform).text,
    });
  }

  const bodyPlatform = platforms[0];
  return {
    body: bodyPlatform
      ? fitCaptionToPlatform(record.body, bodyPlatform).text
      : record.body.trim().slice(0, 3000),
    variations,
  };
}

export async function generatePostDraft(
  userId: string,
  input: GeneratePostDraftInput,
): Promise<PostDraftSuggestion> {
  const brand = await prisma.brand.findFirst({
    where: { id: input.brandId, userId },
    select: {
      id: true,
      name: true,
      description: true,
      industry: true,
      audience: true,
      voice: true,
      offerings: true,
      objectives: true,
      summary: true,
      pillars: true,
      values: true,
    },
  });

  if (!brand) {
    throw new HttpError(404, "That brand no longer exists.", "BRAND_NOT_FOUND");
  }

  let platforms = input.platforms;
  if (platforms === undefined) {
    const accounts = await prisma.socialAccount.findMany({
      where: { userId, status: "CONNECTED" },
      select: { platform: true },
    });
    platforms = [...new Set(
      accounts
        .map((account) => account.platform)
        .filter((platform): platform is Platform =>
          PLATFORMS.includes(platform as Platform) &&
          supportedStrategyPlatforms().includes(platform as Platform),
        ),
    )];
  }

  const unsupported = platforms.filter(
    (platform) => !supportedStrategyPlatforms().includes(platform),
  );
  if (unsupported.length > 0) {
    throw new HttpError(400, "Choose a platform Alyph can write for.", "PLATFORM_NOT_SUPPORTED");
  }

  const performance = await loadPerformanceContext(userId, brand.id);
  const specs = platforms
    .map((platform) => getPlatformSpec(platform))
    .filter((spec) => spec !== null);

  const result = await aiService.generate({
    task: "caption",
    brandId: brand.id,
    metadata: { platforms, feature: "post-draft" },
    system: [
      "You are Alyph, a careful social media manager writing for one real business.",
      "Use only claims supported by the supplied brand context and user idea.",
      "Do not invent prices, offers, results, events, or product details.",
      "Adapt the copy to each platform rather than copying one caption unchanged.",
      "Return only one valid JSON object without markdown fences.",
    ].join(" "),
    prompt: [
      "Write a ready-to-edit social post from the user's brief.",
      `Create one platform-specific variation for each requested platform: ${platforms.join(", ") || "none; provide only the base body"}.`,
      "Keep each variation within its platform limits and preserve the business voice.",
      "Return JSON with a non-empty body string and a variations array of { platform, text }.",
      "BRAND:",
      JSON.stringify(brand),
      "RECENT PUBLISHED COPY (avoid repeating it):",
      JSON.stringify(performance.recentPublished),
      "USER IDEA:",
      input.brief,
      "PLATFORM SPECS:",
      JSON.stringify(specs),
    ].join("\n\n"),
  });

  return parseDraft(result.text, platforms);
}
