import { useEffect, useState } from "react";
import type {
  SocialAccountPermissionKey,
  XConnectionStatus,
} from "@alyph/shared";
import {
  AlertCircle,
  ArrowUpRight,
  Hash,
  Loader2,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { AccountPermissions } from "./AccountPermissions";
import { ProviderStatusBadge } from "./ProviderStatusBadge";

function shortDate(value: string | null): string {
  if (!value) return "";

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
}

export function XConnectionCard({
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
  status: XConnectionStatus | undefined;
  loading: boolean;
  statusError: string | null;
  onRetry: () => void;
  connecting: boolean;
  connectError: string | null;
  onConnect: () => void;
  disconnecting: boolean;
  disconnectError: string | null;
  onDisconnect: () => void;
  permissionsSaving: boolean;
  permissionsError: string | null;
  onPermissionChange: (key: SocialAccountPermissionKey, value: boolean) => void;
}) {
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);

  const account = status?.account ?? null;
  const connected = Boolean(status?.connected && account);
  const expired = account?.status === "EXPIRED";

  useEffect(() => {
    if (!connected) setConfirmingDisconnect(false);
  }, [connected]);

  return (
    <section className="flex h-full flex-col rounded-2xl border border-cream-300 bg-white p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-cream-100 text-ink-950/60">
          <Hash className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-950">X</h2>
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
          <p className="flex items-start gap-1.5 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {statusError}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="mt-2"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      ) : connected && account ? (
        <>
          <div className="mt-5 rounded-lg border border-cream-300 bg-cream-50 p-3.5">
            <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-ink-950/40">
              Connected account
            </p>
            <p className="mt-1 break-all text-sm font-semibold text-ink-950">
              @{account.username}
            </p>
            <p className="mt-1 text-xs text-ink-950/45">
              Connected {shortDate(account.connectedAt)}
            </p>
          </div>

          <AccountPermissions
            permissions={account.permissions}
            saving={permissionsSaving}
            error={permissionsError}
            onChange={onPermissionChange}
          />

          {confirmingDisconnect ? (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="text-xs font-semibold text-red-800">
                Disconnect @{account.username}?
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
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
                  Disconnect
                </Button>
              </div>
              {disconnectError ? (
                <p className="mt-2 text-[10px] text-red-700">
                  {disconnectError}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="mt-auto pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmingDisconnect(true)}
              >
                <Unplug className="h-3.5 w-3.5" />
                Disconnect
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="mt-5 rounded-lg bg-cream-50 px-3 py-2.5 text-xs leading-relaxed text-ink-950/50">
            {expired
              ? "Connection expired. Reconnect to continue."
              : "OAuth 2.0 with PKCE. Tokens stay on the server."}
          </p>
          <div className="mt-auto pt-4">
            <Button
              type="button"
              size="sm"
              loading={connecting}
              onClick={onConnect}
              className="h-11 w-full rounded-lg"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              {expired ? "Reconnect X" : "Connect X"}
            </Button>
          </div>
          {connectError ? (
            <p className="mt-2 text-[10px] leading-relaxed text-red-600">
              {connectError}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
