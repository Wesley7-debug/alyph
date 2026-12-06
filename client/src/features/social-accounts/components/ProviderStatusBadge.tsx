import { cn } from "../../../lib/utils";

export function ProviderStatusBadge({ status }: { status: string }) {
  const connected = status === "CONNECTED";
  const expired = status === "EXPIRED";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ring-1",
        connected && "bg-emerald-50 text-emerald-700 ring-emerald-200",
        expired && "bg-amber-50 text-amber-700 ring-amber-200",
        !connected && !expired && "bg-cream-100 text-ink-950/50 ring-cream-300",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          connected && "bg-emerald-500",
          expired && "bg-amber-500",
          !connected && !expired && "bg-ink-950/30",
        )}
      />
      {connected ? "Connected" : expired ? "Expired" : "Disconnected"}
    </span>
  );
}
