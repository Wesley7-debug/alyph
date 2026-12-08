import { Bell, ChevronRight, Menu, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { UserAvatar } from "../../../components/UserAvatar";

export function DashboardNavbar({
  pageTitle,
  userName,
  userAvatarUrl,
  isAdmin,
  onMenuOpen,
}: {
  pageTitle: string;
  userName: string;
  userAvatarUrl: string | null;
  isAdmin: boolean;
  onMenuOpen: () => void;
}) {
  const today = new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <header className="sticky top-0 z-30 border-b border-cream-300 bg-cream-50/90 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-2 px-3 sm:h-[76px] sm:gap-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenuOpen}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-cream-300 bg-white text-ink-950/55 transition hover:border-ink-950/15 hover:bg-cream-100 hover:text-ink-950 lg:hidden"
          aria-label="Open sidebar"
        >
          <Menu className="h-[18px] w-[18px]" />
        </button>

        <div className="min-w-0">
          <div className="hidden items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/30 sm:flex">
            <span>Alyph account</span>
            <ChevronRight className="h-3 w-3" />
            <span>{pageTitle}</span>
          </div>
          <p className="truncate font-serif text-xl leading-tight tracking-[-0.02em] sm:text-2xl">
            {pageTitle}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-ink-950/10 bg-white px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-950/45 md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            {today}
          </span>

          <Link
            to="/dashboard/posts"
            aria-label="New post"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 text-white transition hover:bg-brand-700 sm:h-9 sm:w-auto sm:gap-1.5 sm:px-3.5"
          >
            <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden text-xs font-semibold sm:inline">New post</span>
          </Link>

          <button
            type="button"
            className="relative hidden h-9 w-9 place-items-center rounded-full border border-ink-950/10 bg-white text-ink-950/45 transition hover:border-ink-950/20 hover:text-ink-950 sm:grid"
            aria-label="Notifications"
            title="Notifications are not available yet"
          >
            <Bell className="h-4 w-4" />
          </button>

          <div className="flex items-center border-cream-300 pl-0 sm:border-l sm:pl-3">
            <UserAvatar
              name={userName}
              avatarUrl={userAvatarUrl}
              className="h-10 w-10 rounded-full bg-brand-600 text-[10px] text-white sm:h-9 sm:w-9"
            />
            <div className="ml-2 hidden min-w-0 lg:block">
              <p className="max-w-[130px] truncate text-xs font-semibold text-ink-950">
                {userName}
              </p>
              <p className="text-[10px] text-ink-950/40">
                {isAdmin ? "Alyph admin" : "Account owner"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
