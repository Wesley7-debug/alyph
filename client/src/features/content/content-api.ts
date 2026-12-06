import type {
  ContentAsset,
  ContentAssetFilters,
  ContentAssetUpdateInput,
} from "@alyph/shared";
import { api } from "../../lib/api";

function queryString(filters: ContentAssetFilters): string {
  const params = new URLSearchParams();

  if (filters.q) params.set("q", filters.q);
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.limit) params.set("limit", String(filters.limit));

  const query = params.toString();
  return query ? `?${query}` : "";
}

export const contentApi = {
  list: (filters: ContentAssetFilters = {}) =>
    api.get<ContentAsset[]>(`/content${queryString(filters)}`),
  upload: (file: File) =>
    api.postRaw<ContentAsset>(
      `/content?filename=${encodeURIComponent(file.name)}`,
      file,
      file.type,
    ),
  update: (assetId: string, input: ContentAssetUpdateInput) =>
    api.patch<ContentAsset>(`/content/${assetId}`, input),
  remove: (assetId: string) => api.delete<void>(`/content/${assetId}`),
};
