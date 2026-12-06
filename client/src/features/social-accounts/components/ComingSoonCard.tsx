import type { LucideIcon } from "lucide-react";

export function ComingSoonCard({
  name,
  icon: Icon,
  description,
}: {
  name: string;
  icon: LucideIcon;
  description: string;
}) {
  return (
    <section className="flex h-full flex-col rounded-2xl border border-cream-300 bg-white p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-cream-100 text-ink-950/60">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-950">{name}</h2>
            <span className="rounded-full bg-cream-100 px-2.5 py-1 text-[10px] font-medium text-ink-950/50">
              Coming soon
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/50">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-5 flex flex-1 items-end">
        <p className="w-full border-t border-cream-200 pt-3 text-xs text-ink-950/40">
          Connection is not available yet.
        </p>
      </div>
    </section>
  );
}
