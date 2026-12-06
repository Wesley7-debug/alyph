import type {
  ApproveStrategyResponse,
  GenerateStrategyInput,
  StrategyFilters,
  StrategyPlanningResult,
  WeeklyStrategy,
} from "@alyph/shared";
import { api } from "../../../lib/api";

function queryString(filters: StrategyFilters): string {
  const params = new URLSearchParams();

  if (filters.weekOf) params.set("weekOf", filters.weekOf);
  if (filters.status) params.set("status", filters.status);
  if (filters.limit) params.set("limit", String(filters.limit));

  const query = params.toString();
  return query ? `?${query}` : "";
}

export const strategiesApi = {
  list: (filters: StrategyFilters = {}) =>
    api.get<WeeklyStrategy[]>(`/strategies${queryString(filters)}`),
  get: (strategyId: string) =>
    api.get<WeeklyStrategy>(`/strategies/${strategyId}`),
  generate: (input: GenerateStrategyInput) =>
    api.post<WeeklyStrategy>("/strategies/generate", input),
  approve: (strategyId: string) =>
    api.post<ApproveStrategyResponse>(`/strategies/${strategyId}/approve`),
  plan: (strategyId: string) =>
    api.post<StrategyPlanningResult>(`/strategies/${strategyId}/plan`),
};
