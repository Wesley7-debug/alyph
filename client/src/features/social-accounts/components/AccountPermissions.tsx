import type {
  SocialAccountPermissionKey,
  SocialAccountPermissions,
} from "@alyph/shared";
import { Loader2 } from "lucide-react";
import { cn } from "../../../lib/utils";

const OPTIONS: Array<{
  key: SocialAccountPermissionKey;
  label: string;
  description: string;
}> = [
  {
    key: "publishing",
    label: "Publish posts",
    description: "Create and schedule posts as this account.",
  },
  {
    key: "comments",
    label: "Comment and reply",
    description: "Reply to other posts and add comments as this account.",
  },
  {
    key: "analytics",
    label: "Read analytics",
    description: "Read this account's posts and metrics to track performance.",
  },
];

export function AccountPermissions({
  permissions,
  saving,
  error,
  onChange,
}: {
  permissions: SocialAccountPermissions;
  saving: boolean;
  error: string | null;
  onChange: (key: SocialAccountPermissionKey, value: boolean) => void;
}) {
  return (
    <div className="mt-4 rounded-lg border border-cream-300 p-3.5">
      <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-ink-950/40">
        Permissions
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-ink-950/45">
        Choose what Alyph may do with this account. Actions the platform did
        not authorize stay unavailable.
      </p>
      <ul className="mt-3 space-y-2.5">
        {OPTIONS.map(({ key, label, description }) => {
          const enabled = permissions[key];

          return (
            <li key={key}>
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={label}
                  disabled={saving}
                  onClick={() => onChange(key, !enabled)}
                  className={cn(
                    "relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50",
                    enabled ? "bg-brand-600" : "bg-cream-300",
                  )}
                >
                  <span
                    className={cn(
                      "absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition",
                      enabled && "translate-x-4",
                    )}
                  />
                </button>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-ink-950/75">
                    {label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-950/45">
                    {description}
                  </span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {saving ? (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-950/45">
          <Loader2 className="h-3 w-3 animate-spin" />
          Saving permissions…
        </p>
      ) : null}
      {error ? (
        <p className="mt-2 text-[11px] text-red-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
