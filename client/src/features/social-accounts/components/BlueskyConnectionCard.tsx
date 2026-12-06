import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type {
  BlueskyConnectionStatus,
  SocialAccountPermissionKey,
} from "@alyph/shared";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Link2,
  Loader2,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { AccountPermissions } from "./AccountPermissions";
import { ProviderStatusBadge } from "./ProviderStatusBadge";

const inputClass =
  "h-11 w-full rounded-lg border border-cream-300 bg-white px-3 text-sm text-ink-950 outline-none transition placeholder:text-ink-950/30 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-ink-950/45";

function formatDateTime(value: string | null): string {
  if (!value) return "—";

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export function BlueskyConnectionCard({
  status,
  loading,
  statusError,
  onRetry,
  connecting,
  connectError,
  onConnect,
  disconnecting,
  disconnectError,
  onDisconnect,
  permissionsSaving,
  permissionsError,
  onPermissionChange,
}: {
  status: BlueskyConnectionStatus | undefined;
  loading: boolean;
  statusError: string | null;
  onRetry: () => void;
  connecting: boolean;
  connectError: string | null;
  onConnect: (identifier: string) => void;
  disconnecting: boolean;
  disconnectError: string | null;
  onDisconnect: () => void;
  permissionsSaving: boolean;
  permissionsError: string | null;
  onPermissionChange: (key: SocialAccountPermissionKey, value: boolean) => void;
}) {
  const [identifier, setIdentifier] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);

  const account = status?.account ?? null;
  const connected = Boolean(status?.connected && account);
  const expired = account?.status === "EXPIRED";
  const message = localError ?? connectError;

  useEffect(() => {
    if (!connected) setConfirmingDisconnect(false);
  }, [connected]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const value = identifier.trim();

    if (!value) {
      setLocalError("Enter your Bluesky handle or DID.");
      return;
    }

    setLocalError(null);
    onConnect(value);
  }

  return (
    <section className="flex h-full flex-col rounded-2xl border border-cream-300 bg-white p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-cream-100 text-ink-950/60">
          <Link2 className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Bluesky</h2>
            <ProviderStatusBadge
              status={
                connected
                  ? "CONNECTED"
                  : expired
                    ? "EXPIRED"
                    : "DISCONNECTED"
              }
            />
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/50">
            Connect an account to make it available for publishing.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="mt-5 flex items-center gap-2 rounded-lg border border-cream-300 bg-cream-50 px-3 py-4 text-sm text-ink-950/50">
          <Loader2 className="h-4 w-4 animate-spin text-ink-950/50" />
          Checking connection…
        </div>
      ) : statusError ? (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3">
          <div className="flex items-start gap-2 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{statusError}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="mt-3"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>
        </div>
      ) : connected && account ? (
        <>
          <div className="mt-5 rounded-lg border border-cream-300 bg-cream-50 p-3.5">
            <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-ink-950/40">
              Connected account
            </p>
            <p className="mt-1 break-all text-sm font-semibold text-ink-950">
              @{account.handle}
            </p>
            <p className="mt-1 text-xs text-ink-950/45">
              Connected {formatDateTime(account.connectedAt)}
            </p>
            <details className="mt-3 border-t border-cream-300 pt-3">
              <summary className="cursor-pointer text-xs font-medium text-ink-950/55">
                Connection details
              </summary>
              <dl className="mt-3 space-y-3">
                <div>
                  <dt className="text-[10px] font-medium uppercase tracking-[0.1em] text-ink-950/40">
                    DID
                  </dt>
                  <dd className="mt-1 break-all font-mono text-[11px] leading-relaxed text-ink-950/65">
                    {account.did}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-medium uppercase tracking-[0.1em] text-ink-950/40">
                    PDS
                  </dt>
                  <dd className="mt-1 break-all text-xs leading-relaxed text-ink-950/65">
                    {account.pdsUrl}
                  </dd>
                </div>
              </dl>
            </details>
          </div>

          <AccountPermissions
            permissions={account.permissions}
            saving={permissionsSaving}
            error={permissionsError}
            onChange={onPermissionChange}
          />

          {confirmingDisconnect ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-semibold text-red-800">
                Disconnect @{account.handle}?
              </p>
              <p className="mt-1 text-xs leading-relaxed text-red-700/80">
                You can reconnect this account at any time.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmingDisconnect(false)}
                  disabled={disconnecting}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={disconnecting}
                  onClick={onDisconnect}
                >
                  <Unplug className="h-4 w-4" />
                  Disconnect
                </Button>
              </div>
              {disconnectError ? (
                <p className="mt-3 text-xs text-red-700">{disconnectError}</p>
              ) : null}
            </div>
          ) : (
            <div className="mt-auto pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmingDisconnect(true)}
              >
                <Unplug className="h-4 w-4" />
                Disconnect
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          {expired ? (
            <div className="mt-5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>This connection expired. Reconnect to restore access.</p>
            </div>
          ) : (
            <div className="mt-5 flex items-center gap-2 rounded-lg bg-cream-50 px-3 py-2.5 text-xs text-ink-950/50">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-ink-950/40" />
              Ready to connect
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 flex flex-1 flex-col">
            <label
              htmlFor="bluesky-identifier"
              className="mb-1.5 block text-xs font-semibold text-ink-950/60"
            >
              Handle or DID
            </label>
            <input
              id="bluesky-identifier"
              type="text"
              value={identifier}
              onChange={(event) => {
                setIdentifier(event.target.value);
                setLocalError(null);
              }}
              placeholder="alice.bsky.social"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              className={inputClass}
              disabled={connecting}
            />
            <Button
              type="submit"
              loading={connecting}
              className="mt-3 h-11 w-full rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <ArrowUpRight className="h-4 w-4" />
              Connect Bluesky
            </Button>
            {message ? (
              <p className="mt-3 text-xs text-red-600" role="alert">
                {message}
              </p>
            ) : null}
          </form>
        </>
      )}
    </section>
  );
}
