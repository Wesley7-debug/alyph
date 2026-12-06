import { ArrowRight, Link2 } from "lucide-react";
import { Link } from "react-router-dom";

export function AnalyticsSetup() {
  return (
    <section className="rounded-2xl border border-cream-300 bg-white p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cream-100 text-ink-950/60">
          <Link2 className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-display text-xl font-bold tracking-[-0.03em]">
            Connect an account to start measuring
          </h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-950/55">
            Analytics reads published post metrics and follower counts from your
            connected X and Bluesky accounts. Turn on the Analytics permission
            for each account after connecting it.
          </p>
          <Link
            to="/dashboard/accounts"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            Connect an account
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
