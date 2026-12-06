import type { ListeningMonitorSettings } from "@alyph/shared";
import { Pause, Play, Radio } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { cn } from "../../../../lib/utils";
import { platformLabel, relativeTime } from "../listening-ui";

interface ListeningStatusProps {
  monitor: ListeningMonitorSettings;
  pending: boolean;
  onToggle: (enabled: boolean) => void;
}

export function ListeningStatus({
  monitor,
  pending,
  onToggle,
}: ListeningStatusProps) {
  return (
    <>
      {!monitor.listeningEnabled ? (
        <section className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 via-white to-cream-50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white">
                  <Radio className="h-4 w-4" />
                </span>
                <h2 className="font-display text-xl font-bold tracking-[-0.03em]">
                  Turn on social listening
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-950/60">
                Social listening is off by default. When you turn it on, Alyph
                monitors your keywords and prepares conversation suggestions.
                Replies are not published automatically.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-ink-950/45">
                You can separately enable automatic replies in Engagement
                settings. Sensitive or uncertain conversations wait for your
                review.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-semibold">
                {monitor.platformCapabilities.map((capability) => (
                  <span
                    key={capability.platform}
                    className={cn(
                      "rounded-full border px-2 py-1",
                      capability.available
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-50 text-slate-500",
                    )}
                    title={capability.reason ?? undefined}
                  >
                    {platformLabel(capability.platform)}
                    {capability.available ? " ready" : " unavailable"}
                  </span>
                ))}
              </div>
            </div>
            <Button
              type="button"
              className="h-10"
              loading={pending}
              onClick={() => onToggle(true)}
            >
              <Play className="h-4 w-4" />
              Turn on listening
            </Button>
          </div>
        </section>
      ) : (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-start gap-2">
            <span className="mt-1 h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                {monitor.autopilotReplies && monitor.autoPublishEnabled
                  ? "Listening + auto-replies are on"
                  : "Listening is on"}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-emerald-800/70">
                {monitor.autopilotReplies && monitor.autoPublishEnabled
                  ? "Alyph monitors continuously and auto-replies within your platform settings. Sensitive conversations wait for you."
                  : "Alyph monitors continuously and prepares replies for approval."}
                {monitor.latestSync?.completedAt
                  ? ` Last scan ${relativeTime(monitor.latestSync.completedAt)}.`
                  : ""}
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={pending}
            onClick={() => onToggle(false)}
          >
            <Pause className="h-3.5 w-3.5" />
            Pause listening
          </Button>
        </section>
      )}

      {monitor.latestSync?.errors &&
      monitor.latestSync.errors.length > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          <span className="font-semibold">Last scan notes: </span>
          {monitor.latestSync.errors
            .map((error) => error.message)
            .slice(0, 3)
            .join(" · ")}
        </section>
      ) : null}
    </>
  );
}
