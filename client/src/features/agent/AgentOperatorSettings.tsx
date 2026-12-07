import { Activity, Bot, Radio } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/utils";
import { AgentProposals } from "./AgentProposals";
import { useAgent } from "./useAgent";

function relativeTime(value: string | null): string {
  if (!value) return "Not run yet";
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Not run yet";
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

export function AgentOperatorSettings() {
  const { status, updatePolicy, discover } = useAgent();

  if (status.isPending) {
    return <div className="rounded-2xl border border-cream-300 bg-white p-6 text-sm text-ink-950/55">Loading operator settings…</div>;
  }
  if (status.isError || !status.data) {
    return <div className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-700">Operator settings could not load. Refresh and try again.</div>;
  }

  const { policy, runtime, recentRuns, counts } = status.data;
  const latest = recentRuns[0] ?? null;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-cream-300 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Bot className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-ink-950">Continuous AI operator</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-950/55">
              Keep watch on connected accounts, research configured conversations, learn from performance, and take supported publishing and reply actions under your Autopilot permissions.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-sm font-medium text-ink-950">
              {policy.enabled ? "On" : "Off"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={policy.enabled}
              aria-label="Continuous AI operator"
              disabled={!runtime.enabled || updatePolicy.isPending}
              onClick={() => updatePolicy.mutate({ enabled: !policy.enabled })}
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
                policy.enabled ? "bg-brand-600" : "bg-cream-300",
              )}
            >
              <span
                className={cn(
                  "absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform",
                  policy.enabled && "translate-x-5",
                )}
              />
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-cream-200 pt-4 sm:grid-cols-3">
          <div className="rounded-xl bg-cream-50 p-3.5">
            <p className="text-xs text-ink-950/45">Latest agent run</p>
            <p className="mt-1 text-sm font-semibold text-ink-950">{latest?.kind ?? "Waiting for first run"}</p>
            <p className="mt-1 text-xs text-ink-950/50">{relativeTime(latest?.startedAt ?? null)}</p>
          </div>
          <div className="rounded-xl bg-cream-50 p-3.5">
            <p className="text-xs text-ink-950/45">Recent findings</p>
            <p className="mt-1 text-sm font-semibold text-ink-950">{counts.observations} observations</p>
            <p className="mt-1 text-xs text-ink-950/50">{counts.pendingApprovals} items need review</p>
          </div>
          <div className="rounded-xl bg-cream-50 p-3.5">
            <p className="text-xs text-ink-950/45">Runtime mode</p>
            <p className="mt-1 text-sm font-semibold capitalize text-ink-950">{policy.mode}</p>
            <p className="mt-1 text-xs text-ink-950/50">Platform access, reply policy, safety checks and activity limits still apply.</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-cream-200 pt-4">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={discover.isPending}
            disabled={!runtime.enabled || !policy.enabled || discover.isPending}
            onClick={() => discover.mutate()}
          >
            <Radio className="h-4 w-4" />
            Research conversations now
          </Button>
          <span className="text-xs text-ink-950/45">Requires Listening to be on with active keywords.</span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-ink-950/45">
            <Activity className="h-3.5 w-3.5" />
            {runtime.enabled ? "Background worker connected" : "Worker unavailable"}
          </span>
        </div>
      </section>

      <AgentProposals />

      <section className="rounded-2xl border border-cream-300 bg-white p-5 sm:p-6">
        <h3 className="text-sm font-semibold text-ink-950">How autonomy works</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-950/55">
          Brand Autopilot also starts the durable observe, research and analysis loop. Posts use the existing publishing worker; conversation replies use Listening and its reply policy. Routine replies are sent automatically, and the important ones — complaints and legal mentions — stay in the list above until you approve them. Alyph only acts where a connected X or Bluesky integration supports the action and its safety checks pass. DMs, outbound follow-ups and other platforms are not currently available for autonomous execution.
        </p>
        <p className="mt-3 text-xs text-ink-950/45">
          {policy.enabled ? "The agent will run on its configured intervals." : "The agent is paused; no observations or discovery tasks will be scheduled."}
        </p>
      </section>
    </div>
  );
}
