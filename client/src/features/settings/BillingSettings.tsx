import { Check, Clock, CreditCard, Lock } from "lucide-react";

/**
 * Billing is deliberately paused: payments are not part of the current test
 * phase, so this section only says so. It makes no API calls, so it stays
 * useful even before the server-side billing module exists.
 */

const COMING_SOON = [
  {
    icon: CreditCard,
    title: "Plans and payments",
    body: "Monthly and yearly plans with checkout handled by a payment provider.",
  },
  {
    icon: Clock,
    title: "Usage limits",
    body: "Per-plan caps for posts, listening keywords and connected accounts.",
  },
  {
    icon: Lock,
    title: "Self-serve upgrades",
    body: "Change or cancel a plan from inside Alyph, without emailing anyone.",
  },
];

export function BillingSettings() {
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-cream-300 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-ink-950/40">
              Current plan
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight">
              Free preview
            </h2>
            <p className="mt-1 max-w-xl text-sm text-ink-950/55">
              Alyph is free while it is being tested. There is no card on file
              and nothing to cancel — every feature below is switched off until
              billing launches, not limited behind it.
            </p>
          </div>
          <span className="rounded-full bg-cream-100 px-3 py-1 text-xs font-semibold text-brand-700">
            Coming soon
          </span>
        </div>

        <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-ink-950/65">
          {[
            "No credit card required",
            "No plan limits during the preview",
            "Unlimited social accounts while testing",
          ].map((item) => (
            <li key={item} className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-brand-600" />
              {item}
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        {COMING_SOON.map((item) => (
          <section
            key={item.title}
            className="flex flex-col rounded-2xl border border-cream-300 bg-white p-6"
          >
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-cream-100 p-3 text-brand-700">
                <item.icon className="h-5 w-5" />
              </span>
              <span className="rounded-full border border-cream-300 px-2.5 py-1 text-xs font-semibold text-ink-950/45">
                Coming soon
              </span>
            </div>
            <h3 className="mt-4 font-display text-xl font-bold">{item.title}</h3>
            <p className="mt-2 text-sm text-ink-950/55">{item.body}</p>
          </section>
        ))}
      </div>

      <p className="text-xs text-ink-950/45">
        Payments will launch later. Until then this page does nothing — there is
        nothing to buy and nothing to manage.
      </p>
    </div>
  );
}
