import type {
  AnalyticsOverviewResponse,
  AnalyticsPeriod,
  AnalyticsRefreshResponse,
} from "@alyph/shared";
import { api } from "../../lib/api";

export const analyticsApi = {
  getOverview: (period: AnalyticsPeriod) =>
    api.get<AnalyticsOverviewResponse>(
      `/analytics?period=${encodeURIComponent(period)}`,
    ),
  refresh: (period: AnalyticsPeriod) =>
    api.post<AnalyticsRefreshResponse>("/analytics/refresh", { period }),
};
