import { ArrowRight, ArrowUpRight, CheckCheck, Rocket } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { firstName } from "../../lib/utils";
import { overviewModules } from "../dashboard/dashboard.navigation";

const autonomyModes = [
  {
    title: "Approval",
    icon: CheckCheck,
    description:
      "Alyph prepares posts, comments and replies for your approval.",
    tone: "text-ink-950/65",
  },
  {
    title: "Autopilot",
    icon: Rocket,
    description:
      "Alyph publishes posts and handles supported comments and replies automatically, with sensitive cases sent to you.",
    tone: "text-ink-950/65",
  },
];

export function OverviewPage() {
  const user = useAuthStore((state) => state.user);
  const name = firstName(user?.name ?? "there");

  return (
    <div className="animate-fade-up space-y-6">
      <section className="grid gap-8 rounded-2xl border border-cream-300 bg-white p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-ink-950/45">
            Workspace overview
          </p>
          <h1 className="mt-3 text-balance font-display text-3xl font-bold leading-tight tracking-[-0.045em] sm:text-4xl">
            Good to see you, {name}.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-950/55">
            Your social workspace starts with a brand and its connected
            accounts. Set those up to plan and publish from one place.
          </p>
        </div>

        <div className="rounded-xl border border-cream-300 bg-cream-50 p-4">
          <p className="text-xs font-semibold text-ink-950/70">Get started</p>
          <div className="mt-3 grid gap-2">
            <Link
              to="/dashboard/settings?section=brands"
              className="inline-flex h-10 items-center justify-between gap-2 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white transition hover:bg-brand-700"
            >
              Create a brand
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/dashboard/accounts"
              className="inline-flex h-10 items-center justify-between gap-2 rounded-lg border border-cream-300 bg-white px-3 text-sm font-medium text-ink-950/70 transition hover:bg-cream-100 hover:text-ink-950"
            >
              Connect an account
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-ink-950/45">Workspace</p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-[-0.03em]">
              Your tools
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-ink-950/45">
            Manage your brands, content, publishing and performance.
          </p>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {overviewModules.map(({ label, description, icon: Icon, to }) => (
            <Link
              key={to}
              to={to}
              className="group rounded-xl border border-cream-300 bg-white p-4 transition hover:border-cream-400 hover:shadow-sm"
            >
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-cream-100 text-ink-950/65">
                <Icon className="h-4 w-4" strokeWidth={1.8} />
              </span>
              <div className="mt-4 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink-950">
                    {label}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-950/50">
                    {description}
                  </p>
                </div>
                <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-ink-950/25 transition group-hover:text-brand-600" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-cream-300 bg-white p-6 sm:p-7">
        <div className="max-w-xl">
          <p className="text-xs font-medium text-ink-950/45">
            Publishing controls
          </p>
          <h2 className="mt-1 font-display text-xl font-bold tracking-[-0.03em]">
            Choose how hands-on to be
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-950/50">
            One setting controls whether Alyph waits for approval or acts on
            supported social actions automatically.
          </p>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {autonomyModes.map(({ title, icon: Icon, description, tone }) => (
            <div
              key={title}
              className="rounded-xl border border-cream-300 bg-cream-50 p-4"
            >
              <span
                className={`grid h-9 w-9 place-items-center rounded-lg bg-white ${tone}`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.8} />
              </span>
              <h3 className="mt-3 text-sm font-semibold">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-950/50">
                {description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
