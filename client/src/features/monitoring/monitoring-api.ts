import type { MonitoringOverviewResponse } from "@alyph/shared";
import { api } from "../../lib/api";

export const monitoringApi = {
  getOverview: () =>
    api.get<MonitoringOverviewResponse>("/admin/monitoring"),
  verify: () =>
    api.post<MonitoringOverviewResponse>("/admin/monitoring/verify"),
};
