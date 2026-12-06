import type { PostSummary } from "@alyph/shared";
import {
  CalendarClock,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import {
  formatPostSchedule,
  formatPostScheduleCompact,
} from "../timezone";
import {
  platformLabel,
  publicationStatusStyle,
} from "../posts-ui";
import { PostStatusBadge } from "./PostStatusBadge";

function PublicationChips({ post }: { post: PostSummary }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {post.publications.map((publication) => (
        <span
          key={publication.id}
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-medium",
            publicationStatusStyle(publication.status),
          )}
        >
          <span>{platformLabel(publication.platform)}</span>
          <span className="opacity-60">@{publication.accountHandle}</span>
        </span>
      ))}
    </div>
  );
}

export function PostList({
  posts,
  timezone,
  loading,
  error,
  onRetry,
  onOpen,
  onNew,
}: {
  posts: PostSummary[];
  timezone: string;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (postId: string) => void;
  onNew: () => void;
}) {
  if (loading && posts.length === 0) {
    return (
      <div className="grid gap-3 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_value, index) => (
          <div
            key={index}
            className="h-44 animate-pulse rounded-2xl border border-cream-300 bg-white"
          />
        ))}
      </div>
    );
  }

  if (error && posts.length === 0) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6 text-sm text-red-700">
        <p className="font-semibold">Could not load posts</p>
        <p className="mt-1">{error}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="mt-4"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </Button>
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-cream-300 bg-white px-6 py-12 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-cream-100 text-ink-950/55">
          <CalendarClock className="h-6 w-6" />
        </span>
        <h2 className="mt-4 font-display text-2xl font-bold tracking-[-0.04em]">
          Nothing on the calendar yet
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-950/55">
          Write a post, choose the accounts, and schedule it. Published and
          failed deliveries will stay visible here with their status.
        </p>
        <Button type="button" onClick={onNew} className="mt-5">
          <Plus className="h-4 w-4" />
          Write a post
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {posts.map((post) => {
        const externalUrl = post.publications.find(
          (publication) => publication.externalUrl,
        )?.externalUrl;
        const scheduleLabel = post.scheduledFor
          ? formatPostSchedule(post.scheduledFor, post.scheduledTimezone ?? timezone)
          : "Not scheduled";
        const compactSchedule = post.scheduledFor
          ? formatPostScheduleCompact(
              post.scheduledFor,
              post.scheduledTimezone ?? timezone,
            )
          : null;

        return (
          <article
            key={post.id}
            className="group flex flex-col rounded-2xl border border-cream-300 bg-white p-4 text-left transition hover:border-cream-400 hover:shadow-md"
          >
            <button
              type="button"
              onClick={() => onOpen(post.id)}
              className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-950/40">
                    {post.brandName}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-950/55">
                    <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{scheduleLabel}</span>
                  </p>
                </div>
                <PostStatusBadge status={post.status} />
              </div>

              <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-ink-950/80">
                {post.bodyPreview}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ink-950/45">
                {post.mediaCount > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="h-3.5 w-3.5" />
                    {post.mediaCount} {post.mediaCount === 1 ? "file" : "files"}
                  </span>
                ) : null}
                {compactSchedule ? (
                  <span className="sm:hidden">{compactSchedule}</span>
                ) : null}
              </div>

              <div className="mt-3">
                <PublicationChips post={post} />
              </div>
            </button>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-cream-200 pt-3">
              <span className="text-[11px] text-ink-950/40">
                {post.publications.length === 0
                  ? "No accounts selected"
                  : `${post.publications.length} ${
                      post.publications.length === 1 ? "delivery" : "deliveries"
                    }`}
              </span>
              <div className="flex items-center gap-1">
                {externalUrl ? (
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(event) => event.stopPropagation()}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-950/45 transition hover:bg-cream-100 hover:text-ink-950"
                    aria-label="Open published post"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => onOpen(post.id)}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 transition hover:bg-brand-50"
                >
                  Details
                </button>
              </div>
            </div>
          </article>
        );
      })}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-cream-300 bg-white p-4 text-sm text-ink-950/45 md:col-span-2">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Refreshing
        </div>
      ) : null}
    </div>
  );
}
