import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { DashboardNavbar } from "./DashboardNavbar";
import { DashboardSidebar } from "./sidebar/DashboardSidebar";

export function DashboardShell({
  pageTitle,
  userName,
  userEmail,
  userAvatarUrl,
  isAdmin,
  onSignOut,
  children,
}: {
  pageTitle: string;
  userName: string;
  userEmail: string;
  userAvatarUrl: string | null;
  isAdmin: boolean;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-cream-100 text-ink-950">
      <DashboardSidebar
        open={sidebarOpen}
        userName={userName}
        userEmail={userEmail}
        userAvatarUrl={userAvatarUrl}
        isAdmin={isAdmin}
        onClose={() => setSidebarOpen(false)}
        onSignOut={onSignOut}
      />

      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-brand-950/25 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar overlay"
        />
      )}

      <div className="lg:pl-[272px]">
        <DashboardNavbar
          pageTitle={pageTitle}
          userName={userName}
          userAvatarUrl={userAvatarUrl}
          isAdmin={isAdmin}
          onMenuOpen={() => setSidebarOpen(true)}
        />
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
