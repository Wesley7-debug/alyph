import type { ComponentType } from "react";
import {
  ArrowUpRight,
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
    tone: "bg-slate-50 text-slate-700",
  },
  {
    icon: Images,
    title: "Content library",
    description: "Store, tag and reuse images and videos across campaigns.",
    tone: "bg-gold-50 text-gold-700",
  },
  {
    icon: CalendarClock,
    title: "Manual posts",
    description: "Write and schedule by hand whenever you want the final word.",
    tone: "bg-sage-50 text-sage-700",
  },
  {
    icon: Rocket,
    title: "Automated publishing",
    description: "Due posts leave on time through a single publishing queue.",
    tone: "bg-brand-600 text-white",
  },
  {
    icon: Radio,
    title: "Social listening",
    description: "Track mentions, keywords and sentiment for every brand.",
    tone: "bg-gold-50 text-gold-700",
  },
  {
    icon: MessagesSquare,
    title: "Engagement approvals",
    description: "AI reply drafts with clear approve, edit and send steps.",
    tone: "bg-cream-200 text-ink-950/60",
  },
  {
    icon: BarChart3,
    title: "Performance analytics",
    description: "Cross-platform metrics that feed back into next week's plan.",
    tone: "bg-slate-50 text-slate-700",
  },
  {
    icon: Wand2,
    title: "AI brand memory",
    description: "One durable source of voice, audience and non-negotiables.",
    tone: "bg-brand-50 text-brand-700",
  },
];

export function LandingFeatureGrid() {
  return (
    <section id="capabilities" className="px-5 py-20 sm:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-brand-600">
              The full loop
            </p>
            <h2 className="mt-4 text-balance font-serif text-5xl leading-[0.95] tracking-[-0.03em] sm:text-6xl">
              Everything the work needs.
            </h2>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-ink-950/10 bg-white px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/45">
            <span className="h-1.5 w-1.5 rounded-full bg-accent ring-2 ring-accent/30" />
            08 modules
          </span>
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {featureItems.map(({ icon: Icon, title, description, tone }, index) => (
            <div
              key={title}
              className="group relative overflow-hidden rounded-[1.5rem] border border-ink-950/10 bg-white p-5 transition duration-300 hover:-translate-y-1 hover:border-ink-950/20 hover:shadow-sm"
            >
              <span className="absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 bg-brand-500 transition duration-300 group-hover:scale-x-100" />
              <div className="flex items-start justify-between">
                <span
                  className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-950/20">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <h3 className="mt-5 text-sm font-semibold">{title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-950/45">
                {description}
              </p>
              <ArrowUpRight className="absolute bottom-4 right-4 h-4 w-4 text-ink-950/15 transition group-hover:text-brand-600" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
