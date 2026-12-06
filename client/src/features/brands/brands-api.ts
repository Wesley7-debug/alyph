import type {
  Brand,
  BrandInput,
  BrandUpdateInput,
  BrandProfileSuggestion,
  GenerateBrandProfileInput,
} from "@alyph/shared";
import { api } from "../../lib/api";

export const brandsApi = {
  generate: (input: GenerateBrandProfileInput) =>
    api.post<BrandProfileSuggestion>("/brands/generate", input),
  list: () => api.get<Brand[]>("/brands"),
  create: (input: BrandInput) => api.post<Brand>("/brands", input),
  get: (brandId: string) => api.get<Brand>(`/brands/${brandId}`),
  update: (brandId: string, input: BrandUpdateInput) =>
    api.patch<Brand>(`/brands/${brandId}`, input),
  remove: (brandId: string) => api.delete<void>(`/brands/${brandId}`),
};
