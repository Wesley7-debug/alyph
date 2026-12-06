import type {
  EngagementAutonomy,
  EngagementAutonomyInput,
  EngagementConversation,
  EngagementDraftInput,
  EngagementDraftUpdateInput,
  EngagementFilters,
  EngagementItem,
  EngagementListResponse,
  EngagementPublishInput,
  EngagementRejectInput,
  EngagementReplyInput,
  EngagementSyncInput,
  EngagementSyncResult,
} from "@alyph/shared";
import { api } from "../../../lib/api";

function queryString(
  filters: Record<string, string | number | boolean | undefined>,
): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

export const engagementApi = {
  list: (filters: EngagementFilters = {}) =>
    api.get<EngagementListResponse>(
      `/engagement${queryString({
        status: filters.status,
        kind: filters.kind,
        platform: filters.platform,
        intent: filters.intent,
        urgency: filters.urgency,
        priority: filters.priority,
        requiresHuman: filters.requiresHuman,
        brandId: filters.brandId,
        search: filters.search,
        limit: filters.limit,
        cursor: filters.cursor,
      })}`,
    ),
  getConversation: (itemId: string) =>
    api.get<EngagementConversation>(`/engagement/${itemId}`),
  sync: (input: EngagementSyncInput = {}) =>
    api.post<EngagementSyncResult>("/engagement/sync", input),
  getAutonomy: () => api.get<EngagementAutonomy>("/engagement/autonomy"),
  updateAutonomy: (input: EngagementAutonomyInput) =>
    api.put<EngagementAutonomy>("/engagement/autonomy", input),
  generateDraft: (itemId: string, input: EngagementDraftInput = {}) =>
    api.post<EngagementItem>(`/engagement/${itemId}/draft`, input),
  updateDraft: (itemId: string, input: EngagementDraftUpdateInput) =>
    api.patch<EngagementItem>(`/engagement/${itemId}`, input),
  approve: (itemId: string) =>
    api.post<EngagementItem>(`/engagement/${itemId}/approve`),
  reject: (itemId: string, input: EngagementRejectInput = {}) =>
    api.post<EngagementItem>(`/engagement/${itemId}/reject`, input),
  publish: (itemId: string, input: EngagementPublishInput = {}) =>
    api.post<EngagementItem>(`/engagement/${itemId}/publish`, input),
  reply: (itemId: string, input: EngagementReplyInput) =>
    api.post<EngagementItem>(`/engagement/${itemId}/reply`, input),
  ignore: (itemId: string) =>
    api.post<EngagementItem>(`/engagement/${itemId}/ignore`),
  reopen: (itemId: string) =>
    api.post<EngagementItem>(`/engagement/${itemId}/reopen`),
};
