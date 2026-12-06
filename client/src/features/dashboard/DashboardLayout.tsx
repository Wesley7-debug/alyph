import { Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { dashboardPageTitles } from "./dashboard.navigation";
import { DashboardShell } from "./components/DashboardShell";

/**
 * Authenticated dashboard frame. A user owns exactly one Alyph account, so
 * there is no business/workspace lookup here: the auth store is the source of
 * truth and every module is scoped by the account id on the server.
 */
export function DashboardLayout() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const location = useLocation();

  const pageTitle = dashboardPageTitles[location.pathname] ?? "Dashboard";

  return (
    <DashboardShell
      pageTitle={pageTitle}
      userName={user?.name ?? "there"}
      userEmail={user?.email ?? ""}
      userAvatarUrl={user?.avatarUrl ?? null}
      isAdmin={Boolean(user?.isAdmin)}
      onSignOut={() => {
        void logout();
      }}
    >
      <Outlet />
    </DashboardShell>
  );
}
