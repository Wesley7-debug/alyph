import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "../../../components/ui/Button";

export function MonitoringLoading() {
  return (
    <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-cream-300 bg-white p-6">
      <div className="flex items-center gap-3 text-sm text-ink-950/50">
        <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
        Loading monitoring data…
      </div>
    </div>
  );
}

export function MonitoringError({
  message,
  onRetry,
}: {
  message: string | undefined;
  onRetry: () => void;
}) {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-6 sm:p-8">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-red-50 text-red-600">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <h2 className="mt-4 text-xl font-semibold tracking-tight">
        Monitoring could not load
      </h2>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-950/55">
        {message ??
          "Check the API connection and administrator permissions, then try again."}
      </p>
      <Button variant="secondary" onClick={onRetry} className="mt-5 h-10 rounded-xl">
        <RefreshCw className="h-4 w-4" />
        Try again
      </Button>
    </section>
  );
}
