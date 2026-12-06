import type {
  EngagementConversation,
  EngagementItem,
} from "@alyph/shared";
import {
  useEngagementActions,
  useEngagementDraft,
} from "../useEngagement";
import { EngagementWorkspace } from "./EngagementWorkspace";

interface EngagementInboxProps {
  items: EngagementItem[];
  selectedId: string | null;
  conversation: EngagementConversation | null;
  listLoading: boolean;
  listError: unknown;
  conversationLoading: boolean;
  hasFilters: boolean;
  listeningEnabled: boolean;
  onRetry: () => void;
  onSelect: (itemId: string) => void;
}

function matches<T>(
  mutation: { isPending: boolean; variables: T | undefined },
  predicate: (variables: T) => boolean,
): boolean {
  return (
    mutation.isPending &&
    mutation.variables !== undefined &&
    predicate(mutation.variables)
  );
}

export function EngagementInbox({
  items,
  selectedId,
  conversation,
  listLoading,
  listError,
  conversationLoading,
  hasFilters,
  listeningEnabled,
  onRetry,
  onSelect,
}: EngagementInboxProps) {
  const { generateMutation, saveMutation } = useEngagementDraft();
  const {
    approveMutation,
    rejectMutation,
    publishMutation,
    ignoreMutation,
    reopenMutation,
  } = useEngagementActions();

  return (
    <EngagementWorkspace
      items={items}
      selectedId={selectedId}
      conversation={conversation}
      listLoading={listLoading}
      listError={listError}
      conversationLoading={conversationLoading}
      hasFilters={hasFilters}
      listeningEnabled={listeningEnabled}
      generating={matches(
        generateMutation,
        (variables) => variables.itemId === selectedId,
      )}
      saving={matches(
        saveMutation,
        (variables) => variables.itemId === selectedId,
      )}
      approving={
        approveMutation.isPending && approveMutation.variables === selectedId
      }
      rejecting={matches(
        rejectMutation,
        (variables) => variables.itemId === selectedId,
      )}
      publishing={matches(
        publishMutation,
        (variables) => variables.itemId === selectedId,
      )}
      ignoring={
        ignoreMutation.isPending && ignoreMutation.variables === selectedId
      }
      reopening={
        reopenMutation.isPending && reopenMutation.variables === selectedId
      }
      onRetry={onRetry}
      onSelect={onSelect}
      onGenerateDraft={() => {
        if (selectedId) generateMutation.mutate({ itemId: selectedId });
      }}
      onSaveDraft={(text) => {
        if (selectedId) {
          saveMutation.mutate({
            itemId: selectedId,
            input: { aiDraft: text },
          });
        }
      }}
      onApprove={() => {
        if (selectedId) approveMutation.mutate(selectedId);
      }}
      onReject={() => {
        if (selectedId) rejectMutation.mutate({ itemId: selectedId });
      }}
      onPublish={() => {
        if (selectedId) publishMutation.mutate({ itemId: selectedId });
      }}
      onIgnore={() => {
        if (selectedId) ignoreMutation.mutate(selectedId);
      }}
      onReopen={() => {
        if (selectedId) reopenMutation.mutate(selectedId);
      }}
    />
  );
}
