import { AlertCircle, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../../components/ui/Button";

export function AnalyticsBrandMissing() {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Create your brand profile before Alyph can collect performance
          analytics.
        </span>
      </div>
      <Link
        to="/dashboard/settings?section=brands"
        className="inline-flex items-center gap-1 font-semibold underline"
      >
        Create a brand
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

interface AnalyticsLoadErrorProps {
  error: unknown;
  onRetry: () => void;
}

export function AnalyticsLoadError({
  error,
  onRetry,
}: AnalyticsLoadErrorProps) {
  return (
    <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <p>
        {error instanceof Error
          ? error.message
          : "Analytics could not be loaded."}
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-2"
        onClick={onRetry}
      >
        Try again
      </Button>
    </section>
  );
}

export function AnalyticsLoading() {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-2xl border border-cream-300 bg-white"
          />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl border border-cream-300 bg-white" />
    </div>
  );
}
