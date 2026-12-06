import { Check, CheckCheck, Rocket, Wand2 } from "lucide-react";

const autonomyModes = [
  {
    title: "Approval",
    icon: CheckCheck,
    description:
      "Alyph drafts posts, comments and replies. Nothing publishes or sends until you approve it.",
    features: ["AI drafts", "Approval queue", "One-tap review"],
    tone: "bg-mint text-emerald-800",
  },
  {
    title: "Autopilot",
    icon: Rocket,
    description:
      "Alyph publishes posts and handles supported comments and replies automatically, with sensitive cases sent to you.",
    features: [
      "Everything in Approval",
      "Auto-publishing",
      "Guardrails + audit trail",
    ],
    tone: "bg-peach text-amber-900",
  },
];

export function LandingAutonomy() {
  return (
    <section
      id="autonomy"
      className="border-y border-cream-300 bg-cream-50 px-5 py-20 sm:px-8 lg:py-28"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
              Business autonomy
            </p>
            <h2 className="mt-4 text-balance font-display text-4xl font-bold leading-[1.02] tracking-[-0.055em] sm:text-5xl">
              Automation with a human off-ramp.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink-950/50">
              Choose one mode for your business. Alyph either waits for your
              approval or acts automatically on supported social actions.
            </p>
            <div className="mt-7 rounded-2xl border border-cream-300 bg-white p-4">
              <p className="flex items-center gap-2 text-xs font-semibold">
                <Wand2 className="h-4 w-4 text-brand-600" />
                Built for businesses, creators and agencies
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-950/45">
                One account owns its brands, accounts, content and analytics. No
                workspace switchers, no member permissions to configure.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {autonomyModes.map(
              ({ title, icon: Icon, description, features, tone }) => (
                <div
                  key={title}
                  className="flex gap-4 rounded-[22px] border border-cream-300 bg-white p-5 sm:p-6"
                >
                  <span
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tone}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-lg font-bold tracking-[-0.03em]">
                        {title}
                      </h3>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-950/50">
                      {description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {features.map((feature) => (
                        <span
                          key={feature}
                          className="inline-flex items-center gap-1 rounded-full bg-cream-100 px-2.5 py-1 text-[10px] font-medium text-ink-950/50"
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
        </div>
      </div>
    </section>
  );
}
