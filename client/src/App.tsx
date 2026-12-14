import { Suspense, lazy, useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { FullPageLoader } from "./components/ui/Spinner";
import { LandingPage } from "./pages/LandingPage";
import { useAuthStore } from "./store/authStore";

const AdminRoute = lazy(() =>
  import("./components/AdminRoute").then((m) => ({ default: m.AdminRoute })),
);
const ProtectedRoute = lazy(() =>
  import("./components/ProtectedRoute").then((m) => ({
    default: m.ProtectedRoute,
  })),
);
const DashboardLayout = lazy(() =>
  import("./features/dashboard/DashboardLayout").then((m) => ({
    default: m.DashboardLayout,
  })),
);
const AnalyticsPage = lazy(() =>
  import("./features/analytics/AnalyticsPage").then((m) => ({
    default: m.AnalyticsPage,
  })),
);
const ContentLibraryPage = lazy(() =>
  import("./features/content/ContentLibraryPage").then((m) => ({
    default: m.ContentLibraryPage,
  })),
);
const EngagementPage = lazy(() =>
  import("./features/core/engagement/EngagementPage").then((m) => ({
    default: m.EngagementPage,
  })),
);
const ListeningPage = lazy(() =>
  import("./features/core/listening/ListeningPage").then((m) => ({
    default: m.ListeningPage,
  })),
);
const MonitoringPage = lazy(() =>
  import("./features/monitoring/MonitoringPage").then((m) => ({
    default: m.MonitoringPage,
  })),
);
const OverviewPage = lazy(() =>
  import("./features/overview/OverviewPage").then((m) => ({
    default: m.OverviewPage,
  })),
);
const PostsPage = lazy(() =>
  import("./features/posts/PostsPage").then((m) => ({
    default: m.PostsPage,
  })),
);
const SettingsPage = lazy(() =>
  import("./features/settings/SettingsPage").then((m) => ({
    default: m.SettingsPage,
  })),
);
const SocialAccountsPage = lazy(() =>
  import("./features/social-accounts/SocialAccountsPage").then((m) => ({
    default: m.SocialAccountsPage,
  })),
);
const StrategiesPage = lazy(() =>
  import("./features/core/strategies/StrategiesPage").then((m) => ({
    default: m.StrategiesPage,
  })),
);
const AuthCallbackPage = lazy(() =>
  import("./pages/AuthCallbackPage").then((m) => ({
    default: m.AuthCallbackPage,
  })),
);
const AuthPage = lazy(() =>
  import("./pages/AuthPage").then((m) => ({ default: m.AuthPage })),
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })),
);

function AuthInitializer() {
  const initialize = useAuthStore((state) => state.initialize);
  const { pathname } = useLocation();

  useEffect(() => {
    // The public landing page does not need a session check. Deferring it keeps
    // the auth SDK and its network request off the first mobile page load.
    if (pathname !== "/") void initialize();
  }, [initialize, pathname]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthInitializer />
      <Suspense fallback={<FullPageLoader />}>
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
                element={
                  <Navigate to="/dashboard/settings?section=brands" replace />
                }
              />
              <Route
                path="/dashboard/accounts"
                element={<SocialAccountsPage />}
              />
              <Route
                path="/dashboard/content"
                element={<ContentLibraryPage />}
              />
              <Route
                path="/dashboard/strategies"
                element={<StrategiesPage />}
              />
              <Route path="/dashboard/posts" element={<PostsPage />} />
              <Route
                path="/dashboard/listening"
                element={<ListeningPage />}
              />
              <Route
                path="/dashboard/engagement"
                element={<EngagementPage />}
              />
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
      </Suspense>
    </BrowserRouter>
  );
}
