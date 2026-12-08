import { ArrowRight, ArrowUpRight, Check, CheckCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

const weekPlan = [
  {
    day: "Mon",
    platform: "X",
    title: "A thread on the one mistake every founder makes",
    tone: "bg-slate-50 text-slate-700",
  },
  {
    day: "Wed",
    platform: "LinkedIn",
    title: "Behind the scenes: how the team ships weekly",
    tone: "bg-sage-50 text-sage-700",
  },
  {
    day: "Fri",
    platform: "Bluesky",
    title: "Recycling: the launch photo that still performs",
    tone: "bg-gold-50 text-gold-700",
  },
];

const heroStats = [
  { value: "12", label: "Posts" },
  { value: "3", label: "Channels" },
  { value: "9.5", label: "Hours saved" },
];

export function LandingHero() {
  return (
    <section className="relative overflow-hidden px-5 pb-16 pt-32 sm:px-8 lg:pb-24 lg:pt-40">
      <div
        className="pointer-events-none absolute inset-0 grid-paper opacity-70"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-32 -top-24 h-[520px] w-[520px] rounded-full bg-accent/10 blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-24 top-1/3 h-[320px] w-[320px] rounded-full bg-brand-200/30 blur-[100px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl">
        <div className="grid items-center gap-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-ink-950/10 bg-white/70 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-950/60 backdrop-blur">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-600" />
              </span>
              AI social media, handled
            </span>

            <h1 className="mt-6 text-balance font-serif text-[clamp(3.3rem,7vw,6.7rem)] leading-[0.88] tracking-[-0.035em]">
              Your social media,
              <span className="relative mt-1 block w-fit">
                <span className="relative z-10 italic">run by AI.</span>
                <svg
                  className="absolute -bottom-2 left-0 -z-0 h-4 w-full text-accent"
                  viewBox="0 0 400 20"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 14C90 4 250 2 398 10"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </span>
              <span className="mt-2 block text-ink-950/30">Reviewed by you.</span>
            </h1>

            <p className="mt-7 max-w-xl text-base leading-relaxed text-ink-950/55 sm:text-lg">
              Alyph plans the week, writes on-brand posts, recycles your best
              content and publishes to X, Bluesky and LinkedIn. You decide how
              much it handles.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/login"
                className="group inline-flex h-[56px] items-center justify-center gap-2 rounded-full bg-brand-600 pl-6 pr-2 text-[15px] font-semibold text-white transition hover:bg-brand-700"
              >
                Start free
                <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-brand-700 transition group-hover:rotate-45">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </Link>
              <a
                href="#features"
                className="inline-flex h-[56px] items-center justify-center gap-2 rounded-full border border-ink-950/15 bg-white/60 px-6 text-[15px] font-semibold text-ink-950/70 transition hover:border-ink-950/30 hover:text-ink-950"
              >
                See the loop
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-950/45">
              <span className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-brand-600" />
                Free to start
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-brand-600" />
                No credit card
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-brand-600" />
                One account, no workspaces
              </span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[560px] lg:max-w-none">
            <div className="absolute -top-12 left-6 z-20 hidden -rotate-6 rounded-2xl border border-ink-950/10 bg-accent px-4 py-3 text-white shadow-editorial sm:block">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/60">
                Next post
              </p>
              <p className="mt-0.5 font-display text-sm font-bold">Today · 09:30</p>
            </div>

            <div className="absolute -right-3 -top-5 z-20 hidden rotate-3 items-center gap-2 rounded-full border border-ink-950/10 bg-white px-3.5 py-2 shadow-editorial sm:flex">
              <span className="h-2 w-2 rounded-full bg-accent" />
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/55">
                Autopilot on
              </span>
            </div>

            <div className="relative overflow-hidden rounded-[2.2rem] border border-ink-950/10 bg-white p-2 shadow-[0_50px_100px_-50px_rgba(18,16,24,0.55)]">
              <div className="overflow-hidden rounded-[1.7rem] bg-cream-50">
                <div className="flex items-center gap-2 border-b border-cream-300 px-4 py-3">
                  <span className="h-2 w-2 rounded-full bg-brand-500" />
                  <span className="h-2 w-2 rounded-full bg-gold-500" />
                  <span className="h-2 w-2 rounded-full bg-sage-500" />
                  <span className="ml-2 flex-1 truncate rounded-full bg-white px-3 py-1 font-mono text-[9px] text-ink-950/35">
                    alyph.app / today
                  </span>
                  <span className="rounded-full bg-brand-600 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.14em] text-white">
                    Live
                  </span>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/35">
                        This week
                      </p>
                      <p className="mt-1 font-serif text-[1.7rem] leading-none tracking-[-0.02em]">
                        Momentum, planned.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-700 px-2.5 py-1 text-[10px] font-bold text-white">
                      <Sparkles className="h-3 w-3" />
                      AI
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {heroStats.map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-2xl border border-cream-300 bg-white px-3 py-2.5"
                      >
                        <p className="font-serif text-xl leading-none">
                          {stat.value}
                        </p>
                        <p className="mt-1 text-[9px] uppercase tracking-[0.1em] text-ink-950/35">
                          {stat.label}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 space-y-2">
                    {weekPlan.map((item) => (
                      <div
                        key={item.title}
                        className="flex items-start gap-3 rounded-2xl border border-cream-300 bg-white p-3"
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[10px] font-bold ${item.tone}`}
                        >
                          {item.day}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold leading-relaxed">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[9px] text-ink-950/40">
                            {item.platform} · brand voice checked
                          </p>
                        </div>
                        <CheckCheck className="mt-1 h-4 w-4 shrink-0 text-accent" />
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-between rounded-2xl bg-brand-700 px-4 py-3 text-white">
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      <p className="text-[10px] font-medium">Brand voice locked</p>
                    </div>
                    <span className="font-serif text-lg leading-none text-brand-100">
                      98%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="absolute -bottom-5 left-6 z-20 hidden items-center gap-2.5 rounded-2xl border border-ink-950/10 bg-white px-3.5 py-2.5 shadow-editorial sm:flex">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-accent/10 text-accent">
                <Check className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-semibold">Approval queue</p>
                <p className="text-[9px] text-ink-950/40">1 ready to review</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
