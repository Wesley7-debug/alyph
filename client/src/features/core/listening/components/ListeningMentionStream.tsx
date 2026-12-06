import type {
  ListeningMention,
  ListeningMentionStatus,
} from "@alyph/shared";
import { Inbox } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { MentionCard } from "./MentionCard";
import { listeningErrorMessage } from "../listening-ui";

interface ListeningMentionStreamProps {
  mentions: ListeningMention[];
  loading: boolean;
  error: unknown;
  hasFilters: boolean;
  listeningEnabled: boolean;
  activeKeywordCount: number;
  busyMentionId: string | null;
  analyzingMentionIds: string[] | undefined;
  onRetry: () => void;
  onStatus: (mentionId: string, status: ListeningMentionStatus) => void;
  onAnalyze: (mentionId: string) => void;
}

export function ListeningMentionStream({
  mentions,
  loading,
  error,
  hasFilters,
  listeningEnabled,
  activeKeywordCount,
  busyMentionId,
  analyzingMentionIds,
  onRetry,
  onStatus,
  onAnalyze,
}: ListeningMentionStreamProps) {
  if (error) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <p>{listeningErrorMessage(error)}</p>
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

  if (loading) {
    return (
      <div className="space-y-2">
        <div className="h-32 animate-pulse rounded-xl bg-cream-100" />
        <div className="h-32 animate-pulse rounded-xl bg-cream-100" />
      </div>
    );
  }

  if (mentions.length === 0) {
    return (
      <section className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-cream-300 bg-white p-6 text-center">
        <div className="max-w-sm">
          <Inbox className="mx-auto h-6 w-6 text-ink-950/20" />
          <p className="mt-2 text-sm font-semibold text-ink-950/55">
            {hasFilters
              ? "No mentions match these filters"
              : listeningEnabled
                ? "No mentions yet"
                : "Listening is paused"}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/40">
            {hasFilters
              ? "Clear the filters to see the full stream."
              : listeningEnabled
                ? activeKeywordCount > 0
                  ? "Run a sync now, or wait for the next automatic scan."
                  : "Add a listening keyword above so Alyph knows what to search for."
                : "Turn on social listening above to start monitoring your keywords."}
          </p>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-2">
      {mentions.map((mention) => (
        <MentionCard
          key={mention.id}
          mention={mention}
          busy={busyMentionId === mention.id}
          analyzing={analyzingMentionIds?.includes(mention.id) ?? false}
          onStatus={(next) => onStatus(mention.id, next)}
          onAnalyze={() => onAnalyze(mention.id)}
        />
      ))}
    </div>
  );
}
