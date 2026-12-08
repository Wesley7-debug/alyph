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
    <header className="sticky top-0 z-30 border-b border-cream-300 bg-cream-50/80 backdrop-blur-xl">
      <div className="flex h-[76px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenuOpen}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-cream-300 bg-white text-ink-950/55 transition hover:bg-cream-100 hover:text-ink-950 lg:hidden"
          aria-label="Open sidebar"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/30">
            <span>Alyph account</span>
            <ChevronRight className="h-3 w-3" />
            <span>{pageTitle}</span>
          </div>
          <p className="truncate font-serif text-2xl leading-tight tracking-[-0.02em]">
            {pageTitle}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-ink-950/10 bg-white px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-950/45 md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            {today}
          </span>

          <Link
            to="/dashboard/posts"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-600 px-3.5 text-xs font-semibold text-white transition hover:bg-brand-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New post</span>
          </Link>

          <button
            type="button"
            className="relative grid h-9 w-9 place-items-center rounded-full border border-ink-950/10 bg-white text-ink-950/45 transition hover:border-ink-950/20 hover:text-ink-950"
            aria-label="Notifications"
            title="Notifications are not available yet"
          >
            <Bell className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2 border-l border-cream-300 pl-2 sm:pl-3">
            <UserAvatar
              name={userName}
              avatarUrl={userAvatarUrl}
              className="h-9 w-9 rounded-full bg-brand-600 text-[10px] text-white"
            />
            <div className="hidden min-w-0 lg:block">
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
