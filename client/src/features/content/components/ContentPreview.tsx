import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import type {
  ContentAsset,
  ContentAssetUpdateInput,
} from "@alyph/shared";
import {
  AlertCircle,
  CalendarDays,
  ExternalLink,
  FileType2,
  HardDrive,
  ImageOff,
  Save,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { formatBytes, formatDate } from "../../../lib/utils";
import {
  contentHelperClass,
  contentInputClass,
  contentLabelClass,
  contentTextareaClass,
} from "../content-ui";

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 50;

export function ContentPreview({
  asset,
  saving,
  saveError,
  deleting,
  deleteError,
  onSave,
  onDelete,
  onClose,
}: {
  asset: ContentAsset;
  saving: boolean;
  saveError: string | null;
  deleting: boolean;
  deleteError: string | null;
  onSave: (input: ContentAssetUpdateInput) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [altText, setAltText] = useState(asset.altText ?? "");
  const [description, setDescription] = useState(asset.description ?? "");
  const [category, setCategory] = useState(asset.category ?? "");
  const [campaign, setCampaign] = useState(asset.campaign ?? "");
  const [campaignEndsAt, setCampaignEndsAt] = useState(
    asset.campaignEndsAt?.slice(0, 10) ?? "",
  );
  const [tags, setTags] = useState<string[]>(asset.tags);
  const [tagDraft, setTagDraft] = useState("");
  const [tagError, setTagError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }

    window.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function addTag() {
    const value = tagDraft.trim();

    if (!value) return;

    if (value.length > MAX_TAG_LENGTH) {
      setTagError(`Tags can be at most ${MAX_TAG_LENGTH} characters.`);
      return;
    }

    if (tags.length >= MAX_TAGS) {
      setTagError(`You can add up to ${MAX_TAGS} tags.`);
      return;
    }

    if (tags.some((tag) => tag.toLowerCase() === value.toLowerCase())) {
      setTagDraft("");
      setTagError(null);
      return;
    }

    setTags([...tags, value]);
    setTagDraft("");
    setTagError(null);
  }

  function removeTag(tagToRemove: string) {
    setTags(tags.filter((tag) => tag !== tagToRemove));
    setTagError(null);
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag();
      return;
    }

    if (event.key === "Backspace" && !tagDraft && tags.length > 0) {
      event.preventDefault();
      setTags(tags.slice(0, -1));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const pending = tagDraft.trim();
    const nextTags = [...tags];

    if (pending) {
      if (pending.length > MAX_TAG_LENGTH) {
        setTagError(`Tags can be at most ${MAX_TAG_LENGTH} characters.`);
        return;
      }

      const duplicate = nextTags.some(
        (tag) => tag.toLowerCase() === pending.toLowerCase(),
      );

      if (!duplicate && nextTags.length >= MAX_TAGS) {
        setTagError(`You can add up to ${MAX_TAGS} tags.`);
        return;
      }

      if (!duplicate) {
        nextTags.push(pending);
      }
    }

    setTagDraft("");
    onSave({
      altText: altText.trim() || null,
      description: description.trim() || null,
      category: category.trim() || null,
      campaign: campaign.trim() || null,
      campaignEndsAt: campaignEndsAt
        ? new Date(`${campaignEndsAt}T23:59:59.999Z`).toISOString()
        : null,
      tags: nextTags,
    });
  }

  const normalizedAltText = altText.trim() || null;
  const normalizedDescription = description.trim() || null;
  const normalizedCategory = category.trim() || null;
  const normalizedCampaign = campaign.trim() || null;
  const normalizedCampaignEndsAt = asset.campaignEndsAt?.slice(0, 10) ?? "";
  const altTextChanged = normalizedAltText !== (asset.altText ?? null);
  const detailsChanged =
    normalizedDescription !== (asset.description ?? null) ||
    normalizedCategory !== (asset.category ?? null) ||
    normalizedCampaign !== (asset.campaign ?? null) ||
    campaignEndsAt !== normalizedCampaignEndsAt;
  const tagsChanged =
    tags.length !== asset.tags.length ||
    tags.some((tag, index) => tag !== asset.tags[index]);
  const dirty =
    altTextChanged || detailsChanged || tagsChanged || Boolean(tagDraft.trim());

  const typeLabel = `${asset.contentType
    .replace(/^(image|video)\//, "")
    .toUpperCase()} ${asset.kind}`;

  return (
    <div
      role="presentation"
      onMouseDown={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/70 p-2 backdrop-blur-sm sm:p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Preview ${asset.originalName}`}
        onMouseDown={(event) => event.stopPropagation()}
        className="grid max-h-[94vh] w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl lg:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)]"
      >
        <div className="relative flex min-h-[220px] items-center justify-center bg-ink-950 lg:min-h-0">
          {mediaFailed ? (
            <div className="flex flex-col items-center gap-2 p-8 text-white/70">
              <ImageOff className="h-8 w-8" />
              <p className="text-xs">
                Preview unavailable. The signed link may have expired.
              </p>
            </div>
          ) : asset.kind === "image" ? (
            <img
              src={asset.url}
              alt={asset.altText ?? ""}
              onError={() => setMediaFailed(true)}
              className="max-h-[45vh] w-full object-contain lg:max-h-[94vh]"
            />
          ) : (
            <video
              src={asset.url}
              controls
              autoPlay
              playsInline
              onError={() => setMediaFailed(true)}
              className="max-h-[45vh] w-full bg-black object-contain lg:max-h-[94vh]"
            />
          )}
        </div>

        <div className="flex max-h-[94vh] flex-col overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950/35">
                Asset details
              </p>
              <h2 className="mt-1 truncate font-display text-xl font-bold tracking-[-0.03em]">
                {asset.originalName}
              </h2>
              <a
                href={asset.url}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 transition hover:text-brand-800"
              >
                Open original
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-950/45 transition hover:bg-cream-100 hover:text-ink-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-cream-50 p-2.5">
              <dt className="flex items-center gap-1 text-ink-950/40">
                <HardDrive className="h-3 w-3" />
                Size
              </dt>
              <dd className="mt-1 font-semibold text-ink-950/70">
                {formatBytes(asset.sizeBytes)}
              </dd>
            </div>
            <div className="rounded-lg bg-cream-50 p-2.5">
              <dt className="flex items-center gap-1 text-ink-950/40">
                <FileType2 className="h-3 w-3" />
                Type
              </dt>
              <dd className="mt-1 truncate font-semibold text-ink-950/70">
                {typeLabel}
              </dd>
            </div>
            <div className="col-span-2 rounded-lg bg-cream-50 p-2.5">
              <dt className="flex items-center gap-1 text-ink-950/40">
                <CalendarDays className="h-3 w-3" />
                Published usage
              </dt>
              <dd className="mt-1 font-semibold text-ink-950/70">
                {asset.usageCount === 0
                  ? "Not published yet"
                  : `${asset.usageCount} time${asset.usageCount === 1 ? "" : "s"}${
                      asset.lastUsedAt
                        ? ` · last ${formatDate(asset.lastUsedAt)}`
                        : ""
                    }`}
              </dd>
            </div>
            <div className="col-span-2 rounded-lg bg-cream-50 p-2.5">
              <dt className="flex items-center gap-1 text-ink-950/40">
                <CalendarDays className="h-3 w-3" />
                Uploaded
              </dt>
              <dd className="mt-1 font-semibold text-ink-950/70">
                {formatDate(asset.createdAt)}
              </dd>
            </div>
          </dl>

          <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
            <div>
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="content-alt-text"
                  className={contentLabelClass}
                >
                  Alt text
                </label>
                <span className="mb-1.5 text-[10px] text-ink-950/30">
                  {altText.length}/1000
                </span>
              </div>
              <textarea
                id="content-alt-text"
                value={altText}
                onChange={(event) => setAltText(event.target.value)}
                placeholder="Describe the image for accessibility and AI context."
                rows={3}
                maxLength={1000}
                disabled={saving}
                className={contentTextareaClass}
              />
            </div>

            <div>
              <label htmlFor="content-description" className={contentLabelClass}>
                AI description
              </label>
              <textarea
                id="content-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What is in this asset, who it is for and when it is useful."
                rows={3}
                maxLength={2000}
                disabled={saving}
                className={contentTextareaClass}
              />
              <p className={contentHelperClass}>
                This is the main text Alyph uses to match the asset to a topic.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="content-category" className={contentLabelClass}>
                  Category
                </label>
                <input
                  id="content-category"
                  type="text"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  placeholder="e.g. Product"
                  maxLength={80}
                  disabled={saving}
                  className={contentInputClass}
                />
              </div>
              <div>
                <label htmlFor="content-campaign" className={contentLabelClass}>
                  Campaign
                </label>
                <input
                  id="content-campaign"
                  type="text"
                  value={campaign}
                  onChange={(event) => setCampaign(event.target.value)}
                  placeholder="e.g. Spring launch"
                  maxLength={80}
                  disabled={saving}
                  className={contentInputClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor="content-campaign-end" className={contentLabelClass}>
                Campaign ends
              </label>
              <input
                id="content-campaign-end"
                type="date"
                value={campaignEndsAt}
                onChange={(event) => setCampaignEndsAt(event.target.value)}
                disabled={saving}
                className={contentInputClass}
              />
              <p className={contentHelperClass}>
                Alyph will not select expired campaign assets for new plans.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3">
                <span className={contentLabelClass}>Tags</span>
                <span className="mb-1.5 text-[10px] text-ink-950/30">
                  {tags.length}/{MAX_TAGS}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 rounded-lg border border-cream-300 bg-white p-2 transition focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/15">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-cream-100 py-1 pl-2 pr-1 text-[11px] font-medium text-ink-950/65"
                  >
                    <Tag className="h-3 w-3 text-ink-950/30" />
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      aria-label={`Remove ${tag} tag`}
                      disabled={saving}
                      className="grid h-5 w-5 place-items-center rounded-full text-ink-950/35 transition hover:bg-white hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(event) => {
                    setTagDraft(event.target.value);
                    setTagError(null);
                  }}
                  onKeyDown={handleTagKeyDown}
                  placeholder={
                    tags.length === 0
                      ? "Add a tag and press Enter"
                      : "Add another…"
                  }
                  maxLength={MAX_TAG_LENGTH}
                  disabled={saving}
                  aria-label="Add a tag"
                  className="h-7 min-w-[120px] flex-1 bg-transparent px-1 text-xs text-ink-950 outline-none placeholder:text-ink-950/30 disabled:cursor-not-allowed"
                />
              </div>
              <p className={contentHelperClass}>
                Press Enter or comma after each tag. Tags make the library
                searchable.
              </p>
              {tagError ? (
                <p className="mt-1 text-[11px] text-red-600" role="alert">
                  {tagError}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream-200 pt-4">
              <p
                className="min-h-4 text-xs leading-relaxed text-red-600"
                role="alert"
              >
                {saveError ?? ""}
              </p>
              <Button
                type="submit"
                size="sm"
                loading={saving}
                disabled={!dirty}
                className="bg-brand-600 text-white hover:bg-brand-700"
              >
                <Save className="h-4 w-4" />
                {dirty ? "Save details" : "Saved"}
              </Button>
            </div>
          </form>

          <div className="mt-5 border-t border-cream-200 pt-4">
            {confirmingDelete ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Delete this file?
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-red-700/80">
                  It will be removed from the library and object storage. Posts
                  or planned strategies that still use it must be updated first.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={deleting}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={deleting}
                    onClick={onDelete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete file
                  </Button>
                </div>
                {deleteError ? (
                  <p className="mt-2 text-[11px] text-red-700" role="alert">
                    {deleteError}
                  </p>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-red-600 transition hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete file
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
