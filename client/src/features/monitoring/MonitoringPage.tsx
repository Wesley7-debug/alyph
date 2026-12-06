import { AlertsPanel } from "./components/AlertsPanel";
import { MonitoringError, MonitoringLoading } from "./components/MonitoringPageStates";
import { MonitoringHealthCards } from "./components/MonitoringHealthCards";
import { MonitoringHeader } from "./components/MonitoringHeader";
import { QueuePanel } from "./components/QueuePanel";
import { TimelinePanel } from "./components/TimelinePanel";
import { WorkerCard } from "./components/WorkerCard";
import { useMonitoring } from "./useMonitoring";

export function MonitoringPage() {
  const { query, verify } = useMonitoring();

  if (query.isPending && !query.data) {
    return <MonitoringLoading />;
  }

  if (query.isError || !query.data) {
    return (
      <MonitoringError
        message={query.error?.message}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data = query.data;
  const enabledWorkers = data.workers.filter((worker) => worker.enabled);
  const healthyWorkers = enabledWorkers.filter(
    (worker) => worker.status === "HEALTHY",
  ).length;

  return (
    <div className="animate-fade-up space-y-6">
      <MonitoringHeader
        generatedAt={data.generatedAt}
        refreshing={query.isFetching}
        verifying={verify.isPending}
        onRefresh={() => void query.refetch()}
        onVerify={() => verify.mutate()}
      />

      <MonitoringHealthCards
        data={data}
        healthyWorkers={healthyWorkers}
        enabledWorkers={enabledWorkers.length}
      />

      <AlertsPanel alerts={data.alerts} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink-950">
              Background workers
            </h2>
            <p className="mt-1 text-xs text-ink-950/45">
              Every worker is checked against its heartbeat and live queue, not
              just process existence.
            </p>
          </div>
          <span className="text-xs text-ink-950/40">
            {data.workers.length} registered
          </span>
        </div>
        <div className="space-y-3">
          {data.workers.map((worker) => (
            <WorkerCard key={worker.key} worker={worker} />
          ))}
        </div>
      </section>

      <QueuePanel data={data} />
      <TimelinePanel events={data.timeline} />
    </div>
  );
}
