import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "../../components/Logo";
import { useAuthStore } from "../../store/authStore";

export function LandingHeader({ signedIn }: { signedIn: boolean }) {
  const logout = useAuthStore((state) => state.logout);

  return (
    <header className="sticky top-0 z-50 border-b border-cream-300 bg-cream-100">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link to="/" aria-label="Alyph home" className="shrink-0">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-8 text-sm font-medium text-ink-950/55 md:flex">
          <a href="#features" className="transition hover:text-ink-950">
            Features
          </a>
          <a href="#autonomy" className="transition hover:text-ink-950">
            Autonomy
          </a>
        </nav>

        <div className="flex items-center gap-2">
          {signedIn ? (
            <>
              <Link
                to="/dashboard"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-cream-300 bg-white px-5 text-sm font-semibold text-ink-950/70 transition hover:border-cream-400 hover:text-ink-950"
              >
                Open dashboard
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  void logout();
                }}
                className="hidden h-11 items-center rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition hover:bg-brand-700 sm:inline-flex"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white shadow-[0_3px_0_#992f1a] transition hover:-translate-y-0.5 hover:bg-brand-700"
            >
              Get started
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
