import { NavLink } from "react-router-dom";
import { cn } from "../../../../lib/utils";
import { dashboardNavigation } from "../../dashboard.navigation";

export function SidebarNav({
  isAdmin,
  onNavigate,
}: {
  isAdmin: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav className="space-y-5" aria-label="Dashboard">
      {dashboardNavigation.map((section) => {
        const items = section.items.filter(
          (item) => !item.adminOnly || isAdmin,
        );

        if (items.length === 0) return null;

        return (
          <div key={section.label}>
            <p className="px-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/30">
              {section.label}
            </p>
            <div className="mt-2 space-y-1">
              {items.map(({ label, icon: Icon, to }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/dashboard"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "group flex h-11 items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-medium transition",
                      isActive
                        ? "bg-brand-600 text-white shadow-[0_10px_24px_-14px_rgba(122,30,51,0.8)]"
                        : "text-ink-950/55 hover:bg-white hover:text-ink-950",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          "grid h-7 w-7 shrink-0 place-items-center rounded-lg transition",
                          isActive
                            ? "bg-white/15 text-white"
                            : "bg-cream-100 text-ink-950/40 group-hover:bg-cream-50 group-hover:text-ink-950/70",
                        )}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.8} />
                      </span>
                      <span className="truncate">{label}</span>
                      <span
                        className={cn(
                          "ml-auto h-1.5 w-1.5 rounded-full transition",
                          isActive
                            ? "bg-white"
                            : "bg-transparent group-hover:bg-ink-950/15",
                        )}
                      />
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
