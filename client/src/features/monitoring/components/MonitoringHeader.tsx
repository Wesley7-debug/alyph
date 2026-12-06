import { HeartPulse, RefreshCw } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { relativeTime } from "../monitoring-ui";

interface MonitoringHeaderProps {
  generatedAt: string;
  refreshing: boolean;
  verifying: boolean;
  onRefresh: () => void;
  onVerify: () => void;
}

export function MonitoringHeader({
  generatedAt,
  refreshing,
  verifying,
  onRefresh,
  onVerify,
}: MonitoringHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-medium text-ink-950/45">Administration</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.04em]">
          System monitoring
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-950/55">
          External keep-alive pings, worker heartbeats, queue health and the
          recovery timeline for this deployment.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-950/40">
          Auto-refreshes every 15s · {relativeTime(generatedAt)}
        </span>
        <Button variant="secondary" onClick={onRefresh} loading={refreshing}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
        <Button onClick={onVerify} loading={verifying}>
          <HeartPulse className="h-4 w-4" />
          Run health check
        </Button>
      </div>
    </header>
  );
}
