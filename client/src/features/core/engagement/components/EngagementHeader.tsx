import { MessagesSquare, RefreshCw } from "lucide-react";
import { Button } from "../../../../components/ui/Button";

interface EngagementHeaderProps {
  listeningEnabled: boolean;
  syncing: boolean;
  onSync: () => void;
}

export function EngagementHeader({
  listeningEnabled,
  syncing,
  onSync,
}: EngagementHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-950/35">
          <MessagesSquare className="h-3.5 w-3.5" />
          Grow
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.04em]">
          Engagement inbox
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-950/55">
          Prioritized conversations from social listening. Alyph drafts and
          publishes automatically under your policy; sensitive or legal items
          wait for you.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-10"
          loading={syncing}
          disabled={!listeningEnabled || syncing}
          onClick={onSync}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh inbox
        </Button>
      </div>
    </header>
  );
}
