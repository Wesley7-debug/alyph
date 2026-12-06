import { useState } from "react";
import type { AnalyticsPeriod } from "@alyph/shared";
import { ApiError } from "../../lib/api";
import { useAnalytics } from "./useAnalytics";
import { useAnalyticsAutoSync } from "./useAnalyticsAutoSync";
import { AccountsTable } from "./components/AccountsTable";
import { AnalyticsHeader } from "./components/AnalyticsHeader";
import { AnalyticsInsights } from "./components/AnalyticsInsights";
import {
  AnalyticsNotices,
  AnalyticsSyncBanner,
} from "./components/AnalyticsNotices";
import {
  AnalyticsBrandMissing,
  AnalyticsLoadError,
  AnalyticsLoading,
} from "./components/AnalyticsPageStates";
import { AnalyticsSetup } from "./components/AnalyticsSetup";
import { AnalyticsStats } from "./components/AnalyticsStats";
import { AnalyticsTrend } from "./components/AnalyticsTrend";
import { PlatformMix } from "./components/PlatformMix";
import { TopPosts } from "./components/TopPostsTable";

export function AnalyticsPage() {
  const [period, setPeriod] = useState<AnalyticsPeriod>("30d");
  const { query, refresh } = useAnalytics(period);
  const data = query.data;

  const brandMissing =
    query.error instanceof ApiError && query.error.code === "BRAND_REQUIRED";

  useAnalyticsAutoSync(
    data,
    period,
    refresh.isPending,
    refresh.mutate,
  );

  const connectedAccounts =
    data?.capabilities.filter((capability) => capability.connected).length ?? 0;

  return (
    <div className="animate-fade-up space-y-5">
      <AnalyticsHeader
        period={period}
        refreshing={refresh.isPending}
        canRefresh={data?.canRefresh ?? false}
        onPeriodChange={setPeriod}
        onRefresh={() => refresh.mutate(undefined)}
      />

      {brandMissing ? (
        <AnalyticsBrandMissing />
      ) : query.isError ? (
        <AnalyticsLoadError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : query.isLoading || !data ? (
        <AnalyticsLoading />
      ) : (
        <>
          <AnalyticsNotices notices={data.notices} />
          <AnalyticsSyncBanner
            cacheStatus={data.cacheStatus}
            canRefresh={data.canRefresh}
            pending={refresh.isPending}
          />

          {connectedAccounts === 0 ? (
            <AnalyticsSetup />
          ) : (
            <>
              <AnalyticsStats
                data={data}
                connectedAccounts={connectedAccounts}
              />
              <AnalyticsInsights insights={data.insights} />

              <div className="grid gap-3 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,1fr)]">
                <AnalyticsTrend
                  points={data.trend}
                  hasPosts={data.posts.length > 0}
                />
                <PlatformMix
                  platforms={data.platforms}
                  totalImpressions={data.totals.impressions}
                />
              </div>

              <AccountsTable
                accounts={data.accounts}
                lastSyncedAt={data.lastSyncedAt}
              />
              <TopPosts posts={data.posts} />

              {refresh.isError ? (
                <section className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                  {refresh.error instanceof Error
                    ? refresh.error.message
                    : "Analytics could not be refreshed."}
                </section>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}
