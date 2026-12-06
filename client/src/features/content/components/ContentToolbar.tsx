import type { ContentAssetKind } from "@alyph/shared";
import { Loader2, Search } from "lucide-react";
import { cn, formatBytes } from "../../../lib/utils";
import { contentInputClass } from "../content-ui";

const kindTabs: Array<{ id: "all" | ContentAssetKind; label: string }> = [
  { id: "all", label: "All" },
  { id: "image", label: "Images" },
  { id: "video", label: "Videos" },
];

interface ContentToolbarProps {
  search: string;
  kind: "all" | ContentAssetKind;
  hasFilters: boolean;
  assetCount: number;
  totalBytes: number;
  fetching: boolean;
  onSearchChange: (value: string) => void;
  onKindChange: (kind: "all" | ContentAssetKind) => void;
  onClearFilters: () => void;
}

export function ContentToolbar({
  search,
  kind,
  hasFilters,
  assetCount,
  totalBytes,
  fetching,
  onSearchChange,
  onKindChange,
  onClearFilters,
}: ContentToolbarProps) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-3 sm:p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-950/35" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search by name, alt text or tag…"
            className={cn(contentInputClass, "pl-9")}
            aria-label="Search content"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter by kind"
          className="flex shrink-0 gap-1 rounded-xl bg-cream-100 p-1"
        >
          {kindTabs.map((tab) => {
            const selectedTab = kind === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selectedTab}
                onClick={() => onKindChange(tab.id)}
                className={cn(
                  "rounded-lg px-3 py-2 text-xs font-semibold transition",
                  selectedTab
                    ? "bg-white text-ink-950 shadow-sm"
                    : "text-ink-950/50 hover:text-ink-950",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-cream-200 pt-3">
        <p className="flex items-center gap-2 text-xs text-ink-950/45">
          {fetching ? (
            <Loader2 className="h-3 w-3 animate-spin text-brand-600" />
          ) : null}
          <span>
            {assetCount} {assetCount === 1 ? "file" : "files"}
            {assetCount > 0 ? ` · ${formatBytes(totalBytes)}` : ""}
            {assetCount === 100 ? " · latest 100" : ""}
          </span>
        </p>
        {hasFilters ? (
          <button
            type="button"
            onClick={onClearFilters}
            className="text-[11px] font-semibold text-brand-700 transition hover:text-brand-800"
          >
            Clear filters
          </button>
        ) : null}
      </div>
    </section>
  );
}
