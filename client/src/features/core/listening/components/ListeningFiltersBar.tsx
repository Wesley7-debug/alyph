import type {
  ListeningIntent,
  ListeningMentionStatus,
  ListeningUrgency,
  MentionAnalysisStatus,
  Platform,
  Sentiment,
} from "@alyph/shared";
import { ListeningFilterSelects } from "./ListeningFilterSelects";
import { ListeningSearchForm } from "./ListeningSearchForm";

interface ListeningFiltersBarProps {
  searchInput: string;
  sentiment: Sentiment | "";
  intent: ListeningIntent | "";
  urgency: ListeningUrgency | "";
  platform: Platform | "";
  status: ListeningMentionStatus | "";
  analysisStatus: MentionAnalysisStatus | "";
  requiresHuman: boolean;
  hasFilters: boolean;
  onSearchInputChange: (value: string) => void;
  onSearch: () => void;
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

export function ListeningFiltersBar({
  searchInput,
  sentiment,
  intent,
  urgency,
  platform,
  status,
  analysisStatus,
  requiresHuman,
  hasFilters,
  onSearchInputChange,
  onSearch,
  onSentimentChange,
  onIntentChange,
  onUrgencyChange,
  onPlatformChange,
  onStatusChange,
  onAnalysisStatusChange,
  onRequiresHumanChange,
  onClear,
  onRefresh,
}: ListeningFiltersBarProps) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-3">
      <ListeningSearchForm
        searchInput={searchInput}
        onSearchInputChange={onSearchInputChange}
        onSearch={onSearch}
      />
      <ListeningFilterSelects
        sentiment={sentiment}
        intent={intent}
        urgency={urgency}
        platform={platform}
        status={status}
        analysisStatus={analysisStatus}
        requiresHuman={requiresHuman}
        hasFilters={hasFilters}
        onSentimentChange={onSentimentChange}
        onIntentChange={onIntentChange}
        onUrgencyChange={onUrgencyChange}
        onPlatformChange={onPlatformChange}
        onStatusChange={onStatusChange}
        onAnalysisStatusChange={onAnalysisStatusChange}
        onRequiresHumanChange={onRequiresHumanChange}
        onClear={onClear}
        onRefresh={onRefresh}
      />
    </section>
  );
}
