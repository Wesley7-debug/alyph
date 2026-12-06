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
    <nav className="space-y-6" aria-label="Dashboard">
      {dashboardNavigation.map((section) => {
        const items = section.items.filter(
          (item) => !item.adminOnly || isAdmin,
        );

        if (items.length === 0) return null;

        return (
        <div key={section.label}>
          <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-950/35">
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
                    "flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition",
                    isActive
                      ? "bg-brand-600 text-white shadow-sm shadow-brand-600/20"
                      : "text-ink-950/55 hover:bg-white hover:text-ink-950",
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
        );
      })}
    </nav>
  );
}
