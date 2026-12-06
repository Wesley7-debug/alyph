import { useState } from "react";
import type { ContentAsset } from "@alyph/shared";
import { Film, ImageOff, Play } from "lucide-react";
import { formatBytes, formatDate } from "../../../lib/utils";

export function ContentCard({
  asset,
  onOpen,
}: {
  asset: ContentAsset;
  onOpen: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = asset.kind === "image" && !imageFailed;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Preview ${asset.originalName}`}
      className="group overflow-hidden rounded-2xl border border-cream-300 bg-white text-left transition hover:-translate-y-0.5 hover:border-cream-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
    >
      <span className="relative block aspect-[4/3] overflow-hidden bg-cream-100">
        {showImage ? (
          <img
            src={asset.url}
            alt={asset.altText ?? ""}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <span className="flex h-full w-full flex-col items-center justify-center gap-2 bg-ink-950 text-white/75">
            {asset.kind === "video" ? (
              <Film className="h-7 w-7" />
            ) : (
              <ImageOff className="h-7 w-7" />
            )}
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">
              {asset.kind === "video" ? "Video" : "Preview unavailable"}
            </span>
          </span>
        )}

        {asset.kind === "video" ? (
          <span className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm transition group-hover:scale-105">
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            </span>
          </span>
        ) : null}

        <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-white">
          {asset.kind}
        </span>

        {asset.campaign ? (
          <span className="absolute right-2 top-2 max-w-[55%] truncate rounded-full bg-brand-600/90 px-2 py-0.5 text-[10px] font-semibold text-white">
            {asset.campaign}
          </span>
        ) : null}

        <span className="absolute inset-0 flex items-end bg-linear-to-t from-ink-950/55 via-ink-950/0 to-transparent p-2 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-ink-950 shadow-sm">
            Preview
          </span>
        </span>
      </span>

      <span className="block p-2.5 sm:p-3">
        <span className="block truncate text-xs font-semibold text-ink-950 sm:text-sm">
          {asset.originalName}
        </span>
        <span className="mt-0.5 block text-[10px] text-ink-950/45 sm:text-[11px]">
          {formatBytes(asset.sizeBytes)} · {formatDate(asset.createdAt)}
        </span>
        <span className="mt-0.5 block text-[10px] font-medium text-ink-950/40">
          {asset.usageCount === 0
            ? "Unused"
            : `Published ${asset.usageCount}×`}
          {asset.category ? ` · ${asset.category}` : ""}
        </span>

        {asset.tags.length > 0 ? (
          <span className="mt-2 flex flex-wrap gap-1">
            {asset.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-cream-100 px-2 py-0.5 text-[10px] font-medium text-ink-950/55"
              >
                {tag}
              </span>
            ))}
            {asset.tags.length > 2 ? (
              <span className="rounded-full bg-cream-100 px-2 py-0.5 text-[10px] font-medium text-ink-950/55">
                +{asset.tags.length - 2}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
    </button>
  );
}
