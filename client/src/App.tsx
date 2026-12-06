import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminRoute } from "./components/AdminRoute";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { DashboardLayout } from "./features/dashboard/DashboardLayout";
import { AnalyticsPage } from "./features/analytics/AnalyticsPage";
import { ContentLibraryPage } from "./features/content/ContentLibraryPage";
import { EngagementPage } from "./features/core/engagement/EngagementPage";
import { ListeningPage } from "./features/core/listening/ListeningPage";
import { MonitoringPage } from "./features/monitoring/MonitoringPage";
import { OverviewPage } from "./features/overview/OverviewPage";
import { PostsPage } from "./features/posts/PostsPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { SocialAccountsPage } from "./features/social-accounts/SocialAccountsPage";
import { StrategiesPage } from "./features/core/strategies/StrategiesPage";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
import { AuthPage } from "./pages/AuthPage";
import { LandingPage } from "./pages/LandingPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { useAuthStore } from "./store/authStore";

export default function App() {
  const initialize = useAuthStore((state) => state.initialize);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/signup" element={<Navigate to="/login" replace />} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<OverviewPage />} />
            <Route
              path="/dashboard/brands"
              element={<Navigate to="/dashboard/settings?section=brands" replace />}
            />
            <Route
              path="/dashboard/accounts"
              element={<SocialAccountsPage />}
            />
            <Route path="/dashboard/content" element={<ContentLibraryPage />} />
            <Route
              path="/dashboard/strategies"
              element={<StrategiesPage />}
            />
            <Route path="/dashboard/posts" element={<PostsPage />} />
            <Route path="/dashboard/listening" element={<ListeningPage />} />
            <Route path="/dashboard/engagement" element={<EngagementPage />} />
            <Route path="/dashboard/analytics" element={<AnalyticsPage />} />
            <Route path="/dashboard/settings" element={<SettingsPage />} />
            <Route element={<AdminRoute />}>
              <Route
                path="/dashboard/admin/monitoring"
                element={<MonitoringPage />}
              />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
