import type {
  ListeningIntent,
  ListeningMentionStatus,
  ListeningUrgency,
  MentionAnalysisStatus,
  Platform,
  Sentiment,
} from "@alyph/shared";
import {
  LISTENING_INTENTS,
  LISTENING_MENTION_STATUSES,
  LISTENING_URGENCIES,
  MENTION_ANALYSIS_STATUSES,
  PLATFORMS,
  SENTIMENTS,
} from "@alyph/shared";
import { RefreshCw, UserRound } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { cn } from "../../../../lib/utils";
import {
  analysisStatusLabels,
  intentLabels,
  mentionStatusLabels,
  platformLabel,
  sentimentLabels,
  urgencyLabels,
} from "../listening-ui";

const selectClass =
  "h-9 rounded-lg border border-cream-300 bg-white px-2.5 text-xs text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15";

interface ListeningFilterSelectsProps {
  sentiment: Sentiment | "";
  intent: ListeningIntent | "";
  urgency: ListeningUrgency | "";
  platform: Platform | "";
  status: ListeningMentionStatus | "";
  analysisStatus: MentionAnalysisStatus | "";
  requiresHuman: boolean;
  hasFilters: boolean;
  onSentimentChange: (value: Sentiment | "") => void;
  onIntentChange: (value: ListeningIntent | "") => void;
  onUrgencyChange: (value: ListeningUrgency | "") => void;
  onPlatformChange: (value: Platform | "") => void;
  onStatusChange: (value: ListeningMentionStatus | "") => void;
  onAnalysisStatusChange: (value: MentionAnalysisStatus | "") => void;
  onRequiresHumanChange: (value: boolean) => void;
  onClear: () => void;
  onRefresh: () => void;
}

export function ListeningFilterSelects({
  sentiment,
  intent,
  urgency,
  platform,
  status,
  analysisStatus,
  requiresHuman,
  hasFilters,
  onSentimentChange,
  onIntentChange,
  onUrgencyChange,
  onPlatformChange,
  onStatusChange,
  onAnalysisStatusChange,
  onRequiresHumanChange,
  onClear,
  onRefresh,
}: ListeningFilterSelectsProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-cream-200 pt-3">
      <select
        value={sentiment}
        onChange={(event) =>
          onSentimentChange(event.target.value as Sentiment | "")
        }
        className={selectClass}
        aria-label="Filter by sentiment"
      >
        <option value="">All sentiment</option>
        {SENTIMENTS.map((item) => (
          <option key={item} value={item}>
            {sentimentLabels[item]}
          </option>
        ))}
      </select>
      <select
        value={intent}
        onChange={(event) =>
          onIntentChange(event.target.value as ListeningIntent | "")
        }
        className={selectClass}
        aria-label="Filter by intent"
      >
        <option value="">All intents</option>
        {LISTENING_INTENTS.map((item) => (
          <option key={item} value={item}>
            {intentLabels[item]}
          </option>
        ))}
      </select>
      <select
        value={urgency}
        onChange={(event) =>
          onUrgencyChange(event.target.value as ListeningUrgency | "")
        }
        className={selectClass}
        aria-label="Filter by urgency"
      >
        <option value="">All urgency</option>
        {LISTENING_URGENCIES.map((item) => (
          <option key={item} value={item}>
            {urgencyLabels[item]}
          </option>
        ))}
      </select>
      <select
        value={platform}
        onChange={(event) =>
          onPlatformChange(event.target.value as Platform | "")
        }
        className={selectClass}
        aria-label="Filter by platform"
      >
        <option value="">All platforms</option>
        {PLATFORMS.map((item) => (
          <option key={item} value={item}>
            {platformLabel(item)}
          </option>
        ))}
      </select>
      <select
        value={status}
        onChange={(event) =>
          onStatusChange(event.target.value as ListeningMentionStatus | "")
        }
        className={selectClass}
        aria-label="Filter by status"
      >
        <option value="">All statuses</option>
        {LISTENING_MENTION_STATUSES.map((item) => (
          <option key={item} value={item}>
            {mentionStatusLabels[item]}
          </option>
        ))}
      </select>
      <select
        value={analysisStatus}
        onChange={(event) =>
          onAnalysisStatusChange(
            event.target.value as MentionAnalysisStatus | "",
          )
        }
        className={selectClass}
        aria-label="Filter by analysis status"
      >
        <option value="">Any analysis</option>
        {MENTION_ANALYSIS_STATUSES.map((item) => (
          <option key={item} value={item}>
            {analysisStatusLabels[item]}
          </option>
        ))}
      </select>

      <button
        type="button"
        aria-pressed={requiresHuman}
        onClick={() => onRequiresHumanChange(!requiresHuman)}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition",
          requiresHuman
            ? "border-brand-300 bg-brand-50 text-brand-700"
            : "border-cream-300 bg-white text-ink-950/60 hover:bg-cream-50",
        )}
      >
        <UserRound className="h-3.5 w-3.5" />
        Needs a human
      </button>

      {hasFilters ? (
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          Clear
        </Button>
      ) : null}

      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Refresh mentions"
        onClick={onRefresh}
      >
        <RefreshCw className="h-4 w-4" />
      </Button>
    </div>
  );
}
