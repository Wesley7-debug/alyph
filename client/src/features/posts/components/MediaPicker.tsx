import type { ContentAsset } from "@alyph/shared";
import { Check, ImageOff, Loader2, RefreshCw, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../../components/ui/Button";
import { cn } from "../../../lib/utils";
import { useContentAssets } from "../../content/useContentAssets";

export function MediaPicker({
  selectedIds,
  max = 4,
  onChange,
  onClose,
}: {
  selectedIds: string[];
  max?: number;
  onChange: (assetIds: string[]) => void;
  onClose: () => void;
}) {
  const { query } = useContentAssets({ kind: "image", limit: 100 });
  const assets = query.data ?? [];
  const atLimit = selectedIds.length >= max;

  function toggle(asset: ContentAsset) {
    if (selectedIds.includes(asset.id)) {
      onChange(selectedIds.filter((id) => id !== asset.id));
      return;
    }

    if (atLimit) return;

    onChange([...selectedIds, asset.id]);
  }

  return (
    <div className="rounded-xl border border-cream-300 bg-cream-50/60 p-3">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-ink-950/70">
            Choose from your library
          </p>
          <p className="mt-0.5 text-[11px] text-ink-950/40">
            {selectedIds.length}/{max} selected · images only for now
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close media picker"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {query.isPending ? (
        <div className="flex items-center justify-center rounded-lg border border-cream-300 bg-white p-8 text-sm text-ink-950/45">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading library
        </div>
      ) : query.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{query.error.message}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
            className="mt-3"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      ) : assets.length === 0 ? (
        <div className="rounded-lg border border-dashed border-cream-300 bg-white p-6 text-center text-sm text-ink-950/55">
          <ImageOff className="mx-auto h-5 w-5 text-ink-950/35" />
          <p className="mt-2">Your library has no images yet.</p>
          <Link
            to="/dashboard/content"
            className="mt-2 inline-block font-semibold text-brand-700 hover:text-brand-800"
          >
            Open the content library
          </Link>
        </div>
      ) : (
        <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4 md:grid-cols-5">
          {assets.map((asset) => {
            const selected = selectedIds.includes(asset.id);
            const disabled = !selected && atLimit;

            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => toggle(asset)}
                disabled={disabled}
                aria-pressed={selected}
                title={asset.originalName}
                className={cn(
                  "group relative aspect-square overflow-hidden rounded-lg border bg-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40",
                  selected
                    ? "border-brand-500 ring-2 ring-brand-500/30"
                    : "border-cream-300 hover:border-cream-400",
                  disabled && "cursor-not-allowed opacity-40",
                )}
              >
                <img
                  src={asset.url}
                  alt={asset.altText ?? ""}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                {selected ? (
                  <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-brand-600 text-white shadow">
                    <Check className="h-3 w-3" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
