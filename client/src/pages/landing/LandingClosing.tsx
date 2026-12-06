import { ArrowRight, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "../../components/Logo";

export function LandingCallToAction() {
  return (
    <section className="px-5 pb-20 sm:px-8 lg:pb-24">
      <div className="mx-auto max-w-7xl rounded-[32px] border border-brand-700 bg-brand-600 px-6 py-16 text-center sm:px-12 lg:py-20">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white">
          <Sparkles className="h-3.5 w-3.5" />
          Ready when you are
        </span>

        <h2 className="mx-auto mt-6 max-w-3xl text-balance font-display text-4xl font-extrabold leading-[1.02] tracking-[-0.06em] text-white sm:text-5xl">
          Give your social media a brain.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
          Create your account, add a brand and connect your first channel. Alyph
          takes it from there, with you in control.
        </p>

        <Link
          to="/login"
          className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-brand-700 transition hover:-translate-y-0.5 hover:bg-cream-50"
        >
          Get started on Alyph
          <ArrowRight className="h-4 w-4" />
        </Link>

        <p className="mt-4 text-xs text-white/60">
          Magic link or Google. One account. No credit card.
        </p>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-t border-cream-300 px-5 py-10 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-950/45">
              Social media management for businesses, creators and agencies.
            </p>
          </div>

          <nav className="flex flex-wrap gap-x-7 gap-y-3 text-sm text-ink-950/50">
            <a href="#features" className="transition hover:text-ink-950">
              Features
            </a>
            <a href="#autonomy" className="transition hover:text-ink-950">
              Autonomy
            </a>
            <Link to="/login" className="transition hover:text-ink-950">
              Sign in
            </Link>
          </nav>
        </div>

        <div className="mt-8 border-t border-cream-300 pt-6 text-xs text-ink-950/35">
          © {new Date().getFullYear()} Alyph. Built for the social team of one.
        </div>
      </div>
    </footer>
  );
}
