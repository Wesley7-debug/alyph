import { useEffect, useRef } from "react";
import type {
  AnalyticsOverviewResponse,
  AnalyticsPeriod,
} from "@alyph/shared";

/**
 * Fetches the first useful snapshot once per selected period when the cache is
 * empty. The ref prevents a failed provider call from creating a request loop.
 */
export function useAnalyticsAutoSync(
  data: AnalyticsOverviewResponse | undefined,
  period: AnalyticsPeriod,
  refreshPending: boolean,
  refresh: () => void,
): void {
  const autoSync = useRef<AnalyticsPeriod | null>(null);

  useEffect(() => {
    if (!data || refreshPending) return;
    if (data.cacheStatus !== "empty" || !data.canRefresh) return;
    if (autoSync.current === period) return;

    autoSync.current = period;
    refresh();
  }, [data, period, refresh, refreshPending]);
}
