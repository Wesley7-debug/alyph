import { useEffect, useMemo, useState } from "react";
import type {
  Brand,
  Post,
  SocialAccountSummary,
} from "@alyph/shared";
import {
  POST_TEXT_LIMITS,
  platformTextLength,
  splitPlatformGraphemes,
} from "@alyph/shared";
import {
  AlertCircle,
  CalendarClock,
  Film,
  ImagePlus,
  Link2,
  Loader2,
  Save,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import { useContentAssets } from "../../content/useContentAssets";
import { MediaPicker } from "./MediaPicker";
import { usePostMutations } from "../usePosts";
import {
  defaultScheduleLocalValue,
  formatInTimeZone,
  getSupportedTimeZones,
  isoToZonedLocalInput,
  zonedLocalInputToIso,
} from "../timezone";
import { errorMessage, platformLabel } from "../posts-ui";

interface CopyOverride {
  enabled: boolean;
  body: string;
}

export function PostComposer({
  post,
  brands,
  accounts,
  defaultTimezone,
  initialDayKey,
  onClose,
}: {
  post: Post | null;
  brands: Brand[];
  accounts: SocialAccountSummary[];
  defaultTimezone: string;
  initialDayKey?: string | null;
  onClose: () => void;
}) {
  const {
    generateDraftMutation,
    createMutation,
    updateMutation,
    scheduleMutation,
  } = usePostMutations();
  const { query: contentQuery } = useContentAssets({
    kind: "image",
    limit: 100,
  });
  const timeZones = useMemo(() => getSupportedTimeZones(), []);

  const [brandId, setBrandId] = useState(post?.brandId ?? brands[0]?.id ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>(
    () =>
      post?.publications
        .map((publication) => publication.socialAccountId)
        .filter((id): id is string => id !== null) ?? [],
  );
  const [overrides, setOverrides] = useState<Record<string, CopyOverride>>(
    () => {
      const next: Record<string, CopyOverride> = {};

      for (const publication of post?.publications ?? []) {
        if (publication.socialAccountId && publication.body !== null) {
          next[publication.socialAccountId] = {
            enabled: true,
            body: publication.body,
          };
        }
      }

      return next;
    },
  );
  const [mediaAssetIds, setMediaAssetIds] = useState<string[]>(
    () => post?.media.map((media) => media.assetId) ?? [],
  );
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [timezone, setTimezone] = useState(
    post?.scheduledTimezone ?? defaultTimezone,
  );
  const [scheduleLocal, setScheduleLocal] = useState(() => {
    if (initialDayKey) return `${initialDayKey}T09:00`;
    if (post?.scheduledFor) {
      return isoToZonedLocalInput(
        post.scheduledFor,
        post.scheduledTimezone ?? defaultTimezone,
      );
    }

    return defaultScheduleLocalValue(
      post?.scheduledTimezone ?? defaultTimezone,
    );
  });
  const [error, setError] = useState<string | null>(null);
  const [showAiBrief, setShowAiBrief] = useState(false);
  const [aiBrief, setAiBrief] = useState("");
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (!brandId && brands[0]) setBrandId(brands[0].id);
  }, [brandId, brands]);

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

  const assetById = useMemo(() => {
    const map = new Map(
      (contentQuery.data ?? []).map((asset) => [asset.id, asset]),
    );

    for (const media of post?.media ?? []) {
      map.set(media.assetId, media.asset);
    }

    return map;
  }, [contentQuery.data, post?.media]);

  const selectedAccounts = accounts.filter((account) =>
    selectedAccountIds.includes(account.id),
  );
  const readyAccounts = accounts.filter((account) => account.canPublish);
  const saving =
    createMutation.isPending ||
    updateMutation.isPending ||
    scheduleMutation.isPending;

  async function generateDraft() {
    setAiError(null);

    try {
      const suggestion = await generateDraftMutation.mutateAsync({
        brandId,
        brief: aiBrief,
        ...(selectedAccounts.length > 0
          ? { platforms: [...new Set(selectedAccounts.map((account) => account.platform))] }
          : {}),
      });
      setBody(suggestion.body);
      if (selectedAccounts.length > 0 && suggestion.variations.length > 0) {
        const byPlatform = new Map(
          suggestion.variations.map((variation) => [variation.platform, variation.text]),
        );
        setOverrides((current) => {
          const next = { ...current };
          for (const account of selectedAccounts) {
            const text = byPlatform.get(account.platform);
            if (text) next[account.id] = { enabled: true, body: text };
          }
          return next;
        });
      }
      toast.success("AI draft added. Review it before saving or scheduling.");
      setShowAiBrief(false);
    } catch (generationError) {
      setAiError(errorMessage(generationError));
    }
  }

  function toggleAccount(account: SocialAccountSummary) {
    if (!account.canPublish && !selectedAccountIds.includes(account.id)) {
      return;
    }

    setSelectedAccountIds((current) =>
      current.includes(account.id)
        ? current.filter((id) => id !== account.id)
        : [...current, account.id],
    );

    setOverrides((current) => {
      if (current[account.id]) return current;

      return {
        ...current,
        [account.id]: { enabled: false, body: "" },
      };
    });
  }

  function setOverride(accountId: string, next: CopyOverride) {
    setOverrides((current) => ({ ...current, [accountId]: next }));
  }

  function removeMedia(assetId: string) {
    setMediaAssetIds((current) =>
      current.filter((id) => id !== assetId),
    );
  }

  function validateForSchedule(): string | null {
    if (!brandId) return "Choose a brand first.";
    if (selectedAccountIds.length === 0) {
      return "Choose at least one account to publish to.";
    }
    if (!body.trim() && mediaAssetIds.length === 0) {
      return "Add some text or media before scheduling.";
    }

    for (const account of selectedAccounts) {
      if (!account.canPublish) {
        return (
          account.publishUnavailableReason ??
          `${platformLabel(account.platform)} is not ready to publish.`
        );
      }

      const override = overrides[account.id];
      const text = override?.enabled ? override.body : body;
      const limit = POST_TEXT_LIMITS[account.platform];

      if (limit !== undefined && platformTextLength(text, account.platform) > limit) {
        return `${platformLabel(account.platform)} allows ${limit} characters. Shorten the copy for @${account.handle}.`;
      }
    }

    return null;
  }

  function buildInput() {
    return {
      brandId,
      body,
      mediaAssetIds,
      publications: selectedAccountIds.map((socialAccountId) => {
        const override = overrides[socialAccountId];

        return {
          socialAccountId,
          body: override?.enabled ? override.body : null,
        };
      }),
    };
  }

  async function saveDraft() {
    setError(null);

    try {
      if (post) {
        await updateMutation.mutateAsync({
          postId: post.id,
          input: buildInput(),
        });
      } else {
        await createMutation.mutateAsync(buildInput());
      }

      toast.success("Draft saved");
      onClose();
    } catch (saveError) {
      setError(errorMessage(saveError));
    }
  }

  async function schedulePost(mode: "schedule" | "now") {
    const validation = validateForSchedule();

    if (validation) {
      setError(validation);
      return;
    }

    setError(null);

    try {
      const scheduledFor =
        mode === "now"
          ? new Date(Date.now() + 15_000).toISOString()
          : zonedLocalInputToIso(scheduleLocal, timezone);

      if (new Date(scheduledFor).getTime() <= Date.now()) {
        setError("Choose a time in the future.");
        return;
      }

      let target = post;

      if (target) {
        target = await updateMutation.mutateAsync({
          postId: target.id,
          input: buildInput(),
        });
      } else {
        target = await createMutation.mutateAsync(buildInput());
      }

      await scheduleMutation.mutateAsync({
        postId: target.id,
        input: { scheduledFor, timezone },
      });

      onClose();
    } catch (scheduleError) {
      setError(errorMessage(scheduleError));
    }
  }

  const schedulePreview = (() => {
    try {
      const iso = zonedLocalInputToIso(scheduleLocal, timezone);
      return formatInTimeZone(iso, "UTC", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return null;
    }
  })();

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-ink-950/40 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={post ? "Edit post" : "New post"}
    >
      <div className="mx-auto my-2 w-full max-w-5xl overflow-hidden rounded-2xl border border-cream-300 bg-white shadow-2xl sm:my-6">
        <header className="flex items-start justify-between gap-4 border-b border-cream-200 px-4 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-950/40">
              {post ? "Edit draft" : "Composer"}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-[-0.04em]">
              {post ? "Edit your post" : "Write a post"}
            </h2>
            <p className="mt-1 text-xs text-ink-950/50">
              One post, one schedule, delivered to every selected account.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close composer"
          >
            <X className="h-5 w-5" />
          </Button>
        </header>

        <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_330px]">
          <div className="space-y-5">
            <div>
              <label
                htmlFor="post-brand"
                className="mb-1.5 block text-xs font-semibold text-ink-950/60"
              >
                Brand
              </label>
              {brands.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  Create a brand before writing a post.{" "}
                  <Link
                    to="/dashboard/settings"
                    className="font-semibold underline"
                  >
                    Open settings
                  </Link>
                </div>
              ) : brands.length === 1 ? (
                <div className="flex h-11 items-center rounded-lg border border-cream-300 bg-cream-50 px-3 text-sm font-medium text-ink-950">
                  {brands[0].name}
                </div>
              ) : (
                <select
                  id="post-brand"
                  value={brandId}
                  onChange={(event) => setBrandId(event.target.value)}
                  className="h-11 w-full rounded-lg border border-cream-300 bg-white px-3 text-sm text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
                >
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-end justify-between gap-2">
                <label
                  htmlFor="post-body"
                  className="text-xs font-semibold text-ink-950/60"
                >
                  Post text
                </label>
                <span className="text-[11px] text-ink-950/35">
                  {splitPlatformGraphemes(body).length} characters
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowAiBrief((current) => !current)}
                  disabled={!brandId || saving || generateDraftMutation.isPending}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate with AI
                </Button>
              </div>
              <textarea
                id="post-body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                rows={7}
                placeholder="What do you want to say?"
                className="w-full resize-y rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
              />
              <p className="mt-1 text-[11px] leading-relaxed text-ink-950/40">
                Platform limits: X 280 · Bluesky 300 · LinkedIn 3,000.
                Overrides below can shorten a specific platform.
              </p>
              {showAiBrief ? (
                <div className="mt-3 rounded-xl border border-brand-200 bg-brand-50/50 p-3">
                  <label htmlFor="post-ai-brief" className="mb-1.5 block text-xs font-semibold text-ink-950/60">
                    What should this post be about?
                  </label>
                  <textarea
                    id="post-ai-brief"
                    value={aiBrief}
                    onChange={(event) => setAiBrief(event.target.value)}
                    placeholder="A quick idea, announcement, question, or point you want to make..."
                    rows={3}
                    maxLength={1200}
                    className="w-full rounded-lg border border-cream-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-ink-950 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
                    disabled={generateDraftMutation.isPending}
                  />
                  {aiError ? <p className="mt-2 text-xs text-red-700" role="alert">{aiError}</p> : null}
                  <Button
                    type="button"
                    size="sm"
                    loading={generateDraftMutation.isPending}
                    disabled={generateDraftMutation.isPending || aiBrief.trim().length < 1}
                    onClick={() => void generateDraft()}
                    className="mt-2 bg-brand-600 text-white hover:bg-brand-700"
                  >
                    {!generateDraftMutation.isPending ? <Sparkles className="h-4 w-4" /> : null}
                    Generate draft
                  </Button>
                </div>
              ) : null}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-ink-950/60">
                    Media
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-950/40">
                    Up to 4 images. Video publishing is coming later.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowMediaPicker((current) => !current)}
                  disabled={mediaAssetIds.length >= 4 && !showMediaPicker}
                >
                  <ImagePlus className="h-4 w-4" />
                  {showMediaPicker ? "Hide library" : "Add media"}
                </Button>
              </div>

              {mediaAssetIds.length > 0 ? (
                <div className="mb-3 grid grid-cols-4 gap-2">
                  {mediaAssetIds.map((assetId) => {
                    const asset = assetById.get(assetId);

                    return (
                      <div
                        key={assetId}
                        className="group relative aspect-square overflow-hidden rounded-lg border border-cream-300 bg-cream-100"
                      >
                        {asset?.kind === "image" ? (
                          <img
                            src={asset.url}
                            alt={asset.altText ?? ""}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-ink-950 text-white">
                            <Film className="h-5 w-5" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => removeMedia(assetId)}
                          className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-ink-950/70 text-white transition hover:bg-ink-950"
                          aria-label="Remove media"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {showMediaPicker ? (
                <MediaPicker
                  selectedIds={mediaAssetIds}
                  onChange={setMediaAssetIds}
                  onClose={() => setShowMediaPicker(false)}
                />
              ) : null}
            </div>

            {selectedAccounts.length > 0 ? (
              <div>
                <div className="mb-2">
                  <p className="text-xs font-semibold text-ink-950/60">
                    Per-platform copy
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-950/40">
                    Leave unchecked to use the main post text.
                  </p>
                </div>
                <div className="space-y-2">
                  {selectedAccounts.map((account) => {
                    const override = overrides[account.id] ?? {
                      enabled: false,
                      body: "",
                    };
                    const effective = override.enabled ? override.body : body;
                    const limit = POST_TEXT_LIMITS[account.platform];
                    const overLimit =
                      limit !== undefined &&
                      platformTextLength(effective, account.platform) > limit;

                    return (
                      <div
                        key={account.id}
                        className="rounded-xl border border-cream-300 bg-cream-50/50 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs font-semibold text-ink-950/70">
                            <input
                              type="checkbox"
                              checked={override.enabled}
                              onChange={(event) =>
                                setOverride(account.id, {
                                  enabled: event.target.checked,
                                  body:
                                    event.target.checked && !override.body
                                      ? body
                                      : override.body,
                                })
                              }
                              className="h-4 w-4 rounded border-cream-400 text-brand-600 focus:ring-brand-500"
                            />
                            Customize for {platformLabel(account.platform)} @
                            {account.handle}
                          </label>
                          <span
                            className={cn(
                              "text-[10px] font-medium",
                              overLimit
                                ? "text-red-600"
                                : "text-ink-950/35",
                            )}
                          >
                            {platformTextLength(effective, account.platform)}
                            {limit !== undefined ? ` / ${limit}` : ""}
                          </span>
                        </div>
                        {override.enabled ? (
                          <textarea
                            value={override.body}
                            onChange={(event) =>
                              setOverride(account.id, {
                                enabled: true,
                                body: event.target.value,
                              })
                            }
                            rows={3}
                            className="mt-2 w-full resize-y rounded-lg border border-cream-300 bg-white px-3 py-2 text-sm leading-relaxed text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
                            placeholder={`Copy for ${platformLabel(
                              account.platform,
                            )}`}
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <aside className="space-y-4">
            <section className="rounded-xl border border-cream-300 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-ink-950/70">
                    Publish to
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-950/40">
                    {selectedAccountIds.length} selected
                  </p>
                </div>
                <Link
                  to="/dashboard/accounts"
                  className="text-[11px] font-semibold text-brand-700 hover:text-brand-800"
                >
                  Manage
                </Link>
              </div>

              {accounts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-cream-300 bg-cream-50 p-3 text-xs leading-relaxed text-ink-950/55">
                  No accounts connected.{" "}
                  <Link
                    to="/dashboard/accounts"
                    className="font-semibold text-brand-700"
                  >
                    Connect X or Bluesky
                  </Link>
                  .
                </div>
              ) : (
                <div className="space-y-2">
                  {accounts.map((account) => {
                    const selected = selectedAccountIds.includes(account.id);
                    const disabled = !account.canPublish && !selected;

                    return (
                      <label
                        key={account.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-2 rounded-lg border p-2 transition",
                          selected
                            ? "border-brand-300 bg-brand-50/60"
                            : "border-cream-200 hover:border-cream-300",
                          disabled && "cursor-not-allowed opacity-55",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleAccount(account)}
                          disabled={disabled}
                          className="mt-0.5 h-4 w-4 rounded border-cream-400 text-brand-600 focus:ring-brand-500"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-ink-950/75">
                            {platformLabel(account.platform)} · @
                            {account.handle}
                          </span>
                          <span
                            className={cn(
                              "mt-0.5 block text-[10px] leading-relaxed",
                              account.canPublish
                                ? "text-emerald-700"
                                : "text-amber-700",
                            )}
                          >
                            {account.canPublish
                              ? "Ready to publish"
                              : account.publishUnavailableReason ??
                                "Not ready to publish"}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {accounts.length > 0 && readyAccounts.length === 0 ? (
                <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800">
                  <AlertCircle className="mr-1 inline h-3.5 w-3.5" />
                  No account can publish yet. Enable “Publish posts” and
                  reconnect if the permission prompt requires it.{" "}
                  <Link
                    to="/dashboard/accounts"
                    className="font-semibold underline"
                  >
                    Open accounts
                  </Link>
                </div>
              ) : null}
            </section>

            <section className="rounded-xl border border-cream-300 p-3">
              <div className="mb-2 flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-ink-950/45" />
                <p className="text-xs font-semibold text-ink-950/70">
                  Schedule
                </p>
              </div>

              <label
                htmlFor="post-schedule"
                className="mb-1 block text-[11px] font-semibold text-ink-950/50"
              >
                Date and time
              </label>
              <input
                id="post-schedule"
                type="datetime-local"
                value={scheduleLocal}
                onChange={(event) => setScheduleLocal(event.target.value)}
                className="h-10 w-full rounded-lg border border-cream-300 bg-white px-2.5 text-sm text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
              />

              <label
                htmlFor="post-timezone"
                className="mb-1 mt-3 block text-[11px] font-semibold text-ink-950/50"
              >
                Timezone
              </label>
              <select
                id="post-timezone"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                className="h-10 w-full rounded-lg border border-cream-300 bg-white px-2.5 text-sm text-ink-950 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
              >
                {timeZones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-[11px] leading-relaxed text-ink-950/40">
                {schedulePreview
                  ? `Saved as ${schedulePreview} UTC`
                  : "Choose a valid local time."}
              </p>
            </section>

            {error ? (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="space-y-2">
              <Button
                type="button"
                onClick={() => void schedulePost("schedule")}
                loading={saving}
                disabled={!brandId || selectedAccountIds.length === 0}
                className="w-full"
              >
                <CalendarClock className="h-4 w-4" />
                Schedule post
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void schedulePost("now")}
                disabled={saving || !brandId || selectedAccountIds.length === 0}
                className="w-full"
              >
                <Send className="h-4 w-4" />
                Publish now
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void saveDraft()}
                disabled={saving || !brandId}
                className="w-full"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save as draft
              </Button>
            </div>

            <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-ink-950/35">
              <Link2 className="mt-0.5 h-3 w-3 shrink-0" />
              Scheduling queues each account delivery independently. You can
              cancel before publishing starts.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
