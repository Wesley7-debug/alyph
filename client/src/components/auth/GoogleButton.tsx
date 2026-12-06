import { useState } from "react";
import { toast } from "sonner";
import { useAuthStore } from "../../store/authStore";
import { GoogleIcon } from "./GoogleIcon";

export function GoogleButton({
  label = "Continue with Google",
}: {
  label?: string;
}) {
  const signInWithGoogle = useAuthStore((state) => state.signInWithGoogle);
  const [redirecting, setRedirecting] = useState(false);

  async function handleClick() {
    setRedirecting(true);

    try {
      await signInWithGoogle();
      // Neon normally redirects the browser. If the SDK resolves without a
      // redirect, leave the button usable instead of stuck on "Opening...".
      setRedirecting(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Google sign-in failed. Please try again.",
      );
      setRedirecting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => {
        void handleClick();
      }}
      disabled={redirecting}
      className="flex h-[52px] w-full items-center justify-center gap-3 rounded-xl border border-cream-300 bg-white px-4 text-sm font-semibold text-ink-950 transition hover:-translate-y-0.5 hover:border-cream-400 hover:bg-cream-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
    >
      <span className="grid h-7 w-7 place-items-center rounded-full border border-cream-300 bg-white">
        <GoogleIcon className="h-4 w-4" />
      </span>
      {redirecting ? "Opening Google..." : label}
    </button>
  );
}
