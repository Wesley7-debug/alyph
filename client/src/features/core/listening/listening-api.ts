import type {
  AnalyzeMentionsInput,
  AnalyzeMentionsResult,
  ListeningFilters,
  ListeningKeyword,
  ListeningKeywordCreateInput,
  ListeningKeywordSettings,
  ListeningKeywordUpdateInput,
  ListeningListResponse,
  ListeningMention,
  ListeningMentionUpdateInput,
  ListeningMonitorSettings,
  ListeningSyncInput,
  ListeningSyncResult,
  UpdateListeningKeywordsInput,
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

export const listeningApi = {
  getMonitor: () => api.get<ListeningMonitorSettings>("/listening"),
  getSettings: () =>
    api.get<ListeningKeywordSettings>("/listening/keywords"),
  updateKeywords: (input: UpdateListeningKeywordsInput) =>
    api.put<ListeningKeywordSettings>("/listening/keywords", input),
  createKeyword: (input: ListeningKeywordCreateInput) =>
    api.post<ListeningKeyword>("/listening/keywords", input),
  updateKeyword: (keywordId: string, input: ListeningKeywordUpdateInput) =>
    api.patch<ListeningKeyword>(`/listening/keywords/${keywordId}`, input),
  deleteKeyword: (keywordId: string) =>
    api.delete<void>(`/listening/keywords/${keywordId}`),
  list: (filters: ListeningFilters = {}) =>
    api.get<ListeningListResponse>(
      `/listening/mentions${queryString({
        sentiment: filters.sentiment,
        intent: filters.intent,
        urgency: filters.urgency,
        analysisStatus: filters.analysisStatus,
        status: filters.status,
        platform: filters.platform,
        keywordId: filters.keywordId,
        requiresHuman: filters.requiresHuman,
        search: filters.search,
        brandId: filters.brandId,
        from: filters.from,
        to: filters.to,
        limit: filters.limit,
        cursor: filters.cursor,
      })}`,
    ),
  getMention: (mentionId: string) =>
    api.get<ListeningMention>(`/listening/mentions/${mentionId}`),
  updateMention: (
    mentionId: string,
    input: ListeningMentionUpdateInput,
  ) =>
    api.patch<ListeningMention>(
      `/listening/mentions/${mentionId}`,
      input,
    ),
  sync: (input: ListeningSyncInput = {}) =>
    api.post<ListeningSyncResult>("/listening/sync", input),
  analyze: (input: AnalyzeMentionsInput = {}) =>
    api.post<AnalyzeMentionsResult>("/listening/analyze", input),
};
