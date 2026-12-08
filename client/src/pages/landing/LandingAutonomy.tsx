import { Check, CheckCheck, Rocket, ShieldCheck, Wand2 } from "lucide-react";

const autonomyModes = [
  {
    title: "Approval",
    icon: CheckCheck,
    description:
      "Alyph drafts posts, comments and replies. Nothing publishes or sends until you approve it.",
    features: ["AI drafts", "Approval queue", "One-tap review"],
    active: true,
  },
  {
    title: "Autopilot",
    icon: Rocket,
    description:
      "Alyph publishes posts and handles supported comments and replies automatically, with sensitive cases sent to you.",
    features: ["Auto-publishing", "Guardrails", "Audit trail"],
    active: false,
  },
];

export function LandingAutonomy() {
  return (
    <section
      id="autonomy"
      className="relative overflow-hidden border-y border-brand-200 bg-cream-100 px-5 py-20 text-ink-950 sm:px-8 lg:py-28"
    >
      <div
        className="pointer-events-none absolute -left-40 top-1/4 h-[420px] w-[420px] rounded-full bg-sage-200/50 blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-32 bottom-0 h-[360px] w-[360px] rounded-full bg-gold-200/40 blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 grid-paper opacity-20"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-brand-700">
              Business autonomy
            </p>
            <h2 className="mt-5 text-balance font-serif text-5xl leading-[0.92] tracking-[-0.03em] sm:text-6xl">
              Automation with a human{" "}
              <span className="italic text-brand-600">off-ramp.</span>
            </h2>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-ink-950/55">
              Choose one mode for your business. Alyph either waits for your
              approval or acts automatically on supported social actions.
            </p>

            <div className="mt-8 space-y-3">
              {autonomyModes.map(
                ({ title, icon: Icon, description, features, active }) => (
                  <div
                    key={title}
                    className={`flex gap-4 rounded-2xl border p-4 transition ${
                      active
                        ? "border-brand-300 bg-white shadow-sm"
                        : "border-ink-950/10 bg-white/60"
                    }`}
                  >
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
                        active
                          ? "bg-brand-600 text-white"
                          : "bg-cream-100 text-ink-950/55"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold">{title}</h3>
                        {active && (
                          <span className="rounded-full bg-brand-600 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-white">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink-950/55">
                        {description}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {features.map((feature) => (
                          <span
                            key={feature}
                            className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-medium text-brand-700"
                          >
                            <Check className="h-3 w-3 text-brand-600" />
                            {feature}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ),
              )}
            </div>

            <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand-200 bg-white/70 p-4">
              <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <p className="text-xs leading-relaxed text-ink-950/55">
                <span className="font-semibold text-ink-950">
                  Built for businesses, creators and agencies.
                </span>{" "}
                One account owns its brands, accounts, content and analytics. No
                workspace switchers or member permissions to configure.
              </p>
            </div>
          </div>

          <div className="relative">
            <div
              className="absolute -inset-6 rounded-[3rem] bg-brand-200/40 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative rounded-[2.2rem] border border-brand-200 bg-white/60 p-2">
              <div className="rounded-[1.7rem] bg-cream-50 p-5 text-ink-950">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/35">
                      Approval queue
                    </p>
                    <p className="mt-1 font-serif text-2xl leading-none">2 waiting</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-50 px-2.5 py-1 text-[10px] font-semibold text-sage-700">
                    <Check className="h-3 w-3" />
                    Guarded
                  </span>
                </div>

                <div className="mt-4 rounded-2xl border border-cream-300 bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
                      A
                    </span>
                    <div>
                      <p className="text-[11px] font-semibold">Alyph Draft</p>
                      <p className="text-[9px] text-ink-950/40">
                        LinkedIn · 2 min ago
                      </p>
                    </div>
                    <span className="ml-auto rounded-full bg-gold-50 px-2 py-0.5 text-[8px] font-semibold text-gold-700">
                      Brand voice ✓
                    </span>
                  </div>
                  <p className="mt-3 text-[12px] leading-relaxed text-ink-950/70">
                    &ldquo;The best launch posts don&apos;t announce a product.
                    They show the problem it quietly deletes.&rdquo;
                  </p>
                  <div className="mt-3 flex gap-2">
                    <span className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-brand-600 text-[10px] font-semibold text-white">
                      Approve &amp; schedule
                    </span>
                    <span className="inline-flex h-8 items-center justify-center rounded-lg border border-cream-300 px-3 text-[10px] font-medium text-ink-950/60">
                      Edit
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-xl bg-brand-700 px-3.5 py-2.5 text-white">
                  <span className="flex items-center gap-1.5 text-[9px]">
                    <ShieldCheck className="h-3.5 w-3.5 text-brand-100" />
                    Guardrails + audit trail
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-brand-100">
                    On
                  </span>
                </div>
              </div>
            </div>

            <div className="absolute -right-2 -top-4 hidden rotate-3 items-center gap-2 rounded-full bg-gold-700 px-3 py-2 text-white shadow-editorial sm:flex">
              <Rocket className="h-3.5 w-3.5" />
              <span className="font-mono text-[8px] uppercase tracking-[0.12em]">
                Autopilot ready
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
