import type {
  EngagementStatus,
  ListeningPriority,
  ListeningUrgency,
  Platform,
} from "@alyph/shared";
import {
  LISTENING_PRIORITIES,
  LISTENING_URGENCIES,
  PLATFORMS,
} from "@alyph/shared";
import { RefreshCw, Search, UserRound } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { cn } from "../../../../lib/utils";
import {
  EngagementStatusTabs,
  type EngagementStatusTab,
} from "./EngagementStatusTabs";
import {
  platformLabel,
  priorityLabels,
  urgencyLabels,
} from "../engagement-ui";

const selectClass =
  "h-9 rounded-lg border border-cream-300 bg-white px-2.5 text-xs text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15";

interface EngagementToolbarProps {
  status: EngagementStatus | "";
  statusTabs: EngagementStatusTab[];
  searchInput: string;
  priority: ListeningPriority | "";
  urgency: ListeningUrgency | "";
  platform: Platform | "";
  requiresHuman: boolean;
  hasFilters: boolean;
  onStatusChange: (value: EngagementStatus | "") => void;
  onSearchInputChange: (value: string) => void;
  onSearch: () => void;
  onPriorityChange: (value: ListeningPriority | "") => void;
  onUrgencyChange: (value: ListeningUrgency | "") => void;
  onPlatformChange: (value: Platform | "") => void;
  onRequiresHumanChange: (value: boolean) => void;
  onClear: () => void;
  onRefresh: () => void;
}

export function EngagementToolbar({
  status,
  statusTabs,
  searchInput,
  priority,
  urgency,
  platform,
  requiresHuman,
  hasFilters,
  onStatusChange,
  onSearchInputChange,
  onSearch,
  onPriorityChange,
  onUrgencyChange,
  onPlatformChange,
  onRequiresHumanChange,
  onClear,
  onRefresh,
}: EngagementToolbarProps) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <EngagementStatusTabs
          status={status}
          tabs={statusTabs}
          onChange={onStatusChange}
        />

        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onSearch();
          }}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-950/30" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => onSearchInputChange(event.target.value)}
              placeholder="Search conversations"
              className="h-9 w-52 rounded-lg border border-cream-300 bg-white pl-8 pr-2.5 text-xs text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
            />
          </div>
        </form>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-cream-200 pt-3">
        <select
          value={priority}
          onChange={(event) =>
            onPriorityChange(event.target.value as ListeningPriority | "")
          }
          className={selectClass}
          aria-label="Filter by priority"
        >
          <option value="">All priorities</option>
          {LISTENING_PRIORITIES.map((item) => (
            <option key={item} value={item}>
              {priorityLabels[item]}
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
          aria-label="Refresh engagement"
          onClick={onRefresh}
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>
    </section>
  );
}
