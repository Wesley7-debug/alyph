import { toast } from "sonner";
import type {
  EngagementAutonomyInput,
  EngagementDraftInput,
  EngagementDraftUpdateInput,
  EngagementFilters,
  EngagementPublishInput,
  EngagementRejectInput,
  EngagementReplyInput,
  EngagementSyncInput,
} from "@alyph/shared";
import { queryStore, useMutation, useQuery } from "../../../store/query";
import { engagementApi } from "./engagement-api";

export const engagementAutonomyKey = ["engagement", "autonomy"] as const;

export const engagementListKey = (filters: EngagementFilters) =>
  ["engagement", "list", filters] as const;

export const engagementConversationKey = (itemId: string | null) =>
  ["engagement", "conversation", itemId] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}

function useEngagementInvalidation() {
  return () => {
    queryStore.invalidateQueries({ queryKey: ["engagement"] });
    queryStore.invalidateQueries({ queryKey: ["listening"] });
  };
}

export function useEngagementList(filters: EngagementFilters) {
  return useQuery(
    engagementListKey(filters),
    () => engagementApi.list(filters),
    { refetchInterval: 60_000 },
  );
}

export function useEngagementConversation(itemId: string | null) {
  return useQuery(
    engagementConversationKey(itemId),
    () => engagementApi.getConversation(itemId as string),
    {
      enabled: Boolean(itemId),
      refetchInterval: 30_000,
    },
  );
}

export function useEngagementAutonomy() {
  return useQuery(engagementAutonomyKey, engagementApi.getAutonomy);
}

export function useEngagementAutonomyMutation() {
  const invalidate = useEngagementInvalidation();

  return useMutation(
    (input: EngagementAutonomyInput) => engagementApi.updateAutonomy(input),
    {
      onSuccess: (autonomy) => {
        queryStore.setQueryData(engagementAutonomyKey, autonomy);
        invalidate();
        toast.success(
          autonomy.policy.listeningEnabled
            ? autonomy.policy.autoPublishEnabled
              ? "Social listening and authorized auto-replies are on"
              : "Social listening is on; replies need approval"
            : "Engagement settings saved",
        );
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
}

export function useEngagementSync() {
  const invalidate = useEngagementInvalidation();

  return useMutation(
    (input: EngagementSyncInput = {}) => engagementApi.sync(input),
    {
      onSuccess: (result) => {
        invalidate();

        if (result.created > 0) {
          toast.success(
            `Imported ${result.created} conversation${result.created === 1 ? "" : "s"}`,
          );
        } else {
          toast.success(result.message ?? "Engagement is up to date");
        }
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
}

export function useEngagementDraft() {
  const invalidate = useEngagementInvalidation();

  const generateMutation = useMutation(
    ({
      itemId,
      input,
    }: {
      itemId: string;
      input?: EngagementDraftInput;
    }) => engagementApi.generateDraft(itemId, input ?? {}),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Reply draft generated");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const saveMutation = useMutation(
    ({
      itemId,
      input,
    }: {
      itemId: string;
      input: EngagementDraftUpdateInput;
    }) => engagementApi.updateDraft(itemId, input),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Draft saved");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  return { generateMutation, saveMutation };
}

export function useEngagementActions() {
  const invalidate = useEngagementInvalidation();

  const approveMutation = useMutation(
    (itemId: string) => engagementApi.approve(itemId),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Reply approved");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const rejectMutation = useMutation(
    ({
      itemId,
      input,
    }: {
      itemId: string;
      input?: EngagementRejectInput;
    }) => engagementApi.reject(itemId, input ?? {}),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Reply rejected");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const publishMutation = useMutation(
    ({
      itemId,
      input,
    }: {
      itemId: string;
      input?: EngagementPublishInput;
    }) => engagementApi.publish(itemId, input ?? {}),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Reply published to the platform");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const replyMutation = useMutation(
    ({
      itemId,
      input,
    }: {
      itemId: string;
      input: EngagementReplyInput;
    }) => engagementApi.reply(itemId, input),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Reply published to the platform");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const ignoreMutation = useMutation(
    (itemId: string) => engagementApi.ignore(itemId),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Conversation ignored");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const reopenMutation = useMutation(
    (itemId: string) => engagementApi.reopen(itemId),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Conversation reopened");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  return {
    approveMutation,
    rejectMutation,
    publishMutation,
    replyMutation,
    ignoreMutation,
    reopenMutation,
  };
}
