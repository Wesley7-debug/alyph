import type { Platform, PostStatus } from "@alyph/shared";
import { PLATFORMS, POST_STATUSES } from "@alyph/shared";
import { CalendarDays, LayoutList, RefreshCw } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import { platformLabel, postStatusLabel } from "../posts-ui";

type ViewMode = "list" | "calendar";

const selectClass =
  "h-9 rounded-lg border border-cream-300 bg-white px-2.5 text-xs text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15";

interface PostsToolbarProps {
  view: ViewMode;
  platform: Platform | "";
  status: PostStatus | "";
  hasFilters: boolean;
  onViewChange: (view: ViewMode) => void;
  onPlatformChange: (platform: Platform | "") => void;
  onStatusChange: (status: PostStatus | "") => void;
  onClear: () => void;
  onRefresh: () => void;
}

export function PostsToolbar({
  view,
  platform,
  status,
  hasFilters,
  onViewChange,
  onPlatformChange,
  onStatusChange,
  onClear,
  onRefresh,
}: PostsToolbarProps) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl border border-cream-300 bg-cream-50 p-1">
          <button
            type="button"
            onClick={() => onViewChange("list")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              view === "list"
                ? "bg-white text-ink-950 shadow-sm"
                : "text-ink-950/45 hover:text-ink-950/70",
            )}
          >
            <LayoutList className="h-3.5 w-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => onViewChange("calendar")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              view === "calendar"
                ? "bg-white text-ink-950 shadow-sm"
                : "text-ink-950/45 hover:text-ink-950/70",
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Calendar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          {view === "list" ? (
            <select
              value={status}
              onChange={(event) =>
                onStatusChange(event.target.value as PostStatus | "")
              }
              className={selectClass}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {POST_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {postStatusLabel(item)}
                </option>
              ))}
            </select>
          ) : null}

          {hasFilters ? (
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>
              Clear
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onRefresh}
            aria-label="Refresh posts"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}
