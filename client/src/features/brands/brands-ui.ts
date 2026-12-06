import type { LucideIcon } from "lucide-react";
import { CheckCheck, Rocket } from "lucide-react";
import type { AutonomyMode } from "@alyph/shared";

export const brandsCardClass =
  "rounded-2xl border border-cream-300 bg-white p-5 sm:p-6";

export const brandsInputClass =
  "h-11 w-full rounded-lg border border-cream-300 bg-white px-3 text-sm text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-ink-950/45";

export const brandsTextareaClass =
  "w-full rounded-lg border border-cream-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-ink-950/45";

export const brandsLabelClass =
  "mb-1.5 block text-xs font-semibold text-ink-950/60";

export const brandsHelperClass =
  "mt-1 text-[11px] leading-relaxed text-ink-950/40";

export const autonomyOptions: Array<{
  value: AutonomyMode;
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    value: "approve",
    label: "Approval",
    description:
      "Alyph drafts actions and waits for your approval before publishing or sending.",
    icon: CheckCheck,
  },
  {
    value: "autopilot",
    label: "Autopilot",
    description:
      "Alyph publishes posts and handles supported comments and replies automatically, with sensitive cases sent to you for review.",
    icon: Rocket,
  },
];

export const autonomyLabels: Record<AutonomyMode, string> = {
  approve: "Approval",
  autopilot: "Autopilot",
};

export const autonomyTones: Record<AutonomyMode, string> = {
  approve: "bg-sky text-brand-800",
  autopilot: "bg-mint text-emerald-800",
};
