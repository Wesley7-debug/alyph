import { Bell, ChevronRight, Menu } from "lucide-react";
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
  return (
    <header className="sticky top-0 z-30 border-b border-cream-300 bg-cream-50">
      <div className="flex h-[72px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenuOpen}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-cream-300 bg-white text-ink-950/55 transition hover:bg-cream-100 hover:text-ink-950 lg:hidden"
          aria-label="Open sidebar"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-ink-950/35">
            <span>Alyph account</span>
            <ChevronRight className="h-3 w-3" />
            <span>{pageTitle}</span>
          </div>
          <p className="truncate font-display text-lg font-bold tracking-[-0.03em] sm:text-xl">
            {pageTitle}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            className="relative grid h-9 w-9 place-items-center rounded-xl text-ink-950/45 transition hover:bg-cream-100 hover:text-ink-950"
            aria-label="Notifications"
            title="Notifications are not available yet"
          >
            <Bell className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2 border-l border-cream-300 pl-2 sm:pl-3">
            <UserAvatar
              name={userName}
              avatarUrl={userAvatarUrl}
              className="h-9 w-9 rounded-xl bg-brand-100 text-[11px] text-brand-700"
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
