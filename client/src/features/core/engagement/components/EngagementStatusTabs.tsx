import type { EngagementStatus } from "@alyph/shared";
import { cn } from "../../../../lib/utils";

export interface EngagementStatusTab {
  value: EngagementStatus | "";
  label: string;
  count: number;
}

interface EngagementStatusTabsProps {
  status: EngagementStatus | "";
  tabs: EngagementStatusTab[];
  onChange: (value: EngagementStatus | "") => void;
}

export function EngagementStatusTabs({
  status,
  tabs,
  onChange,
}: EngagementStatusTabsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tabs.map((tab) => {
        const active = status === tab.value;

        return (
          <button
            key={tab.value || "all"}
            type="button"
            onClick={() => onChange(tab.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition",
              active
                ? "bg-brand-600 text-white"
                : "text-ink-950/50 hover:bg-cream-100 hover:text-ink-950",
            )}
          >
            {tab.label}
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[9px]",
                active
                  ? "bg-white/20 text-white"
                  : "bg-cream-100 text-ink-950/45",
              )}
            >
              {tab.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
