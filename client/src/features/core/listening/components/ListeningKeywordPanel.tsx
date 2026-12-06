import type {
  ListeningKeyword,
  ListeningKeywordCreateInput,
} from "@alyph/shared";
import { KeywordEditor } from "./KeywordEditor";
import { listeningErrorMessage } from "../listening-ui";
import { useListeningKeywordsMutation } from "../useListening";

export function ListeningKeywordPanel({
  keywords,
}: {
  keywords: ListeningKeyword[];
}) {
  const { createMutation, updateMutation, deleteMutation } =
    useListeningKeywordsMutation();

  return (
    <KeywordEditor
      keywords={keywords}
      creating={createMutation.isPending}
      updatingId={
        updateMutation.isPending
          ? (updateMutation.variables?.keywordId ?? null)
          : null
      }
      deletingId={
        deleteMutation.isPending ? (deleteMutation.variables ?? null) : null
      }
      error={
        createMutation.isError
          ? listeningErrorMessage(createMutation.error)
          : updateMutation.isError
            ? listeningErrorMessage(updateMutation.error)
            : deleteMutation.isError
              ? listeningErrorMessage(deleteMutation.error)
              : null
      }
      onAdd={(input: ListeningKeywordCreateInput) =>
        createMutation.mutate(input)
      }
      onToggle={(keyword: ListeningKeyword, isActive: boolean) =>
        updateMutation.mutate({
          keywordId: keyword.id,
          input: { isActive },
        })
      }
      onDelete={(keyword: ListeningKeyword) =>
        deleteMutation.mutate(keyword.id)
      }
    />
  );
}
