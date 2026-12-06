import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "../store/authStore";

/** Client-side guard for operational pages. The API also enforces admin access. */
export function AdminRoute() {
  const user = useAuthStore((state) => state.user);

  if (!user?.isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
