import { toast } from "sonner";
import type {
  AnalyzeMentionsInput,
  ListeningFilters,
  ListeningKeywordCreateInput,
  ListeningKeywordUpdateInput,
  ListeningMentionUpdateInput,
  ListeningSyncInput,
  UpdateListeningKeywordsInput,
} from "@alyph/shared";
import { queryStore, useMutation, useQuery } from "../../../store/query";
import { engagementApi } from "../engagement/engagement-api";
import { listeningApi } from "./listening-api";

export const listeningMonitorKey = ["listening", "monitor"] as const;
export const listeningSettingsKey = ["listening", "settings"] as const;

export const listeningMentionsKey = (filters: ListeningFilters) =>
  ["listening", "mentions", filters] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}

function useListeningInvalidation() {
  return () => {
    queryStore.invalidateQueries({ queryKey: ["listening"] });
    queryStore.invalidateQueries({ queryKey: ["engagement"] });
  };
}

export function useListeningMonitor() {
  return useQuery(listeningMonitorKey, listeningApi.getMonitor, {
    refetchInterval: 60_000,
  });
}

export function useListeningSettings() {
  return useQuery(listeningSettingsKey, listeningApi.getSettings);
}

export function useListeningMentions(filters: ListeningFilters) {
  return useQuery(
    listeningMentionsKey(filters),
    () => listeningApi.list(filters),
    { refetchInterval: 60_000 },
  );
}

export function useListeningKeywordsMutation() {
  const invalidate = useListeningInvalidation();

  const createMutation = useMutation(
    (input: ListeningKeywordCreateInput) => listeningApi.createKeyword(input),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Keyword added");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const updateMutation = useMutation(
    ({
      keywordId,
      input,
    }: {
      keywordId: string;
      input: ListeningKeywordUpdateInput;
    }) => listeningApi.updateKeyword(keywordId, input),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Keyword updated");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const deleteMutation = useMutation(
    (keywordId: string) => listeningApi.deleteKeyword(keywordId),
    {
      onSuccess: () => {
        invalidate();
        toast.success("Keyword removed");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const replaceMutation = useMutation(
    (input: UpdateListeningKeywordsInput) =>
      listeningApi.updateKeywords(input),
    {
      onSuccess: (settings) => {
        queryStore.setQueryData(listeningSettingsKey, settings);
        invalidate();
        toast.success("Listening keywords saved");
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  return {
    createMutation,
    updateMutation,
    deleteMutation,
    replaceMutation,
  };
}

export function useListeningMentionMutation() {
  const invalidate = useListeningInvalidation();

  return useMutation(
    ({
      mentionId,
      input,
    }: {
      mentionId: string;
      input: ListeningMentionUpdateInput;
    }) => listeningApi.updateMention(mentionId, input),
    {
      onSuccess: () => {
        invalidate();
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
}

export function useListeningSync() {
  const invalidate = useListeningInvalidation();

  return useMutation(
    (input: ListeningSyncInput = {}) => listeningApi.sync(input),
    {
      onSuccess: (result) => {
        invalidate();

        if (result.created > 0) {
          toast.success(
            `Found ${result.created} new mention${result.created === 1 ? "" : "s"} and analyzed ${result.analyzed}`,
          );
        } else {
          toast.success(result.message ?? "Listening is up to date");
        }

        if (result.platformResults.some((platform) => !platform.available)) {
          toast.message("Some platforms are unavailable", {
            description: result.platformResults
              .filter((platform) => !platform.available)
              .map((platform) => `${platform.platform}: ${platform.reason}`)
              .join(" · "),
          });
        }
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
}

export function useListeningAnalyze() {
  const invalidate = useListeningInvalidation();

  return useMutation(
    (input: AnalyzeMentionsInput = {}) => listeningApi.analyze(input),
    {
      onSuccess: (result) => {
        invalidate();
        toast.success(
          `Analyzed ${result.analyzed} mention${result.analyzed === 1 ? "" : "s"}. ${result.inboxImported} moved to the engagement inbox.`,
        );
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
}

/** Monitoring permission is separate from permission to publish replies. */
export function useListeningOptIn() {
  const invalidate = useListeningInvalidation();

  return useMutation(
    (enabled: boolean) =>
      engagementApi.updateAutonomy({
        policy: enabled
          ? { listeningEnabled: true }
          : { listeningEnabled: false },
      }),
    {
      onSuccess: (autonomy) => {
        queryStore.setQueryData(["engagement", "autonomy"], autonomy);
        invalidate();
        toast.success(
          autonomy.policy.listeningEnabled
            ? "Social listening is on. Reply behavior follows your business autonomy setting."
            : "Social listening is off. Alyph has stopped monitoring.",
        );
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
}
