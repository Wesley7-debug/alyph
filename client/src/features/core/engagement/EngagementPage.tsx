import { useEffect, useMemo, useState } from "react";
import type {
  EngagementFilters,
  EngagementStatus,
  ListeningPriority,
  ListeningUrgency,
  Platform,
} from "@alyph/shared";
import { ENGAGEMENT_STATUSES } from "@alyph/shared";
import { useSearchParams } from "react-router-dom";
import { ApiError } from "../../../lib/api";
import { EngagementHeader } from "./components/EngagementHeader";
import { EngagementInbox } from "./components/EngagementInbox";
import { EngagementPolicyPanel } from "./components/EngagementPolicyPanel";
import { EngagementStats } from "./components/EngagementStats";
import { EngagementToolbar } from "./components/EngagementToolbar";
import { engagementStatusLabels } from "./engagement-ui";
import {
  useEngagementAutonomy,
  useEngagementAutonomyMutation,
  useEngagementConversation,
  useEngagementList,
  useEngagementSync,
} from "./useEngagement";

export function EngagementPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState<EngagementStatus | "">("");
  const [priority, setPriority] = useState<ListeningPriority | "">("");
  const [urgency, setUrgency] = useState<ListeningUrgency | "">("");
  const [platform, setPlatform] = useState<Platform | "">("");
  const [requiresHuman, setRequiresHuman] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    searchParams.get("item"),
  );

  const filters = useMemo<EngagementFilters>(
    () => ({
      status: status || undefined,
      priority: priority || undefined,
      urgency: urgency || undefined,
      platform: platform || undefined,
      requiresHuman: requiresHuman ? true : undefined,
      search: search || undefined,
      limit: 100,
    }),
    [status, priority, urgency, platform, requiresHuman, search],
  );

  const listQuery = useEngagementList(filters);
  const autonomyQuery = useEngagementAutonomy();
  const autonomyMutation = useEngagementAutonomyMutation();
  const syncMutation = useEngagementSync();

  const items = listQuery.data?.items ?? [];
  const counts = listQuery.data?.counts ?? {
    PENDING: 0,
    DRAFTED: 0,
    APPROVED: 0,
    REPLIED: 0,
    IGNORED: 0,
  };
  const summary = listQuery.data?.summary;
  const totalCount = ENGAGEMENT_STATUSES.reduce(
    (sum, item) => sum + counts[item],
    0,
  );

  const activeId = selectedId ?? items[0]?.id ?? null;
  const conversationQuery = useEngagementConversation(activeId);
  const conversation = conversationQuery.data ?? null;
  const policy = autonomyQuery.data?.policy;
  const listeningEnabled = policy?.listeningEnabled ?? false;
  const hasFilters = Boolean(
    status || priority || urgency || platform || requiresHuman || search,
  );
  const brandMissing =
    autonomyQuery.error instanceof ApiError &&
    autonomyQuery.error.code === "BRAND_REQUIRED";

  useEffect(() => {
    if (!selectedId && items[0]) setSelectedId(items[0].id);
  }, [items, selectedId]);

  function selectItem(itemId: string): void {
    setSelectedId(itemId);
    const next = new URLSearchParams(searchParams);
    next.set("item", itemId);
    setSearchParams(next, { replace: true });
  }

  function clearFilters(): void {
    setStatus("");
    setPriority("");
    setUrgency("");
    setPlatform("");
    setRequiresHuman(false);
    setSearch("");
    setSearchInput("");
  }

  const statusTabs: Array<{
    value: EngagementStatus | "";
    label: string;
    count: number;
  }> = [
    { value: "", label: "All", count: totalCount },
    ...ENGAGEMENT_STATUSES.map((item) => ({
      value: item,
      label: engagementStatusLabels[item],
      count: counts[item],
    })),
  ];

  return (
    <div className="animate-fade-up space-y-5">
      <EngagementHeader
        listeningEnabled={listeningEnabled}
        syncing={syncMutation.isPending}
        onSync={() => syncMutation.mutate({})}
      />

      <EngagementPolicyPanel
        brandMissing={brandMissing}
        autonomyError={autonomyQuery.isError ? autonomyQuery.error : null}
        policy={policy}
        autonomyMode={autonomyQuery.data?.autonomyMode}
        pending={autonomyMutation.isPending}
        onRetry={() => void autonomyQuery.refetch()}
        onUpdate={(input) => autonomyMutation.mutate(input)}
      />

      {!brandMissing ? (
        <>
          <EngagementStats summary={summary} />
          <EngagementToolbar
            status={status}
            statusTabs={[...statusTabs]}
            searchInput={searchInput}
            priority={priority}
            urgency={urgency}
            platform={platform}
            requiresHuman={requiresHuman}
            hasFilters={hasFilters}
            onStatusChange={setStatus}
            onSearchInputChange={setSearchInput}
            onSearch={() => setSearch(searchInput.trim())}
            onPriorityChange={setPriority}
            onUrgencyChange={setUrgency}
            onPlatformChange={setPlatform}
            onRequiresHumanChange={setRequiresHuman}
            onClear={clearFilters}
            onRefresh={() => void listQuery.refetch()}
          />
          <EngagementInbox
            items={items}
            selectedId={activeId}
            conversation={conversation}
            listLoading={listQuery.isLoading}
            listError={listQuery.error}
            conversationLoading={conversationQuery.isLoading}
            hasFilters={hasFilters}
            listeningEnabled={listeningEnabled}
            onRetry={() => void listQuery.refetch()}
            onSelect={selectItem}
          />
        </>
      ) : null}
    </div>
  );
}
