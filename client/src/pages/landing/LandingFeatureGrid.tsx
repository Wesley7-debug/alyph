import type { ComponentType } from "react";
import {
  BarChart3,
  CalendarClock,
  Images,
  Link2,
  MessagesSquare,
  Radio,
  Rocket,
  Wand2,
} from "lucide-react";

interface FeatureItem {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  tone: string;
}

const featureItems: FeatureItem[] = [
  {
    icon: Link2,
    title: "Social account connections",
    description:
      "Connect X, Bluesky and LinkedIn with health checks and refresh.",
    tone: "bg-sky text-brand-800",
  },
  {
    icon: Images,
    title: "Content library",
    description: "Store, tag and reuse images and videos across campaigns.",
    tone: "bg-peach text-amber-900",
  },
  {
    icon: CalendarClock,
    title: "Manual posts",
    description: "Write and schedule by hand whenever you want the final word.",
    tone: "bg-mint text-emerald-800",
  },
  {
    icon: Rocket,
    title: "Automated publishing",
    description: "Due posts leave on time through a single publishing queue.",
    tone: "bg-sky text-brand-800",
  },
  {
    icon: Radio,
    title: "Social listening",
    description: "Track mentions, keywords and sentiment for every brand.",
    tone: "bg-peach text-amber-900",
  },
  {
    icon: MessagesSquare,
    title: "Engagement approvals",
    description: "AI reply drafts with clear approve, edit and send steps.",
    tone: "bg-mint text-emerald-800",
  },
  {
    icon: BarChart3,
    title: "Performance analytics",
    description: "Cross-platform metrics that feed back into next week's plan.",
    tone: "bg-sky text-brand-800",
  },
  {
    icon: Wand2,
    title: "AI brand memory",
    description: "One durable source of voice, audience and non-negotiables.",
    tone: "bg-peach text-amber-900",
  },
];

export function LandingFeatureGrid() {
  return (
    <section className="px-5 py-20 sm:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
            The full loop
          </p>
          <h2 className="mt-4 text-balance font-display text-4xl font-bold leading-[1.02] tracking-[-0.055em] sm:text-5xl">
            Everything the work needs.
          </h2>
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {featureItems.map(({ icon: Icon, title, description, tone }) => (
            <div
              key={title}
              className="rounded-2xl border border-cream-300 bg-white p-5"
            >
              <span
                className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <h3 className="mt-4 text-sm font-semibold">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-950/45">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
