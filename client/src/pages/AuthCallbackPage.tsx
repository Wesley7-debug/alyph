import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { AuthLayout } from "../components/auth/AuthLayout";
import { FullPageLoader } from "../components/ui/Spinner";
import { useAuthStore } from "../store/authStore";

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const loading = useAuthStore((state) => state.loading);
  const completeSignIn = useAuthStore((state) => state.completeSignIn);
  const [status, setStatus] = useState<"working" | "error">("working");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const providerError = searchParams.get("error");

    if (providerError) {
      setStatus("error");
      setMessage("Sign-in was cancelled or could not be completed.");
      return;
    }

    completeSignIn()
      .then((signedIn) => {
        if (!active) return;

        if (signedIn) {
          navigate("/dashboard", { replace: true });
          return;
        }

        setStatus("error");
        setMessage(
          "We couldn't find a Neon Auth session. Please request a new link.",
        );
      })
      .catch((error: unknown) => {
        if (!active) return;

        setStatus("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "We couldn't finish signing you in. Please try again.",
        );
      });

    return () => {
      active = false;
    };
  }, [completeSignIn, navigate, searchParams]);

  if (loading || status === "working") {
    return <FullPageLoader label="Signing you in..." />;
  }

  if (status === "error") {
    return (
      <AuthLayout
        title="That sign-in didn't work."
        subtitle={
          message ??
          "The link may have expired or already been used. Request a fresh one and you'll be right back."
        }
        footer={
          <Link
            to="/login"
            className="font-semibold text-brand-700 underline-offset-4 transition hover:text-brand-800 hover:underline"
          >
            Request a new link
          </Link>
        }
      >
        <Link
          to="/login"
          className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Signing you in."
      subtitle="Holding the door open for a second while we check that link."
    >
      <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-8 text-center">
        <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand-600 shadow-sm ring-1 ring-brand-100">
          <Sparkles className="h-6 w-6" />
          <Loader2 className="absolute -right-1 -top-1 h-5 w-5 animate-spin text-brand-500" />
        </span>
        <p className="mt-4 text-sm font-medium text-ink-950">
          Verifying your sign-in
        </p>
        <p className="mt-1 text-xs text-ink-950/45">
          This usually takes less than a second.
        </p>
      </div>
    </AuthLayout>
  );
}
