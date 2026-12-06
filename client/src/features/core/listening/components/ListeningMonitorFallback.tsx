import { AlertCircle, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../../../components/ui/Button";
import { listeningErrorMessage } from "../listening-ui";

interface ListeningMonitorFallbackProps {
  brandMissing: boolean;
  error: unknown;
  loading: boolean;
  onRetry: () => void;
}

export function ListeningMonitorFallback({
  brandMissing,
  error,
  loading,
  onRetry,
}: ListeningMonitorFallbackProps) {
  if (brandMissing) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Create your brand profile before tracking keywords and mentions.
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

  if (error) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <p>{listeningErrorMessage(error)}</p>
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

  if (loading) {
    return (
      <div className="h-40 animate-pulse rounded-2xl border border-cream-300 bg-white" />
    );
  }

  return null;
}
