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
        "fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col border-r border-cream-300 bg-cream-50/95 px-4 py-5 backdrop-blur-xl transition-transform duration-300 lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full",
      )}
      aria-label="Dashboard sidebar"
    >
      <div className="flex items-center justify-between px-1">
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
          className="grid h-9 w-9 place-items-center rounded-xl text-ink-950/40 transition hover:bg-cream-100 hover:text-ink-950 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-8 flex-1 overflow-y-auto pb-5 scrollbar-thin">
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
