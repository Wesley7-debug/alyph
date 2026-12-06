import type {
  EngagementConversation,
  EngagementItem,
} from "@alyph/shared";
import { Inbox } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { EngagementDetail } from "./EngagementDetail";
import { EngagementList } from "./EngagementList";
import { engagementErrorMessage } from "../engagement-ui";

interface EngagementWorkspaceProps {
  items: EngagementItem[];
  selectedId: string | null;
  conversation: EngagementConversation | null;
  listLoading: boolean;
  listError: unknown;
  conversationLoading: boolean;
  hasFilters: boolean;
  listeningEnabled: boolean;
  generating: boolean;
  saving: boolean;
  approving: boolean;
  rejecting: boolean;
  publishing: boolean;
  ignoring: boolean;
  reopening: boolean;
  onRetry: () => void;
  onSelect: (itemId: string) => void;
  onGenerateDraft: () => void;
  onSaveDraft: (text: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onPublish: () => void;
  onIgnore: () => void;
  onReopen: () => void;
}

export function EngagementWorkspace({
  items,
  selectedId,
  conversation,
  listLoading,
  listError,
  conversationLoading,
  hasFilters,
  listeningEnabled,
  generating,
  saving,
  approving,
  rejecting,
  publishing,
  ignoring,
  reopening,
  onRetry,
  onSelect,
  onGenerateDraft,
  onSaveDraft,
  onApprove,
  onReject,
  onPublish,
  onIgnore,
  onReopen,
}: EngagementWorkspaceProps) {
  if (listError) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <p>{engagementErrorMessage(listError)}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2"
          onClick={onRetry}
        >
          Try again
        </Button>
      </section>
    );
  }

  if (listLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="h-72 animate-pulse rounded-2xl bg-cream-100" />
        <div className="h-72 animate-pulse rounded-2xl bg-cream-100" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <section className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-cream-300 bg-white p-6 text-center">
        <div className="max-w-sm">
          <Inbox className="mx-auto h-6 w-6 text-ink-950/20" />
          <p className="mt-2 text-sm font-semibold text-ink-950/55">
            {hasFilters
              ? "No conversations match these filters"
              : "Your inbox is empty"}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/40">
            {hasFilters
              ? "Clear the filters to see the full queue."
              : listeningEnabled
                ? "Listening will import actionable conversations automatically. Run a sync if you just added keywords."
                : "Turn on social listening so Alyph can monitor conversations and fill this inbox."}
          </p>
        </div>
      </section>
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <EngagementList
        items={items}
        selectedId={selectedId}
        onSelect={onSelect}
      />

      <EngagementDetail
        key={`${selectedId ?? "none"}:${conversation?.updatedAt ?? ""}:${conversation?.replies.length ?? 0}`}
        item={conversation}
        loading={conversationLoading}
        generating={generating}
        saving={saving}
        approving={approving}
        rejecting={rejecting}
        publishing={publishing}
        ignoring={ignoring}
        reopening={reopening}
        onGenerateDraft={onGenerateDraft}
        onSaveDraft={onSaveDraft}
        onApprove={onApprove}
        onReject={onReject}
        onPublish={onPublish}
        onIgnore={onIgnore}
        onReopen={onReopen}
      />
    </div>
  );
}
