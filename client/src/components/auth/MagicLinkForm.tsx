import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, CheckCircle2, Mail } from "lucide-react";
import { Button } from "../ui/Button";
import { useAuthStore } from "../../store/authStore";

export function MagicLinkForm({ initialEmail = "" }: { initialEmail?: string }) {
  const requestMagicLink = useAuthStore((state) => state.requestMagicLink);
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSending(true);

    const address = email.trim();

    try {
      await requestMagicLink(address);
      setSentTo(address);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "We couldn't send your sign-in link. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  if (sentTo) {
    return (
      <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-5 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-brand-600 shadow-sm ring-1 ring-brand-100">
          <CheckCircle2 className="h-6 w-6" />
        </span>
        <h2 className="mt-4 font-display text-xl font-bold tracking-[-0.04em] text-ink-950">
          Check your inbox
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-950/55">
          We sent a sign-in link to{" "}
          <span className="font-semibold text-ink-950">{sentTo}</span>. Open it
          on this device to finish signing in.
        </p>
        <p className="mt-3 text-xs text-ink-950/40">
          The link expires shortly. If it doesn&apos;t arrive, check spam or send
          another one.
        </p>

        <button
          type="button"
          onClick={() => {
            setSentTo(null);
            setError(null);
          }}
          className="mt-4 text-xs font-medium text-ink-950/45 underline-offset-4 transition hover:text-ink-950 hover:underline"
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <label htmlFor="magic-email" className="sr-only">
        Email address
      </label>

      <div className="relative">
        <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-950/35" />
        <input
          id="magic-email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          className="h-[52px] w-full rounded-xl border border-cream-300 bg-cream-50/60 pl-11 pr-4 text-sm text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
        />
      </div>

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-700">
          {error}
        </p>
      )}

      <Button
        type="submit"
        loading={sending}
        className="h-[52px] w-full rounded-xl bg-brand-600 text-[15px] font-semibold text-white shadow-[0_3px_0_#992f1a] transition hover:-translate-y-0.5 hover:bg-brand-700"
      >
        Send magic link
        <ArrowRight className="h-4 w-4" />
      </Button>

      <p className="text-center text-[11px] text-ink-950/35">
        No password to remember. The same link creates your account if you are
        new.
      </p>
    </form>
  );
}
