import type { CalendarPost } from "@alyph/shared";
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import {
  buildMonthGrid,
  dateKeyInTimeZone,
  formatPostScheduleCompact,
  monthLabel,
  todayPartsInTimeZone,
  weekdayLabels,
} from "../timezone";
import { platformLabel, postStatusStyle } from "../posts-ui";

export function PostCalendar({
  year,
  monthIndex,
  weekStartsOn,
  timezone,
  posts,
  loading,
  error,
  onRetry,
  onPrev,
  onNext,
  onToday,
  onOpenPost,
  onCreateOnDay,
}: {
  year: number;
  monthIndex: number;
  weekStartsOn: number;
  timezone: string;
  posts: CalendarPost[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onOpenPost: (postId: string) => void;
  onCreateOnDay: (dayKey: string) => void;
}) {
  const grid = buildMonthGrid(year, monthIndex, weekStartsOn);
  const labels = weekdayLabels(weekStartsOn);
  const today = todayPartsInTimeZone(timezone);
  const todayKey = `${today.year}-${String(today.monthIndex + 1).padStart(
    2,
    "0",
  )}-${String(today.day).padStart(2, "0")}`;

  const postsByDay = new Map<string, CalendarPost[]>();

  for (const post of posts) {
    const key = dateKeyInTimeZone(post.scheduledFor, timezone);
    const bucket = postsByDay.get(key);

    if (bucket) {
      bucket.push(post);
    } else {
      postsByDay.set(key, [post]);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-cream-300 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-cream-200 px-4 py-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-[-0.03em]">
            {monthLabel(year, monthIndex)}
          </h2>
          <p className="mt-0.5 text-[11px] text-ink-950/45">
            Times shown in {timezone}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {loading ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin text-ink-950/35" />
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onToday}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onPrev}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onNext}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-7 border-b border-cream-200 bg-cream-50/70">
            {labels.map((label) => (
              <div
                key={label}
                className="px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-950/40"
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {grid.map((cell) => {
              const dayPosts = postsByDay.get(cell.key) ?? [];
              const visible = dayPosts.slice(0, 3);
              const hidden = dayPosts.length - visible.length;
              const isToday = cell.key === todayKey;

              return (
                <div
                  key={cell.key}
                  className={cn(
                    "group min-h-[118px] border-b border-r border-cream-200 p-1.5 transition last:border-r-0",
                    cell.inMonth ? "bg-white" : "bg-cream-50/60",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        "grid h-6 min-w-6 place-items-center rounded-full px-1 text-[11px] font-semibold",
                        isToday
                          ? "bg-brand-600 text-white"
                          : cell.inMonth
                            ? "text-ink-950/65"
                            : "text-ink-950/30",
                      )}
                    >
                      {cell.day}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCreateOnDay(cell.key)}
                      className="grid h-6 w-6 place-items-center rounded-md text-ink-950/25 opacity-100 transition hover:bg-cream-100 hover:text-brand-700 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 sm:opacity-0 sm:group-hover:opacity-100"
                      aria-label={`Create a post on ${cell.key}`}
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {visible.map((post) => (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => onOpenPost(post.id)}
                        className={cn(
                          "block w-full truncate rounded-md border px-1.5 py-1 text-left text-[10px] font-medium transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40",
                          postStatusStyle(post.status),
                        )}
                        title={`${post.brandName} · ${formatPostScheduleCompact(
                          post.scheduledFor,
                          post.scheduledTimezone ?? timezone,
                        )}`}
                      >
                        <span className="font-semibold">
                          {formatPostScheduleCompact(
                            post.scheduledFor,
                            post.scheduledTimezone ?? timezone,
                          )}
                        </span>
                        <span className="opacity-50"> · </span>
                        <span className="truncate">{post.brandName}</span>
                        <span className="ml-1 opacity-50">
                          {post.publications
                            .map((publication) =>
                              platformLabel(publication.platform),
                            )
                            .join(" · ")}
                        </span>
                      </button>
                    ))}

                    {hidden > 0 ? (
                      <button
                        type="button"
                        onClick={() => onOpenPost(dayPosts[3]!.id)}
                        className="block w-full rounded-md px-1.5 py-1 text-left text-[10px] font-semibold text-brand-700 transition hover:bg-brand-50"
                      >
                        +{hidden} more
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
