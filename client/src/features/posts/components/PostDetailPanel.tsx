import { useEffect, useMemo, useState } from "react";
import type { Post } from "@alyph/shared";
import {
  AlertCircle,
  CalendarClock,
  ExternalLink,
  Film,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import {
  defaultScheduleLocalValue,
  formatInTimeZone,
  formatPostSchedule,
  getSupportedTimeZones,
  isoToZonedLocalInput,
  zonedLocalInputToIso,
} from "../timezone";
import {
  errorMessage,
  isEditable,
  isRetryable,
  isSchedulable,
  platformLabel,
  publicationStatusStyle,
} from "../posts-ui";
import { usePostMutations } from "../usePosts";
import { PostStatusBadge } from "./PostStatusBadge";

export function PostDetailPanel({
  post,
  loading,
  error,
  timezone,
  onClose,
  onEdit,
  onRefresh,
}: {
  post: Post | null;
  loading: boolean;
  error: string | null;
  timezone: string;
  onClose: () => void;
  onEdit: (post: Post) => void;
  onRefresh: () => void;
}) {
  const {
    scheduleMutation,
    cancelMutation,
    retryMutation,
    deleteMutation,
  } = usePostMutations();
  const timeZones = useMemo(() => getSupportedTimeZones(), []);
  const [scheduleLocal, setScheduleLocal] = useState(
    defaultScheduleLocalValue(timezone),
  );
  const [scheduleTimezone, setScheduleTimezone] = useState(timezone);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  useEffect(() => {
    if (!post) return;

    const nextTimezone = post.scheduledTimezone ?? timezone;
    setScheduleTimezone(nextTimezone);
    setScheduleLocal(
      post.scheduledFor
        ? isoToZonedLocalInput(post.scheduledFor, nextTimezone)
        : defaultScheduleLocalValue(nextTimezone),
    );
    setScheduleError(null);
  }, [post, timezone]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const busy =
    scheduleMutation.isPending ||
    cancelMutation.isPending ||
    retryMutation.isPending ||
    deleteMutation.isPending;

  async function schedulePost(mode: "schedule" | "now") {
    if (!post) return;

    setScheduleError(null);

    try {
      const scheduledFor =
        mode === "now"
          ? new Date(Date.now() + 15_000).toISOString()
          : zonedLocalInputToIso(scheduleLocal, scheduleTimezone);

      if (new Date(scheduledFor).getTime() <= Date.now()) {
        setScheduleError("Choose a time in the future.");
        return;
      }

      await scheduleMutation.mutateAsync({
        postId: post.id,
        input: { scheduledFor, timezone: scheduleTimezone },
      });
    } catch (scheduleFailure) {
      setScheduleError(errorMessage(scheduleFailure));
    }
  }

  async function cancelPost() {
    if (!post) return;

    try {
      await cancelMutation.mutateAsync(post.id);
    } catch {
      // The mutation hook shows the server's message.
    }
  }

  async function retryPost() {
    if (!post) return;

    try {
      await retryMutation.mutateAsync(post.id);
    } catch {
      // The mutation hook shows the server's message.
    }
  }

  async function deletePost() {
    if (!post) return;

    try {
      await deleteMutation.mutateAsync(post.id);
      onClose();
    } catch {
      // The mutation hook shows the server's message.
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-ink-950/35 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Post details"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        aria-label="Close post details"
      />

      <aside className="relative z-10 h-full w-full max-w-lg overflow-y-auto border-l border-cream-300 bg-white shadow-2xl">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-cream-200 bg-white/95 px-4 py-4 backdrop-blur sm:px-5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-950/40">
              Post details
            </p>
            <h2 className="mt-1 truncate font-display text-xl font-bold tracking-[-0.03em]">
              {post?.brandName ?? "Loading post"}
            </h2>
            {loading ? (
              <p className="mt-1 flex items-center gap-1 text-[10px] text-ink-950/40">
                <Loader2 className="h-3 w-3 animate-spin" />
                Refreshing
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close post details"
          >
            <X className="h-5 w-5" />
          </Button>
        </header>

        <div className="space-y-5 p-4 sm:p-5">
          {!post && !error ? (
            <div className="space-y-3">
              <div className="h-7 w-32 animate-pulse rounded-full bg-cream-100" />
              <div className="h-28 animate-pulse rounded-xl bg-cream-100" />
              <div className="h-20 animate-pulse rounded-xl bg-cream-100" />
            </div>
          ) : error && !post ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <p className="font-semibold">Could not load this post</p>
              <p className="mt-1">{error}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRefresh}
                className="mt-3"
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </Button>
            </div>
          ) : post ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <PostStatusBadge status={post.status} />
                <span className="text-xs text-ink-950/50">
                  {post.publications.length}{" "}
                  {post.publications.length === 1 ? "delivery" : "deliveries"}
                </span>
              </div>

              <div className="rounded-xl border border-cream-300 bg-cream-50/50 p-3">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-950/80">
                  {post.body.trim() ? post.body : "No text"}
                </p>
              </div>

              {post.media.length > 0 ? (
                <div>
                  <p className="mb-2 text-xs font-semibold text-ink-950/60">
                    Media
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {post.media.map((media) => (
                      <a
                        key={media.id}
                        href={media.asset.url}
                        target="_blank"
                        rel="noreferrer"
                        className="aspect-square overflow-hidden rounded-lg border border-cream-300 bg-cream-100"
                      >
                        {media.asset.kind === "image" ? (
                          <img
                            src={media.asset.url}
                            alt={media.asset.altText ?? ""}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center bg-ink-950 text-white">
                            <Film className="h-5 w-5" />
                          </span>
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="rounded-xl border border-cream-300 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink-950/65">
                  <CalendarClock className="h-4 w-4 text-ink-950/40" />
                  Schedule
                </div>
                <p className="mt-1.5 text-sm text-ink-950/70">
                  {post.scheduledFor
                    ? formatPostSchedule(
                        post.scheduledFor,
                        post.scheduledTimezone ?? timezone,
                      )
                    : "Not scheduled"}
                </p>
                {post.scheduledFor ? (
                  <p className="mt-1 text-[11px] text-ink-950/40">
                    {post.scheduledTimezone ?? timezone}
                    {post.publishedAt
                      ? ` · published ${formatInTimeZone(
                          post.publishedAt,
                          timezone,
                          {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}`
                      : ""}
                  </p>
                ) : null}
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-ink-950/60">
                  Deliveries
                </p>
                <div className="space-y-2">
                  {post.publications.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-cream-300 p-3 text-sm text-ink-950/50">
                      No accounts selected yet.
                    </div>
                  ) : (
                    post.publications.map((publication) => (
                      <div
                        key={publication.id}
                        className="rounded-xl border border-cream-300 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-ink-950/75">
                              {platformLabel(publication.platform)} · @
                              {publication.accountHandle}
                            </p>
                            <p className="mt-0.5 text-[10px] text-ink-950/40">
                              {publication.attempts}/
                              {publication.maxAttempts} attempts
                              {publication.nextAttemptAt
                                ? ` · auto-retry ${formatPostSchedule(
                                    publication.nextAttemptAt,
                                    post.scheduledTimezone ?? timezone,
                                  )}`
                                : ""}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                              publicationStatusStyle(publication.status),
                            )}
                          >
                            {publication.status.replaceAll("_", " ")}
                          </span>
                        </div>

                        {publication.lastError ? (
                          <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] leading-relaxed text-red-700">
                            {publication.lastError.message}
                            {publication.lastError.code
                              ? ` (${publication.lastError.code})`
                              : ""}
                          </div>
                        ) : null}

                        {publication.externalUrl ? (
                          <a
                            href={publication.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:text-brand-800"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open published post
                          </a>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {isSchedulable(post.status) ? (
                <section className="rounded-xl border border-cream-300 p-3">
                  <p className="text-xs font-semibold text-ink-950/65">
                    {post.status === "SCHEDULED"
                      ? "Reschedule"
                      : "Schedule"}
                  </p>
                  <label
                    htmlFor="detail-schedule"
                    className="mb-1 mt-2 block text-[11px] font-semibold text-ink-950/45"
                  >
                    Date and time
                  </label>
                  <input
                    id="detail-schedule"
                    type="datetime-local"
                    value={scheduleLocal}
                    onChange={(event) =>
                      setScheduleLocal(event.target.value)
                    }
                    className="h-10 w-full rounded-lg border border-cream-300 bg-white px-2.5 text-sm text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
                  />
                  <label
                    htmlFor="detail-timezone"
                    className="mb-1 mt-2 block text-[11px] font-semibold text-ink-950/45"
                  >
                    Timezone
                  </label>
                  <select
                    id="detail-timezone"
                    value={scheduleTimezone}
                    onChange={(event) =>
                      setScheduleTimezone(event.target.value)
                    }
                    className="h-10 w-full rounded-lg border border-cream-300 bg-white px-2.5 text-sm text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
                  >
                    {timeZones.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>

                  {scheduleError ? (
                    <p className="mt-2 text-[11px] text-red-600">
                      {scheduleError}
                    </p>
                  ) : null}

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void schedulePost("schedule")}
                      loading={scheduleMutation.isPending}
                    >
                      <CalendarClock className="h-4 w-4" />
                      {post.status === "SCHEDULED" ? "Reschedule" : "Schedule"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void schedulePost("now")}
                      disabled={busy}
                    >
                      <Send className="h-4 w-4" />
                      Publish now
                    </Button>
                  </div>
                </section>
              ) : null}

              {scheduleError && !isSchedulable(post.status) ? (
                <p className="text-xs text-red-600">{scheduleError}</p>
              ) : null}

              <div className="flex flex-wrap gap-2 border-t border-cream-200 pt-4">
                {isEditable(post.status) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onEdit(post)}
                    disabled={busy}
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </Button>
                ) : null}

                {post.status === "SCHEDULED" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void cancelPost()}
                    loading={cancelMutation.isPending}
                  >
                    <X className="h-4 w-4" />
                    Cancel schedule
                  </Button>
                ) : null}

                {isRetryable(post.status) ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void retryPost()}
                    loading={retryMutation.isPending}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Retry failed
                  </Button>
                ) : null}

                {isEditable(post.status) ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => void deletePost()}
                    loading={deleteMutation.isPending}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                ) : null}
              </div>

              {busy ? (
                <p className="flex items-center gap-1.5 text-[11px] text-ink-950/40">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Updating post
                </p>
              ) : null}

              {error ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
