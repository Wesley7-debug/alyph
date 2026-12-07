import {
  Bot,
  Palette,
  SlidersHorizontal,
  UserRound,
  CreditCard,
} from "lucide-react";
import { cn } from "../../../lib/utils";

export type SettingsSection = "preferences" | "profile" | "brands" | "agent" | "billing";

export const SETTINGS_SECTIONS: Array<{
  id: SettingsSection;
  title: string;
  description: string;
  icon: typeof SlidersHorizontal;
}> = [
  {
    id: "preferences",
    title: "Preferences",
    description: "Scheduling and notifications",
    icon: SlidersHorizontal,
  },
  {
    id: "profile",
    title: "Profile",
    description: "Name and profile image",
    icon: UserRound,
  },
  {
    id: "brands",
    title: "Brands",
    description: "Profiles, voice and AI memory",
    icon: Palette,
  },
  {
    id: "agent",
    title: "AI operator",
    description: "Continuous research and autonomy",
    icon: Bot,
  },
  {
    id: "billing",
    title: "Plan & billing",
    description: "Plan, usage and payments",
    icon: CreditCard,
  },
];

export function isSettingsSection(
  value: string | null,
): value is SettingsSection {
  return SETTINGS_SECTIONS.some((section) => section.id === value);
}

interface SettingsNavProps {
  activeSection: SettingsSection;
  onSelect: (section: SettingsSection) => void;
}

export function SettingsNav({ activeSection, onSelect }: SettingsNavProps) {
  return (
    <nav
      aria-label="Settings sections"
      className="rounded-2xl border border-cream-300 bg-white p-2 lg:sticky lg:top-24"
    >
      {SETTINGS_SECTIONS.map(({ id, title, description, icon: Icon }) => {
        const selected = id === activeSection;

        return (
          <button
            key={id}
            type="button"
            aria-current={selected ? "page" : undefined}
            onClick={() => onSelect(id)}
            className={cn(
              "flex w-full items-start gap-3 rounded-xl border border-transparent px-3 py-3 text-left transition",
              selected
                ? "border-cream-200 bg-cream-100 text-ink-950"
                : "text-ink-950/55 hover:bg-cream-50 hover:text-ink-950",
            )}
          >
            <Icon
              className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                selected ? "text-brand-700" : "text-ink-950/40",
              )}
            />
            <span>
              <span className="block text-sm font-semibold">{title}</span>
              <span className="mt-0.5 block text-xs text-ink-950/45">
                {description}
              </span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
