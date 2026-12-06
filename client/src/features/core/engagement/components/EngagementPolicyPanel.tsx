import type {
  AutonomyMode,
  EngagementAutonomyInput,
  EngagementPolicy,
} from "@alyph/shared";
import { AlertCircle, ArrowRight, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../../../components/ui/Button";
import { engagementErrorMessage } from "../engagement-ui";
import { EngagementAutoReplySettings } from "./EngagementAutoReplySettings";

interface EngagementPolicyPanelProps {
  brandMissing: boolean;
  autonomyError: unknown;
  policy: EngagementPolicy | undefined;
  autonomyMode: AutonomyMode | undefined;
  pending: boolean;
  onRetry: () => void;
  onUpdate: (input: EngagementAutonomyInput) => void;
}

export function EngagementPolicyPanel({
  brandMissing,
  autonomyError,
  policy,
  autonomyMode,
  pending,
  onRetry,
  onUpdate,
}: EngagementPolicyPanelProps) {
  if (brandMissing) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Create your brand profile before Alyph can analyze and reply in your
            voice.
          </span>
        </div>
        <Link
          to="/dashboard/settings?section=brands"
          className="inline-flex items-center gap-1 font-semibold underline"
        >
          Create a brand
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    );
  }

  if (autonomyError) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <p>{engagementErrorMessage(autonomyError)}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2"
          onClick={onRetry}
        >
          Try again
        </Button>
      </section>
    );
  }

  if (!policy) return null;

  const listeningEnabled = policy.listeningEnabled;

  return (
    <section className="space-y-3 rounded-2xl border border-cream-300 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-cream-100 text-ink-950/60">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink-950">
              {listeningEnabled
                ? `Listening is on · ${autonomyMode === "autopilot" ? "Autopilot" : "Approval"} mode`
                : "Social listening is off"}
            </p>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-ink-950/45">
              {listeningEnabled
                ? autonomyMode === "autopilot"
                  ? "Alyph monitors your keywords and handles eligible comments and replies automatically. Platform limits and sensitive case review still apply."
                  : "Alyph monitors your keywords and prepares replies for approval before anything is sent."
                : "Turn listening on to monitor comments and mentions. Autopilot or approval follows your business autonomy setting."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {listeningEnabled ? (
            <>
              <Link
                to="/dashboard/settings?section=brands"
                className="rounded-lg border border-cream-300 bg-cream-50 px-3 py-2 text-xs font-medium text-ink-950/60 hover:bg-cream-100"
              >
                Change autonomy in settings
              </Link>
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={pending}
                onClick={() =>
                  onUpdate({ policy: { listeningEnabled: false } })
                }
              >
                Pause listening
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              loading={pending}
              onClick={() => onUpdate({ policy: { listeningEnabled: true } })}
            >
              Turn on listening
            </Button>
          )}
        </div>
      </div>

      {listeningEnabled &&
      policy.autopilotReplies &&
      policy.autoPublishEnabled ? (
        <EngagementAutoReplySettings
          policy={policy}
          pending={pending}
          onUpdate={onUpdate}
        />
      ) : null}
    </section>
  );
}
