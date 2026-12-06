import type { Platform } from "@alyph/shared";
import { PLATFORMS } from "@alyph/shared";
import { Check } from "lucide-react";
import { cn } from "../../../../lib/utils";
import { platformLabel } from "../listening-ui";

const SUPPORTED_PLATFORMS: Platform[] = PLATFORMS.filter(
  (platform) => platform === "x" || platform === "bluesky",
);

interface KeywordPlatformPickerProps {
  platforms: Platform[];
  onToggle: (platform: Platform) => void;
}

export function KeywordPlatformPicker({
  platforms,
  onToggle,
}: KeywordPlatformPickerProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-ink-950/50">
      <span className="font-semibold uppercase tracking-[0.1em]">
        Platforms
      </span>
      {SUPPORTED_PLATFORMS.map((platform) => {
        const selected = platforms.includes(platform);

        return (
          <button
            key={platform}
            type="button"
            aria-pressed={selected}
            onClick={() => onToggle(platform)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
              selected
                ? "border-brand-300 bg-brand-50 text-brand-700"
                : "border-cream-300 bg-white text-ink-950/55 hover:bg-cream-50",
            )}
          >
            {selected ? <Check className="h-3 w-3" /> : null}
            {platformLabel(platform)}
          </button>
        );
      })}
      <span className="text-ink-950/35">
        {platforms.length === 0 ? "All available platforms" : ""}
      </span>
    </div>
  );
}
