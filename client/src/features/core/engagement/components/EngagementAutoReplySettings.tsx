import type {
  EngagementAutonomyInput,
  EngagementPolicy,
  ListeningIntent,
  Platform,
} from "@alyph/shared";
import { LISTENING_INTENTS } from "@alyph/shared";
import { Check } from "lucide-react";
import { cn } from "../../../../lib/utils";
import { platformLabel } from "../engagement-ui";

const AUTO_REPLY_PLATFORMS: Platform[] = ["x", "bluesky"];
const AUTO_REPLY_INTENTS: ListeningIntent[] = [
  "praise",
  "question",
  "recommendation",
  "general_discussion",
  "complaint",
  "purchase_interest",
];

interface EngagementAutoReplySettingsProps {
  policy: EngagementPolicy;
  pending: boolean;
  onUpdate: (input: EngagementAutonomyInput) => void;
}

export function EngagementAutoReplySettings({
  policy,
  pending,
  onUpdate,
}: EngagementAutoReplySettingsProps) {
  return (
    <div className="grid gap-3 border-t border-cream-200 pt-3 md:grid-cols-2">
      <div>
        <p className="text-xs font-semibold text-ink-950">
          Platforms allowed to auto-reply
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {AUTO_REPLY_PLATFORMS.map((item) => {
            const selected = policy.autoPublishPlatforms.includes(item);

            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                disabled={pending}
                onClick={() =>
                  onUpdate({
                    policy: {
                      autoPublishPlatforms: selected
                        ? policy.autoPublishPlatforms.filter(
                            (platform) => platform !== item,
                          )
                        : [...new Set([...policy.autoPublishPlatforms, item])],
                    },
                  })
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
                  selected
                    ? "border-brand-300 bg-brand-50 text-brand-700"
                    : "border-cream-300 bg-white text-ink-950/65 hover:bg-cream-50",
                )}
              >
                {selected ? <Check className="h-3.5 w-3.5" /> : null}
                {platformLabel(item)}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-ink-950">
          Intents Alyph may answer
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {AUTO_REPLY_INTENTS.map((item) => {
            const selected = policy.autoPublishIntents.includes(item);
            const approvalRequired =
              item === "complaint" || item === "purchase_interest";

            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                disabled={pending || approvalRequired}
                onClick={() =>
                  onUpdate({
                    policy: {
                      autoPublishIntents: selected
                        ? policy.autoPublishIntents.filter(
                            (intent) => intent !== item,
                          )
                        : [...new Set([...policy.autoPublishIntents, item])],
                    },
                  })
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-55",
                  selected
                    ? "border-brand-300 bg-brand-50 text-brand-700"
                    : "border-cream-300 bg-white text-ink-950/65 hover:bg-cream-50",
                )}
              >
                {selected ? <Check className="h-3.5 w-3.5" /> : null}
                {LISTENING_INTENTS.find((intent) => intent === item)?.replaceAll(
                  "_",
                  " ",
                )}
                {approvalRequired ? " · review only" : ""}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] text-ink-950/40">
          Complaints and purchase inquiries always wait for your approval.
        </p>
      </div>
    </div>
  );
}
