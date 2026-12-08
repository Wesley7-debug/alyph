import { ArrowUpRight, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "../../components/Logo";

export function LandingCallToAction() {
  return (
    <section className="px-5 pb-6 pt-10 sm:px-8">
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2.5rem] border border-brand-200 bg-cream-100 px-6 py-16 text-ink-950 sm:px-12 lg:py-24">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-[380px] w-[380px] rounded-full bg-sage-200/50 blur-[100px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-[320px] w-[320px] rounded-full bg-gold-200/40 blur-[100px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 grid-paper opacity-50"
          aria-hidden="true"
        />

        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-brand-700">
            <Sparkles className="h-3 w-3" />
            Ready when you are
          </span>

          <h2 className="mt-6 max-w-3xl text-balance font-serif text-5xl leading-[0.9] tracking-[-0.03em] sm:text-6xl lg:text-7xl">
            Give your social media{" "}
            <span className="italic text-brand-600">a brain.</span>
          </h2>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink-950/55 sm:text-base">
            Create your account, add a brand and connect your first channel.
            Alyph takes it from there, with you in control.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              to="/login"
              className="group inline-flex h-[56px] items-center justify-center gap-2 rounded-full bg-brand-600 pl-6 pr-2 text-[15px] font-semibold text-white transition hover:bg-brand-700"
            >
              Get started on Alyph
              <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-brand-700 transition group-hover:rotate-45">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
            <p className="text-xs text-ink-950/45">
              Magic link or Google. One account. No credit card.
            </p>
          </div>
        </div>

        <span
          className="pointer-events-none absolute -bottom-16 right-0 font-serif text-[18vw] leading-none tracking-[-0.06em] text-brand-700/[0.05] sm:-bottom-24"
          aria-hidden="true"
        >
          ALYPH
        </span>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="px-5 py-12 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-10 lg:flex-row lg:justify-between">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-950/45">
              Social media management for businesses, creators and agencies.
              One account, one brand, one calm place to publish.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["X", "Bluesky", "LinkedIn"].map((platform) => (
                <span
                  key={platform}
                  className="rounded-full border border-ink-950/10 bg-white px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-950/45"
                >
                  {platform}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/30">
                Product
              </p>
              <nav className="mt-4 flex flex-col gap-2 text-sm text-ink-950/55">
                <a href="#features" className="transition hover:text-ink-950">
                  Features
                </a>
                <a href="#autonomy" className="transition hover:text-ink-950">
                  Autonomy
                </a>
                <a href="#capabilities" className="transition hover:text-ink-950">
                  Capabilities
                </a>
              </nav>
            </div>

            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/30">
                Account
              </p>
              <nav className="mt-4 flex flex-col gap-2 text-sm text-ink-950/55">
                <Link to="/login" className="transition hover:text-ink-950">
                  Sign in
                </Link>
                <Link to="/dashboard" className="transition hover:text-ink-950">
                  Dashboard
                </Link>
                <Link to="/login" className="transition hover:text-ink-950">
                  Get started
                </Link>
              </nav>
            </div>

            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/30">
                Status
              </p>
              <div className="mt-4 flex items-center gap-2 text-sm text-ink-950/55">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                All systems operational
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-ink-950/10 pt-6 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/35 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Alyph</p>
          <p>Built for the social team of one.</p>
          <a href="#top" className="transition hover:text-ink-950">
            Back to top ↑
          </a>
        </div>
      </div>
    </footer>
  );
}
