import type { EngagementItem } from "@alyph/shared";
import { cn } from "../../../../lib/utils";
import {
  decisionLabels,
  engagementKindLabels,
  engagementStatusLabels,
  engagementStatusStyles,
  engagementTime,
  intentLabels,
  platformLabel,
  priorityLabels,
  priorityStyles,
  urgencyLabels,
} from "../engagement-ui";

export function EngagementList({
  items,
  selectedId,
  onSelect,
}: {
  items: EngagementItem[];
  selectedId: string | null;
  onSelect: (itemId: string) => void;
}) {
  return (
    <div className="divide-y divide-cream-200 overflow-hidden rounded-2xl border border-cream-300 bg-white">
      {items.map((item) => {
        const selected = item.id === selectedId;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={cn(
              "flex w-full items-start gap-3 p-4 text-left transition",
              selected ? "bg-brand-50/60" : "hover:bg-cream-50",
            )}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-cream-100 text-xs font-bold uppercase text-ink-950/55">
              {item.author.trim().charAt(0) || "?"}
            </span>

            <span className="min-w-0 flex-1">
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink-950">
                    {item.author}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-ink-950/40">
                    {platformLabel(item.platform)}
                    {" · "}
                    {engagementKindLabels[item.kind]}
                    {item.authorHandle ? ` · @${item.authorHandle}` : ""}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[9px] font-semibold",
                      engagementStatusStyles[item.status],
                    )}
                  >
                    {engagementStatusLabels[item.status]}
                  </span>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[9px] font-semibold",
                      priorityStyles[item.priority],
                    )}
                  >
                    {priorityLabels[item.priority]}
                  </span>
                </span>
              </span>

              <span className="mt-1.5 line-clamp-2 block text-xs leading-relaxed text-ink-950/55">
                {item.message}
              </span>

              <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-ink-950/30">
                <span>{intentLabels[item.intent]}</span>
                <span>·</span>
                <span>{urgencyLabels[item.urgency]}</span>
                {item.autoPublishEligible ? (
                  <>
                    <span>·</span>
                    <span className="font-semibold text-emerald-600">
                      {decisionLabels.auto_publish}
                    </span>
                  </>
                ) : null}
                <span>·</span>
                <span>{engagementTime(item.createdAt)}</span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
