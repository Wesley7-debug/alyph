import { AlertCircle } from "lucide-react";
import { Navigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "../components/auth/AuthLayout";
import { GoogleButton } from "../components/auth/GoogleButton";
import { MagicLinkForm } from "../components/auth/MagicLinkForm";
import { FullPageLoader } from "../components/ui/Spinner";
import { useAuthStore } from "../store/authStore";

function Divider() {
  return (
    <div className="my-6 flex items-center gap-3">
      <span className="h-px flex-1 bg-cream-300/80" />
      <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-950/35">
        or continue with email
      </span>
      <span className="h-px flex-1 bg-cream-300/80" />
    </div>
  );
}

export function AuthPage() {
  const user = useAuthStore((state) => state.user);
  const loading = useAuthStore((state) => state.loading);
  const sessionError = useAuthStore((state) => state.authError);
  const [searchParams] = useSearchParams();
  const authError = searchParams.get("error") ?? sessionError;

  if (loading) {
    return <FullPageLoader label="Checking your session..." />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <AuthLayout
      title="Welcome to Alyph."
      subtitle="Sign in or create your account in one step. We'll email you a magic link, or you can use Google."
      footer={
        <>
          New here? The same link creates your account automatically.
        </>
      }
    >
      {authError && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      <GoogleButton />
      <Divider />
      <MagicLinkForm />
    </AuthLayout>
  );
}
