import type { AutonomyMode } from "@alyph/shared";
import { cn } from "../../../lib/utils";
import { autonomyLabels, autonomyTones } from "../brands-ui";

export function AutonomyBadge({
  mode,
  className,
}: {
  mode: AutonomyMode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]",
        autonomyTones[mode],
        className,
      )}
    >
      {autonomyLabels[mode]}
    </span>
  );
}
