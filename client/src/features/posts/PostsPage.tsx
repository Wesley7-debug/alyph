import { useEffect, useMemo, useRef, useState } from "react";
import type { Platform, Post, PostFilters, PostStatus } from "@alyph/shared";
import { useBrands } from "../brands/useBrands";
import { useSettings } from "../settings/useSettings";
import { useSocialAccountList } from "../social-accounts/useSocialAccounts";
import { PostList } from "./components/PostList";
import { PostsCalendarView } from "./components/PostsCalendarView";
import { PostsHeader } from "./components/PostsHeader";
import {
  PostsOverlays,
  type ComposerState,
} from "./components/PostsOverlays";
import { PostsToolbar } from "./components/PostsToolbar";
import { usePost, usePostCalendar, usePostList } from "./usePosts";
import {
  buildMonthGrid,
  todayPartsInTimeZone,
  zonedLocalInputToIso,
} from "./timezone";

type ViewMode = "list" | "calendar";

function fallbackTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function PostsPage() {
  const settings = useSettings();
  const brandsQuery = useBrands();
  const accountsQuery = useSocialAccountList();

  const timezone =
    settings.query.data?.preferences.timezone ?? fallbackTimezone();
  const weekStartsOn =
    settings.query.data?.preferences.weekStartsOn ?? 1;
  const brands = brandsQuery.query.data ?? [];
  const accounts = accountsQuery.data ?? [];
  const readyAccounts = accounts.filter((account) => account.canPublish);

  const [view, setView] = useState<ViewMode>("list");
  const [status, setStatus] = useState<PostStatus | "">("");
  const [platform, setPlatform] = useState<Platform | "">("");
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [composer, setComposer] = useState<ComposerState | null>(null);
  const timezoneInitialized = useRef(false);

  const [calendar, setCalendar] = useState(() => {
    const today = todayPartsInTimeZone(timezone);
    return { year: today.year, monthIndex: today.monthIndex };
  });

  useEffect(() => {
    if (timezoneInitialized.current || !settings.query.data) return;

    timezoneInitialized.current = true;
    const today = todayPartsInTimeZone(timezone);
    setCalendar({ year: today.year, monthIndex: today.monthIndex });
  }, [settings.query.data, timezone]);

  const listFilters: PostFilters = {
    status: status || undefined,
    platform: platform || undefined,
    limit: 100,
  };
  const listQuery = usePostList(listFilters);

  const grid = useMemo(
    () => buildMonthGrid(calendar.year, calendar.monthIndex, weekStartsOn),
    [calendar.year, calendar.monthIndex, weekStartsOn],
  );
  const firstDay = grid[0]?.key ?? `${calendar.year}-01-01`;
  const lastDay = grid[grid.length - 1]?.key ?? `${calendar.year}-12-31`;
  const calendarFilters = useMemo(() => {
    let from: string;
    let to: string;

    try {
      from = zonedLocalInputToIso(`${firstDay}T00:00`, timezone);
      to = zonedLocalInputToIso(`${lastDay}T23:59`, timezone);
    } catch {
      from = `${firstDay}T00:00:00.000Z`;
      to = `${lastDay}T23:59:59.999Z`;
    }

    return {
      from,
      to,
      platform: platform || undefined,
    };
  }, [firstDay, lastDay, platform, timezone]);

  const calendarQuery = usePostCalendar(
    calendarFilters,
    view === "calendar",
  );
  const detailQuery = usePost(selectedPostId, {
    // Keep retry/publishing progress visible while the panel is open.
    refetchInterval: selectedPostId ? 10_000 : false,
  });

  function openComposer(post: Post | null, initialDayKey?: string | null) {
    setComposer({
      key: `${post?.id ?? initialDayKey ?? "new"}-${Date.now()}`,
      post,
      initialDayKey,
    });
  }

  function openDetail(postId: string) {
    setSelectedPostId(postId);
  }

  const activeFilterCount = [status, platform].filter(Boolean).length;
  const hasFilters = activeFilterCount > 0;

  return (
    <div className="animate-fade-up space-y-5">
      <PostsHeader
        showPublishWarning={
          accounts.length > 0 && readyAccounts.length === 0
        }
        onNewPost={() => openComposer(null)}
      />

      <PostsToolbar
        view={view}
        platform={platform}
        status={status}
        hasFilters={hasFilters}
        onViewChange={setView}
        onPlatformChange={setPlatform}
        onStatusChange={setStatus}
        onClear={() => {
          setStatus("");
          setPlatform("");
        }}
        onRefresh={() => {
          if (view === "calendar") {
            void calendarQuery.refetch();
          } else {
            void listQuery.refetch();
          }
        }}
      />

      {view === "list" ? (
        <PostList
          posts={listQuery.data?.items ?? []}
          timezone={timezone}
          loading={listQuery.isFetching}
          error={
            listQuery.isError ? listQuery.error.message : null
          }
          onRetry={() => void listQuery.refetch()}
          onOpen={openDetail}
          onNew={() => openComposer(null)}
        />
      ) : (
        <PostsCalendarView
          calendar={calendar}
          weekStartsOn={weekStartsOn}
          timezone={timezone}
          posts={calendarQuery.data ?? []}
          loading={calendarQuery.isFetching}
          error={
            calendarQuery.isError ? calendarQuery.error.message : null
          }
          onCalendarChange={setCalendar}
          onRetry={() => void calendarQuery.refetch()}
          onOpenPost={openDetail}
          onCreateOnDay={(dayKey) => openComposer(null, dayKey)}
        />
      )}

      <PostsOverlays
        timezone={timezone}
        brands={brands}
        accounts={accounts}
        selectedPostId={selectedPostId}
        detail={{
          post: detailQuery.data ?? null,
          loading: detailQuery.isFetching,
          error: detailQuery.isError ? detailQuery.error.message : null,
        }}
        composer={composer}
        onRefreshDetail={() => void detailQuery.refetch()}
        onCloseDetail={() => setSelectedPostId(null)}
        onEdit={(post) => {
          setSelectedPostId(null);
          openComposer(post);
        }}
        onCloseComposer={() => setComposer(null)}
      />
    </div>
  );
}
