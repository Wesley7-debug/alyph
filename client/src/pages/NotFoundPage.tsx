import { Link } from "react-router-dom";
import { Logo } from "../components/Logo";

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream-100 px-6 text-center">
      <Logo />
      <p className="mt-10 font-display text-7xl font-extrabold tracking-[-0.07em] text-brand-600">
        404
      </p>
      <h1 className="mt-2 text-lg font-semibold text-ink-950">
        This page is off the grid
      </h1>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-950/45">
        The page you are looking for does not exist or has moved. Let us get
        you back to something useful.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link
          to="/"
          className="inline-flex h-10 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white transition hover:bg-brand-700"
        >
          Back home
        </Link>
        <Link
          to="/login"
          className="inline-flex h-10 items-center justify-center rounded-xl border border-ink-950/10 bg-white px-4 text-sm font-medium text-ink-950/65 shadow-sm transition hover:bg-cream-50"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
