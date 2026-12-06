import { ArrowRight, Check, CheckCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

const weekPlan = [
  {
    day: "Mon",
    platform: "X",
    title: "A thread on the one mistake every founder makes",
    tone: "bg-sky text-brand-800",
  },
  {
    day: "Wed",
    platform: "LinkedIn",
    title: "Behind the scenes: how the team ships weekly",
    tone: "bg-mint text-emerald-800",
  },
  {
    day: "Fri",
    platform: "Bluesky",
    title: "Recycling: the launch photo that still performs",
    tone: "bg-peach text-amber-900",
  },
];

export function LandingHero() {
  return (
    <section className="border-b border-cream-300 bg-sky px-5 pb-16 pt-16 sm:px-8 lg:pb-20 lg:pt-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white bg-white px-3.5 py-1.5 text-[11px] font-semibold text-ink-950/60">
            <Sparkles className="h-3.5 w-3.5 text-brand-600" />
            Social media management, handled
          </span>

          <h1 className="mt-7 max-w-2xl text-balance font-display text-[clamp(2.9rem,6vw,5.25rem)] font-extrabold leading-[0.94] tracking-[-0.065em]">
            Your social media, run by AI.{" "}
            <span className="relative z-0 inline-block text-brand-700">
              Reviewed by you.
              <span className="absolute -bottom-1 left-0 -z-10 h-3.5 w-full -rotate-1 rounded-full bg-peach" />
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-ink-950/60 sm:text-lg">
            Alyph plans the week, writes on-brand posts, recycles your best
            content and publishes to X, Bluesky and LinkedIn. You decide how
            much it handles.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/login"
              className="inline-flex h-[54px] items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 text-[15px] font-semibold text-white shadow-[0_3px_0_#992f1a] transition hover:-translate-y-0.5 hover:bg-brand-700"
            >
              Start free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#features"
              className="inline-flex h-[54px] items-center justify-center gap-2 rounded-xl border border-white bg-white px-6 text-[15px] font-semibold text-ink-950/70 transition hover:-translate-y-0.5 hover:text-ink-950"
            >
              See what it does
            </a>
          </div>

          <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-950/50">
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-brand-700" />
              One account, no workspaces
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-brand-700" />
              Free to start
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-brand-700" />
              No credit card
            </span>
          </p>
        </div>

        <div className="overflow-hidden rounded-[26px] border border-white bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-cream-300 bg-cream-50 px-5 py-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-950/35">
                This week
              </p>
              <p className="mt-0.5 font-display text-lg font-bold tracking-[-0.04em]">
                Content strategy
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-2.5 py-1 text-[10px] font-semibold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Autopilot
            </span>
          </div>

          <div className="space-y-3 p-5">
            {weekPlan.map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-2xl border border-cream-300 bg-cream-50 p-3.5"
              >
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[10px] font-bold ${item.tone}`}
                >
                  {item.day}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold leading-relaxed">
                    {item.title}
                  </p>
                  <p className="mt-1 text-[10px] text-ink-950/40">
                    {item.platform} · AI drafted · brand voice checked
                  </p>
                </div>
                <CheckCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-500" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-cream-300 bg-cream-50 p-4">
            {[
              { label: "Posts planned", value: "12" },
              { label: "Assets reused", value: "7" },
              { label: "Hours saved", value: "9.5" },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-center"
              >
                <p className="font-display text-lg font-bold tracking-[-0.04em]">
                  {stat.value}
                </p>
                <p className="text-[9px] uppercase tracking-[0.1em] text-ink-950/35">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
