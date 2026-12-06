import type { BrandInput } from "./brands";
import type { Platform } from "./platforms";

export interface GenerateBrandProfileInput {
  brief: string;
}

export type BrandProfileSuggestion = BrandInput;

export interface GeneratePostDraftInput {
  brandId: string;
  brief: string;
  platforms?: Platform[];
}

export interface PostDraftSuggestion {
  body: string;
  variations: Array<{ platform: Platform; text: string }>;
}
