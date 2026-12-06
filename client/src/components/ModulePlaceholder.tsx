import type { LucideIcon } from "lucide-react";
import { ArrowLeft, Check, Wrench } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Shared shell for modules that are scaffolded but not implemented yet.
 * Replacing a placeholder page is the natural first step of building a module.
 */
export function ModulePlaceholder({
  icon: Icon,
  title,
  description,
  planned,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  planned: string[];
}) {
  return (
    <div className="animate-fade-up space-y-6">
      <section className="rounded-[26px] border border-cream-300 bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-700 ring-1 ring-brand-100">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
              Module scaffold
            </span>
            <h1 className="mt-4 text-balance font-display text-3xl font-bold leading-[1.05] tracking-[-0.05em] sm:text-4xl">
              {title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-950/55">
              {description}
            </p>
          </div>

          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-peach text-amber-900">
            <Icon className="h-6 w-6" />
          </span>
        </div>

        <div className="mt-6 flex flex-wrap gap-2 text-[10px] font-semibold uppercase tracking-[0.1em]">
          {["API route reserved", "Dashboard route wired", "No data yet"].map(
            (chip) => (
              <span
                key={chip}
                className="rounded-full border border-cream-300 bg-cream-50 px-2.5 py-1 text-ink-950/45"
              >
                {chip}
              </span>
            ),
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-[24px] border border-cream-300 bg-white p-6 sm:p-7">
          <h2 className="font-display text-lg font-bold tracking-[-0.03em]">
            Planned for this module
          </h2>
          <ul className="mt-5 space-y-3">
            {planned.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                  <Check className="h-3 w-3" />
                </span>
                <span className="leading-relaxed text-ink-950/65">{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-[24px] border border-cream-300 bg-mint p-6 sm:p-7">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-emerald-800">
            <Wrench className="h-5 w-5" />
          </span>
          <h2 className="mt-4 font-display text-lg font-bold tracking-[-0.03em]">
            Ready for you to build
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-950/60">
            The route, navigation entry and shared contract exist. Start with
            the Prisma model and service, then replace the placeholder API
            route with the real handlers.
          </p>
          <Link
            to="/dashboard"
            className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 transition hover:text-emerald-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to overview
          </Link>
        </section>
      </div>
    </div>
  );
}
