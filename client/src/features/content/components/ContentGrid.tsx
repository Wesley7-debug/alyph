import type { ContentAsset } from "@alyph/shared";
import { AlertCircle, RefreshCw, Search } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { ContentCard } from "./ContentCard";

function messageOf(error: unknown): string | null {
  return error instanceof Error && error.message ? error.message : null;
}

interface ContentGridProps {
  assets: ContentAsset[];
  pending: boolean;
  error: unknown;
  hasFilters: boolean;
  onRetry: () => void;
  onClearFilters: () => void;
  onOpen: (assetId: string) => void;
}

export function ContentGrid({
  assets,
  pending,
  error,
  hasFilters,
  onRetry,
  onClearFilters,
  onOpen,
}: ContentGridProps) {
  if (pending) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-2xl border border-cream-300 bg-white"
          >
            <div className="aspect-[4/3] animate-pulse bg-cream-100" />
            <div className="space-y-2 p-3">
              <div className="h-3 w-2/3 animate-pulse rounded bg-cream-100" />
              <div className="h-2.5 w-1/3 animate-pulse rounded bg-cream-100" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <section className="rounded-2xl border border-cream-300 bg-white p-6">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-red-50 text-red-600">
          <AlertCircle className="h-5 w-5" />
        </span>
        <h2 className="mt-4 text-xl font-semibold tracking-tight">
          Content could not load
        </h2>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-950/55">
          {messageOf(error) ??
            "Check your connection and try again. Uploaded files are safe."}
        </p>
        <Button
          variant="secondary"
          onClick={onRetry}
          className="mt-5 h-10 rounded-xl"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </Button>
      </section>
    );
  }

  if (assets.length === 0 && hasFilters) {
    return (
      <section className="rounded-2xl border border-cream-300 bg-white p-8 text-center sm:p-12">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-cream-100 text-ink-950/60">
          <Search className="h-5 w-5" />
        </span>
        <h2 className="mt-4 font-display text-xl font-bold tracking-[-0.03em]">
          No files match
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-950/55">
          Try a different search or kind, or clear the filters to see everything
          in your library.
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={onClearFilters}
          className="mt-6 h-10 rounded-xl"
        >
          Clear filters
        </Button>
      </section>
    );
  }

  if (assets.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 2xl:grid-cols-4">
      {assets.map((asset) => (
        <ContentCard
          key={asset.id}
          asset={asset}
          onOpen={() => onOpen(asset.id)}
        />
      ))}
    </div>
  );
}
