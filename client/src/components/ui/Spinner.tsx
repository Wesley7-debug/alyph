import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2
      className={cn("h-5 w-5 animate-spin text-brand-600", className)}
    />
  );
}

export function FullPageLoader({
  label = "Loading...",
}: {
  label?: string;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream-100">
      <Spinner className="h-7 w-7" />
      <p className="text-sm text-ink-950/45">{label}</p>
    </div>
  );
}
