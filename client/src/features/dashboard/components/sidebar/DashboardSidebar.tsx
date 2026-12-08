import { X } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "../../../../components/Logo";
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
        "fixed inset-y-0 left-0 z-50 flex w-[min(88vw,336px)] flex-col rounded-r-[1.6rem] border-r border-cream-300 bg-cream-50/95 px-4 py-4 shadow-2xl shadow-ink-950/10 backdrop-blur-xl transition-transform duration-300 lg:w-[272px] lg:translate-x-0 lg:rounded-none lg:py-5 lg:shadow-none",
        open ? "translate-x-0" : "-translate-x-full",
      )}
      aria-label="Dashboard sidebar"
    >
      <div className="flex items-center justify-between border-b border-cream-300 px-1 pb-4">
        <Link
          to="/dashboard"
          onClick={onClose}
          aria-label="Alyph dashboard"
          className="rounded-full transition hover:opacity-80"
        >
          <Logo />
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="grid h-10 w-10 place-items-center rounded-full bg-cream-100 text-ink-950/45 transition hover:bg-cream-200 hover:text-ink-950 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-5 flex-1 overflow-y-auto pb-4 scrollbar-thin">
        <SidebarNav isAdmin={isAdmin} onNavigate={onClose} />
      </div>

      <div className="border-t border-cream-300 pt-3">
        <SidebarUser
          name={userName}
          email={userEmail}
          avatarUrl={userAvatarUrl}
          isAdmin={isAdmin}
          onSignOut={onSignOut}
        />
      </div>
    </aside>
  );
}
