import type { ComponentType, ReactNode } from "react";
import { Inbox, Users, Zap } from "lucide-react";
import { Logo } from "../Logo";

const features: Array<{
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
}> = [
  {
    icon: Inbox,
    title: "One shared inbox",
    description: "Every WhatsApp chat, assigned and answered in one place.",
  },
  {
    icon: Users,
    title: "Customer context",
    description: "See who you are talking to, what they bought and what matters.",
  },
  {
    icon: Zap,
    title: "Templates that scale",
    description: "Reuse approved messages for orders, updates and campaigns.",
  },
];

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink-950 p-10 lg:flex xl:p-14">
        <div className="pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-16 bottom-0 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" />

        <Logo className="relative text-white" />

        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-400">
            WhatsApp, organised
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight text-white xl:text-5xl">
            Every conversation is a chance to grow.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-400">
            Alyph brings your WhatsApp messages, customers and templates into
            one calm workspace — so your team can reply faster and sell more.
          </p>

          <ul className="mt-9 space-y-4">
            {features.map(({ icon: Icon, title: featureTitle, description }) => (
              <li key={featureTitle} className="flex gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/5 text-brand-400 ring-1 ring-white/10">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{featureTitle}</p>
                  <p className="mt-0.5 text-sm text-slate-400">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-slate-500">
          <span className="h-2 w-2 rounded-full bg-brand-400" />
          Built for businesses that run on WhatsApp
        </div>
      </div>

      <div className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            {title}
          </h2>
          <p className="mt-2 text-sm text-slate-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 text-sm text-slate-500">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
