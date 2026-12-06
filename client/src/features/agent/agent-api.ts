import type {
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
};
