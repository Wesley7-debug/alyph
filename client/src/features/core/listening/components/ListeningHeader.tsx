import { Radio, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "../../../../components/ui/Button";

interface ListeningHeaderProps {
  listeningEnabled: boolean;
  hasKeywords: boolean;
  analyzing: boolean;
  syncing: boolean;
  onAnalyze: () => void;
  onSync: () => void;
}

export function ListeningHeader({
  listeningEnabled,
  hasKeywords,
  analyzing,
  syncing,
  onAnalyze,
  onSync,
}: ListeningHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-950/35">
          <Radio className="h-3.5 w-3.5" />
          Grow
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.04em]">
          Social listening
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-950/55">
          Alyph listens for your keywords, understands each conversation and
          moves the ones worth answering into your engagement inbox.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-10"
          loading={analyzing}
          disabled={!listeningEnabled || analyzing}
          onClick={onAnalyze}
        >
          <Sparkles className="h-4 w-4" />
          Analyze pending
        </Button>
        <Button
          type="button"
          className="h-10"
          loading={syncing}
          disabled={!listeningEnabled || !hasKeywords || syncing}
          onClick={onSync}
        >
          <RefreshCw className="h-4 w-4" />
          Sync now
        </Button>
      </div>
    </header>
  );
}
