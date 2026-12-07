import type {
  AgentAction,
  AgentActionListResponse,
  AgentManualTriggerResponse,
  AgentPolicyUpdateInput,
  AgentStatusResponse,
} from "@alyph/shared";
import { api } from "../../lib/api";

export const agentApi = {
  getStatus: () => api.get<AgentStatusResponse>("/agent"),
  updatePolicy: (input: AgentPolicyUpdateInput) =>
    api.patch<AgentStatusResponse["policy"]>("/agent/policy", input),
  discover: (reason?: string) =>
    api.post<AgentManualTriggerResponse>("/agent/discover", { reason }),
  listActions: (status: string = "PROPOSED") =>
    api.get<AgentActionListResponse>(
      `/agent/actions?status=${encodeURIComponent(status)}&limit=10`,
    ),
  approveAction: (actionId: string) =>
    api.post<AgentAction>(`/agent/actions/${actionId}/approve`),
  rejectAction: (actionId: string) =>
    api.post<AgentAction>(`/agent/actions/${actionId}/reject`),
};
