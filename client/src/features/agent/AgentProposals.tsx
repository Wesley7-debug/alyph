import { Check, ShieldAlert, X } from "lucide-react";
import type { AgentAction, AgentRisk } from "@alyph/shared";
import { Button } from "../../components/ui/Button";
import { useAgentProposals } from "./useAgent";

const RISK_STYLES: Record<AgentRisk, string> = {
  low: "bg-cream-100 text-ink-950/60",
  medium: "bg-amber-50 text-amber-700",
  high: "bg-orange-50 text-orange-700",
  critical: "bg-red-50 text-red-700",
};

const RISK_HINT: Record<AgentRisk, string> = {
  low: "Routine",
  medium: "Routine",
  high: "Important: a person must approve this",
  critical: "Important: a person must approve this",
};

function snippet(action: AgentAction): string {
  const text = action.observation?.text ?? "";
  return text.length > 180 ? `${text.slice(0, 180).trimEnd()}…` : text;
}

function ProposalCard({
  action,
  pending,
  onDecide,
}: {
  action: AgentAction;
  pending: boolean;
  onDecide: (decision: "approve" | "reject") => void;
}) {
  return (
    <article className="rounded-xl border border-cream-200 bg-cream-50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${RISK_STYLES[action.risk]}`}
        >
          {RISK_HINT[action.risk]}
        </span>
        <span className="text-xs text-ink-950/45">
          {action.targetPlatform ?? "unknown platform"}
          {action.observation?.authorHandle ? ` · ${action.observation.authorHandle}` : ""}
        </span>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-ink-950">{action.rationale}</p>

      {action.observation?.text ? (
        <p className="mt-2 line-clamp-3 rounded-lg bg-white p-2.5 text-xs leading-relaxed text-ink-950/60">
          {snippet(action)}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          loading={pending}
          disabled={pending}
          onClick={() => onDecide("approve")}
        >
          <Check className="h-4 w-4" />
          Approve and send
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() => onDecide("reject")}
        >
          <X className="h-4 w-4" />
          Dismiss
        </Button>
      </div>
    </article>
  );
}

/** The proposals the agent held back because they are important. */
export function AgentProposals() {
  const { proposals, decide } = useAgentProposals();

  const items = proposals.data?.items ?? [];
  const busyId = decide.isPending ? decide.variables?.actionId ?? null : null;

  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700">
          <ShieldAlert className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-ink-950">Waiting for your approval</h3>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-950/55">
            Autopilot sends routine replies on its own. Anything important — a
            complaint or a legal mention — stays here until you approve it or
            dismiss it.
          </p>
        </div>
      </div>

      {proposals.isPending ? (
        <p className="mt-4 text-sm text-ink-950/50">Loading proposals…</p>
      ) : proposals.isError ? (
        <p className="mt-4 text-sm text-red-700">
          Proposals could not load. Refresh and try again.
        </p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-ink-950/50">
          Nothing is waiting. The agent has no important proposals right now.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {items.map((action) => (
            <ProposalCard
              key={action.id}
              action={action}
              pending={busyId === action.id}
              onDecide={(decision) => decide.mutate({ actionId: action.id, decision })}
            />
          ))}
        </div>
      )}
    </section>
  );
}
