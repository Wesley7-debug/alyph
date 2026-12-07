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

export const agentProposalsKey = ["agent", "proposals"] as const;

/**
 * Proposals the agent deliberately left for a human. Approving one sends the
 * reply; dismissing it records that no reply should go out.
 */
export function useAgentProposals() {
  const proposals = useQuery(agentProposalsKey, () => agentApi.listActions(), {
    refetchInterval: 60_000,
  });

  const decide = useMutation(
    (input: { actionId: string; decision: "approve" | "reject" }) =>
      input.decision === "approve"
        ? agentApi.approveAction(input.actionId)
        : agentApi.rejectAction(input.actionId),
    {
      onSuccess: (action) => {
        queryStore.invalidateQueries({ queryKey: agentProposalsKey });
        queryStore.invalidateQueries({ queryKey: agentStatusKey });

        const note = typeof action.result?.note === "string" ? action.result.note : "";
        if (action.status === "EXECUTED") {
          toast.success("Reply sent");
        } else if (note) {
          toast(note);
        } else {
          toast.success("Proposal updated");
        }
      },
      onError: (error) => {
        toast.error(
          error instanceof Error ? error.message : "Could not update the proposal.",
        );
      },
    },
  );

  return { proposals, decide };
}
