import type {
  CalendarPost,
  Post,
  PostCalendarFilters,
  PostFilters,
  PostInput,
  PostListResponse,
  PostScheduleInput,
  PostUpdateInput,
  GeneratePostDraftInput,
  PostDraftSuggestion,
} from "@alyph/shared";
import { api } from "../../lib/api";

function queryString(
  filters: Record<string, string | number | undefined>,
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

export const postsApi = {
  generateDraft: (input: GeneratePostDraftInput) =>
    api.post<PostDraftSuggestion>("/posts/generate", input),
  list: (filters: PostFilters = {}) =>
    api.get<PostListResponse>(
      `/posts${queryString({
        status: filters.status,
        brandId: filters.brandId,
        platform: filters.platform,
        from: filters.from,
        to: filters.to,
        limit: filters.limit,
        cursor: filters.cursor,
      })}`,
    ),
  get: (postId: string) => api.get<Post>(`/posts/${postId}`),
  create: (input: PostInput) => api.post<Post>("/posts", input),
  update: (postId: string, input: PostUpdateInput) =>
    api.patch<Post>(`/posts/${postId}`, input),
  remove: (postId: string) => api.delete<void>(`/posts/${postId}`),
  schedule: (postId: string, input: PostScheduleInput) =>
    api.post<Post>(`/posts/${postId}/schedule`, input),
  cancel: (postId: string) =>
    api.post<Post>(`/posts/${postId}/cancel`),
  calendar: (filters: PostCalendarFilters) =>
    api.get<CalendarPost[]>(
      `/posts/calendar${queryString({
        from: filters.from,
        to: filters.to,
        brandId: filters.brandId,
        platform: filters.platform,
      })}`,
    ),
  retry: (postId: string) =>
    api.post<Post>(`/publishing/posts/${postId}/retry`),
};
