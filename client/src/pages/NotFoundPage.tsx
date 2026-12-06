import { Link } from "react-router-dom";
import { Logo } from "../components/Logo";

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <Logo />
      <p className="mt-8 text-7xl font-semibold tracking-tight text-slate-900">
        404
      </p>
      <h1 className="mt-2 text-lg font-semibold text-slate-900">
        This page is off the grid
      </h1>
      <p className="mt-1 max-w-sm text-sm text-slate-500">
        The page you are looking for does not exist or has moved. Let us get
        you back to your conversations.
      </p>
      <Link
        to="/dashboard"
        className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
