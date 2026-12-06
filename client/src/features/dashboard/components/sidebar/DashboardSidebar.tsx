import { X } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "../../../../components/Logo";
import { UserAvatar } from "../../../../components/UserAvatar";
import { cn } from "../../../../lib/utils";
import { SidebarNav } from "./SidebarNav";
import { SidebarUser } from "./SidebarUser";

export function DashboardSidebar({
  open,
  userName,
  userEmail,
  userAvatarUrl,
  isAdmin,
  onClose,
  onSignOut,
}: {
  open: boolean;
  userName: string;
  userEmail: string;
  userAvatarUrl: string | null;
  isAdmin: boolean;
  onClose: () => void;
  onSignOut: () => void;
}) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-cream-300 bg-cream-50 px-4 py-5 transition-transform duration-300 lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full",
      )}
      aria-label="Dashboard sidebar"
    >
      <div className="flex items-center justify-between px-1">
        <Link to="/dashboard" onClick={onClose} aria-label="Alyph dashboard">
          <Logo />
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-xl text-ink-950/40 transition hover:bg-cream-100 hover:text-ink-950 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-5 rounded-2xl border border-cream-300 bg-white p-3">
        <div className="flex items-center gap-2.5">
          <UserAvatar
            name={userName}
            avatarUrl={userAvatarUrl}
            className="h-9 w-9 rounded-xl bg-brand-100 text-[11px] text-brand-700"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink-950">
              {userName}
            </p>
            <p className="text-[10px] text-ink-950/40">Alyph account</p>
          </div>
        </div>
      </div>

      <div className="mt-5 flex-1 overflow-y-auto pb-5">
        <SidebarNav isAdmin={isAdmin} onNavigate={onClose} />
      </div>

      <SidebarUser
        name={userName}
        email={userEmail}
        avatarUrl={userAvatarUrl}
        isAdmin={isAdmin}
        onSignOut={onSignOut}
      />
    </aside>
  );
}
