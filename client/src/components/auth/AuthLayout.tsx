import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../Logo";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-cream-100">
      <header className="border-b border-cream-300">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-6 sm:px-8">
          <Link to="/" aria-label="Alyph home">
            <Logo />
          </Link>
          <Link
            to="/"
            className="text-sm font-medium text-ink-950/45 transition hover:text-ink-950"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-14 pt-10">
        <div className="w-full max-w-[460px]">
          <div className="rounded-[28px] border border-cream-300 bg-white p-6 shadow-sm sm:p-9">
            <div className="mb-8">
              <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-700">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                Passwordless
              </span>
              <h1 className="mt-5 font-display text-[2rem] font-bold leading-[1.05] tracking-[-0.055em] text-ink-950 sm:text-[2.35rem]">
                {title}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-ink-950/55">
                {subtitle}
              </p>
            </div>

            {children}
          </div>

          {footer && (
            <div className="mt-6 text-center text-sm text-ink-950/50">
              {footer}
            </div>
          )}
        </div>
      </main>

      <footer className="px-5 pb-6 text-center text-xs text-ink-950/35">
        Magic link or Google. That&apos;s it.
      </footer>
    </div>
  );
}
