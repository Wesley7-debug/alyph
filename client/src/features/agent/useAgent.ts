import { toast } from "sonner";
import type {
  AgentPolicyUpdateInput,
  AgentStatusResponse,
} from "@alyph/shared";
import { queryStore, useMutation, useQuery } from "../../store/query";
import { agentApi } from "./agent-api";

export const agentStatusKey = ["agent", "status"] as const;

export function useAgent() {
  const status = useQuery(agentStatusKey, agentApi.getStatus, {
    refetchInterval: 60_000,
  });

  const updatePolicy = useMutation(
    (input: AgentPolicyUpdateInput) => agentApi.updatePolicy(input),
    {
      onSuccess: (policy) => {
        queryStore.setQueryData<AgentStatusResponse | undefined>(
          agentStatusKey,
          (current) => (current ? { ...current, policy } : current),
        );
        toast.success("Operator settings saved");
      },
      onError: (error) => {
        toast.error(
          error instanceof Error ? error.message : "Could not save settings.",
        );
      },
    },
  );

  const discover = useMutation(
    () => agentApi.discover("Requested from operator settings"),
    {
      onSuccess: () => {
        queryStore.invalidateQueries({ queryKey: agentStatusKey });
        toast.success("Conversation research queued");
      },
      onError: (error) => {
        toast.error(
          error instanceof Error ? error.message : "Could not start research.",
        );
      },
    },
  );

  return { status, updatePolicy, discover };
}
