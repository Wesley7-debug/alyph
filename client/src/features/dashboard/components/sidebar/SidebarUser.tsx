import { LogOut, ShieldCheck } from "lucide-react";
import { UserAvatar } from "../../../../components/UserAvatar";

export function SidebarUser({
  name,
  email,
  avatarUrl,
  isAdmin,
  onSignOut,
}: {
  name: string;
  email: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  onSignOut: () => void;
}) {
  return (
    <div className="rounded-2xl border border-cream-300 bg-white p-3">
      <div className="flex items-center gap-2.5">
        <UserAvatar
          name={name}
          avatarUrl={avatarUrl}
          className="h-9 w-9 rounded-xl bg-brand-600 text-[10px] text-white"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-ink-950">{name}</p>
          <p className="truncate text-[10px] text-ink-950/40">{email}</p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-950/35 transition hover:bg-brand-50 hover:text-brand-700"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      {isAdmin && (
        <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.12em] text-brand-700">
          <ShieldCheck className="h-3 w-3" />
          Alyph admin
        </span>
      )}
    </div>
  );
}
