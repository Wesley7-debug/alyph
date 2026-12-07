import { toast } from "sonner";
import type {
  Post,
  PostCalendarFilters,
  PostFilters,
  PostInput,
  PostScheduleInput,
  PostUpdateInput,
  GeneratePostDraftInput,
} from "@alyph/shared";
import { queryStore, useMutation, useQuery } from "../../store/query";
import { postsApi } from "./posts-api";

export const postsKey = ["posts"] as const;

export const postListKey = (filters: PostFilters) =>
  ["posts", "list", filters] as const;

export const postCalendarKey = (filters: PostCalendarFilters) =>
  ["posts", "calendar", filters] as const;

export const postDetailKey = (postId: string | null) =>
  ["posts", "detail", postId] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}

function usePostInvalidation() {
  return (post?: Post) => {
    if (post) {
      queryStore.setQueryData(postDetailKey(post.id), post);
    }

    queryStore.invalidateQueries({ queryKey: postsKey });
  };
}

export function usePostList(filters: PostFilters) {
  return useQuery(postListKey(filters), () => postsApi.list(filters), {
    refetchInterval: 15_000,
  });
}

export function usePostCalendar(
  filters: PostCalendarFilters,
  enabled = true,
) {
  return useQuery(
    postCalendarKey(filters),
    () => postsApi.calendar(filters),
    {
      enabled,
      refetchInterval: enabled ? 15_000 : false,
    },
  );
}

export function usePost(
  postId: string | null,
  options: { refetchInterval?: number | false } = {},
) {
  return useQuery(postDetailKey(postId), () => postsApi.get(postId!), {
    enabled: Boolean(postId),
    refetchInterval: options.refetchInterval ?? false,
  });
}

export function usePostMutations() {
  const invalidate = usePostInvalidation();

  const createMutation = useMutation(
    (input: PostInput) => postsApi.create(input),
    {
      onSuccess: (post) => invalidate(post),
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const generateDraftMutation = useMutation(
    (input: GeneratePostDraftInput) => postsApi.generateDraft(input),
    {
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const updateMutation = useMutation(
    ({
      postId,
      input,
    }: {
      postId: string;
      input: PostUpdateInput;
    }) => postsApi.update(postId, input),
    {
      onSuccess: (post) => invalidate(post),
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const deleteMutation = useMutation(
    (postId: string) => postsApi.remove(postId),
    {
      onSuccess: (_data, postId) => {
        invalidate();
        queryStore.removeQueries({ queryKey: postDetailKey(postId) });
        toast.success("Post deleted");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const scheduleMutation = useMutation(
    ({
      postId,
      input,
    }: {
      postId: string;
      input: PostScheduleInput;
    }) => postsApi.schedule(postId, input),
    {
      onSuccess: (post) => {
        invalidate(post);
        toast.success(
          post.status === "SCHEDULED" ? "Post scheduled" : "Post updated",
        );
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const cancelMutation = useMutation(
    (postId: string) => postsApi.cancel(postId),
    {
      onSuccess: (post) => {
        invalidate(post);
        toast.success("Schedule cancelled");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const retryMutation = useMutation(
    (postId: string) => postsApi.retry(postId),
    {
      onSuccess: (post) => {
        invalidate(post);
        toast.success("Retrying failed deliveries");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  return {
    generateDraftMutation,
    createMutation,
    updateMutation,
    deleteMutation,
    scheduleMutation,
    cancelMutation,
    retryMutation,
  };
}
