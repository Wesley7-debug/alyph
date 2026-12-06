import { useMemo, useState } from "react";
import type {
  ListeningFilters,
  ListeningIntent,
  ListeningMentionStatus,
  ListeningUrgency,
  MentionAnalysisStatus,
  Platform,
  Sentiment,
} from "@alyph/shared";
import { ApiError } from "../../../lib/api";
import { ListeningFiltersBar } from "./components/ListeningFiltersBar";
import { ListeningHeader } from "./components/ListeningHeader";
import { ListeningKeywordPanel } from "./components/ListeningKeywordPanel";
import { ListeningMentionStream } from "./components/ListeningMentionStream";
import { ListeningMonitorFallback } from "./components/ListeningMonitorFallback";
import { ListeningStats } from "./components/ListeningStats";
import { ListeningStatus } from "./components/ListeningStatus";
import {
  useListeningAnalyze,
  useListeningMentions,
  useListeningMentionMutation,
  useListeningMonitor,
  useListeningOptIn,
  useListeningSync,
} from "./useListening";

export function ListeningPage() {
  const monitorQuery = useListeningMonitor();
  const [sentiment, setSentiment] = useState<Sentiment | "">("");
  const [intent, setIntent] = useState<ListeningIntent | "">("");
  const [urgency, setUrgency] = useState<ListeningUrgency | "">("");
  const [platform, setPlatform] = useState<Platform | "">("");
  const [status, setStatus] = useState<ListeningMentionStatus | "">("");
  const [analysisStatus, setAnalysisStatus] = useState<
    MentionAnalysisStatus | ""
  >("");
  const [requiresHuman, setRequiresHuman] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const filters = useMemo<ListeningFilters>(
    () => ({
      sentiment: sentiment || undefined,
      intent: intent || undefined,
      urgency: urgency || undefined,
      platform: platform || undefined,
      status: status || undefined,
      analysisStatus: analysisStatus || undefined,
      requiresHuman: requiresHuman ? true : undefined,
      search: search || undefined,
      limit: 100,
    }),
    [
      sentiment,
      intent,
      urgency,
      platform,
      status,
      analysisStatus,
      requiresHuman,
      search,
    ],
  );

  const mentionsQuery = useListeningMentions(filters);
  const mentionMutation = useListeningMentionMutation();
  const syncMutation = useListeningSync();
  const analyzeMutation = useListeningAnalyze();
  const optInMutation = useListeningOptIn();

  const monitor = monitorQuery.data;
  const mentions = mentionsQuery.data?.items ?? [];
  const summary = mentionsQuery.data?.summary;
  const listeningEnabled = monitor?.listeningEnabled ?? false;
  const activeKeywords =
    monitor?.keywords.filter((keyword) => keyword.isActive) ?? [];
  const hasFilters = Boolean(
    sentiment ||
    intent ||
    urgency ||
    platform ||
    status ||
    analysisStatus ||
    requiresHuman ||
    search,
  );
  const brandMissing =
    monitorQuery.error instanceof ApiError &&
    monitorQuery.error.code === "BRAND_REQUIRED";

  function clearFilters(): void {
    setSentiment("");
    setIntent("");
    setUrgency("");
    setPlatform("");
    setStatus("");
    setAnalysisStatus("");
    setRequiresHuman(false);
    setSearch("");
    setSearchInput("");
  }

  return (
    <div className="animate-fade-up space-y-5">
      <ListeningHeader
        listeningEnabled={listeningEnabled}
        hasKeywords={activeKeywords.length > 0}
        analyzing={analyzeMutation.isPending}
        syncing={syncMutation.isPending}
        onAnalyze={() => analyzeMutation.mutate({})}
        onSync={() => syncMutation.mutate({})}
      />

      {brandMissing || monitorQuery.isError || monitorQuery.isLoading ? (
        <ListeningMonitorFallback
          brandMissing={brandMissing}
          error={monitorQuery.error}
          loading={monitorQuery.isLoading}
          onRetry={() => void monitorQuery.refetch()}
        />
      ) : monitor ? (
        <>
          <ListeningStatus
            monitor={monitor}
            pending={optInMutation.isPending}
            onToggle={(enabled) => optInMutation.mutate(enabled)}
          />

          <ListeningKeywordPanel keywords={monitor.keywords} />

          <ListeningStats summary={summary} />

          <ListeningFiltersBar
            searchInput={searchInput}
            sentiment={sentiment}
            intent={intent}
            urgency={urgency}
            platform={platform}
            status={status}
            analysisStatus={analysisStatus}
            requiresHuman={requiresHuman}
            hasFilters={hasFilters}
            onSearchInputChange={setSearchInput}
            onSearch={() => setSearch(searchInput.trim())}
            onSentimentChange={setSentiment}
            onIntentChange={setIntent}
            onUrgencyChange={setUrgency}
            onPlatformChange={setPlatform}
            onStatusChange={setStatus}
            onAnalysisStatusChange={setAnalysisStatus}
            onRequiresHumanChange={setRequiresHuman}
            onClear={clearFilters}
            onRefresh={() => void mentionsQuery.refetch()}
          />

          <ListeningMentionStream
            mentions={mentions}
            loading={mentionsQuery.isLoading}
            error={mentionsQuery.error}
            hasFilters={hasFilters}
            listeningEnabled={listeningEnabled}
            activeKeywordCount={activeKeywords.length}
            busyMentionId={
              mentionMutation.isPending
                ? (mentionMutation.variables?.mentionId ?? null)
                : null
            }
            analyzingMentionIds={
              analyzeMutation.isPending
                ? analyzeMutation.variables?.mentionIds
                : undefined
            }
            onRetry={() => void mentionsQuery.refetch()}
            onStatus={(mentionId, next) =>
              mentionMutation.mutate({
                mentionId,
                input: { status: next },
              })
            }
            onAnalyze={(mentionId) =>
              analyzeMutation.mutate({ mentionIds: [mentionId] })
            }
          />
        </>
      ) : null}
    </div>
  );
}
