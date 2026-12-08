import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "../../components/Logo";
import { useAuthStore } from "../../store/authStore";

const links = [
  { label: "Product", href: "#features" },
  { label: "Autonomy", href: "#autonomy" },
  { label: "Capabilities", href: "#capabilities" },
];

export function LandingHeader({ signedIn }: { signedIn: boolean }) {
  const logout = useAuthStore((state) => state.logout);

  return (
    <header className="fixed inset-x-0 top-3 z-50 px-3 sm:top-4 sm:px-6">
      <div className="mx-auto flex h-[62px] max-w-7xl items-center justify-between gap-3 rounded-full border border-ink-950/10 bg-cream-50/85 px-3 shadow-[0_18px_50px_-30px_rgba(18,16,24,0.6)] backdrop-blur-xl sm:h-[68px] sm:px-5">
        <Link
          to="/"
          aria-label="Alyph home"
          className="shrink-0 rounded-full px-1 py-1 transition hover:opacity-80"
        >
          <Logo />
        </Link>

        <nav className="hidden items-center gap-1 rounded-full border border-ink-950/5 bg-white/60 p-1 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-4 py-2 text-[13px] font-medium text-ink-950/55 transition hover:bg-brand-600 hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {signedIn ? (
            <>
              <Link
                to="/dashboard"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-600 px-4 text-[13px] font-semibold text-white transition hover:bg-brand-700"
              >
                Open dashboard
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  void logout();
                }}
                className="hidden h-10 items-center rounded-full border border-ink-950/10 bg-white/60 px-4 text-[13px] font-semibold text-ink-950/55 transition hover:border-ink-950/20 hover:text-ink-950 sm:inline-flex"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="hidden h-10 items-center rounded-full px-4 text-[13px] font-semibold text-ink-950/55 transition hover:text-ink-950 sm:inline-flex"
              >
                Sign in
              </Link>
              <Link
                to="/login"
                className="group inline-flex h-10 items-center gap-2 rounded-full bg-brand-600 pl-4 pr-1.5 text-[13px] font-semibold text-white transition hover:bg-brand-700"
              >
                Get started
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-brand-700 transition group-hover:rotate-45">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
