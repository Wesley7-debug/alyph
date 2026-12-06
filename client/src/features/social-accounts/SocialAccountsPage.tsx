import { AtSign, Briefcase, Camera, Music2, ShieldCheck } from "lucide-react";
import { BlueskyConnectionCard } from "./components/BlueskyConnectionCard";
import { ComingSoonCard } from "./components/ComingSoonCard";
import { XConnectionCard } from "./components/XConnectionCard";
import { useSocialAccounts } from "./useSocialAccounts";
import { useSocialAccountsCallback } from "./useSocialAccountsCallback";

function messageOf(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Could not load your connected accounts.";
}

export function SocialAccountsPage() {
  useSocialAccountsCallback();
  const {
    statusQuery,
    connectMutation,
    disconnectMutation,
    xStatusQuery,
    connectXMutation,
    disconnectXMutation,
    updatePermissionsMutation,
  } = useSocialAccounts();

  return (
    <div className="animate-fade-up space-y-6">
      <header>
        <div>
          <p className="text-xs font-medium text-ink-950/45">
            Publishing channels
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.04em]">
            Social accounts
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-950/55">
            Connect the platforms your brands use. Manage active connections
            and see which channels are coming next.
          </p>
        </div>
      </header>

      <section
        aria-label="Social platforms"
        className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        <XConnectionCard
          status={xStatusQuery.data}
          loading={xStatusQuery.isPending}
          statusError={
            xStatusQuery.isError ? messageOf(xStatusQuery.error) : null
          }
          onRetry={() => void xStatusQuery.refetch()}
          connecting={connectXMutation.isPending}
          connectError={
            connectXMutation.isError
              ? messageOf(connectXMutation.error)
              : null
          }
          onConnect={() => connectXMutation.mutate()}
          disconnecting={disconnectXMutation.isPending}
          disconnectError={
            disconnectXMutation.isError
              ? messageOf(disconnectXMutation.error)
              : null
          }
          onDisconnect={() => disconnectXMutation.mutate()}
          permissionsSaving={
            updatePermissionsMutation.isPending &&
            updatePermissionsMutation.variables?.platform === "x"
          }
          permissionsError={
            updatePermissionsMutation.isError &&
            updatePermissionsMutation.variables?.platform === "x"
              ? messageOf(updatePermissionsMutation.error)
              : null
          }
          onPermissionChange={(key, value) =>
            updatePermissionsMutation.mutate({
              platform: "x",
              input: { [key]: value },
            })
          }
        />
        <BlueskyConnectionCard
          status={statusQuery.data}
          loading={statusQuery.isPending}
          statusError={
            statusQuery.isError ? messageOf(statusQuery.error) : null
          }
          onRetry={() => void statusQuery.refetch()}
          connecting={connectMutation.isPending}
          connectError={
            connectMutation.isError
              ? messageOf(connectMutation.error)
              : null
          }
          onConnect={(identifier) => connectMutation.mutate({ identifier })}
          disconnecting={disconnectMutation.isPending}
          disconnectError={
            disconnectMutation.isError
              ? messageOf(disconnectMutation.error)
              : null
          }
          onDisconnect={() => disconnectMutation.mutate()}
          permissionsSaving={
            updatePermissionsMutation.isPending &&
            updatePermissionsMutation.variables?.platform === "bluesky"
          }
          permissionsError={
            updatePermissionsMutation.isError &&
            updatePermissionsMutation.variables?.platform === "bluesky"
              ? messageOf(updatePermissionsMutation.error)
              : null
          }
          onPermissionChange={(key, value) =>
            updatePermissionsMutation.mutate({
              platform: "bluesky",
              input: { [key]: value },
            })
          }
        />
        <ComingSoonCard
          name="LinkedIn"
          icon={Briefcase}
          description="Connect a personal profile or company page for publishing."
        />
        <ComingSoonCard
          name="Instagram"
          icon={Camera}
          description="Plan and manage posts for your Instagram professional account."
        />
        <ComingSoonCard
          name="TikTok"
          icon={Music2}
          description="Plan short-form video content for your TikTok account."
        />
        <ComingSoonCard
          name="Threads"
          icon={AtSign}
          description="Join text conversations from your Threads account."
        />
      </section>

      <section className="flex items-start gap-3 rounded-xl border border-cream-300 bg-white p-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-cream-100 text-ink-950/60">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold">Secure connections</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-950/50">
            Alyph never asks for your social passwords. Connection tokens are
            encrypted on the server, and you can disconnect at any time.
          </p>
        </div>
      </section>
    </div>
  );
}
