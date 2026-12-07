import type { ReactNode } from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { AgentOperatorSettings } from "../../agent/AgentOperatorSettings";
import { BrandsSettings } from "../../brands/BrandsSettings";
import { PreferencesForm } from "./PreferencesForm";
import { ProfileForm } from "./ProfileForm";
import { useSettings } from "../useSettings";
import type { SettingsSection } from "./SettingsNav";
import { BillingSettings } from "../BillingSettings";

function messageOf(error: unknown): string | null {
  return error instanceof Error && error.message ? error.message : null;
}

export function SettingsContent({
  activeSection,
}: {
  activeSection: SettingsSection;
}) {
  const {
    query,
    profileMutation,
    preferencesMutation,
    avatarMutation,
    removeAvatarMutation,
  } = useSettings();

  let content: ReactNode;

  if (activeSection === "brands") {
    content = <BrandsSettings />;
  } else if (activeSection === "agent") {
    content = <AgentOperatorSettings />;
  } else if (activeSection === "billing") {
    content = <BillingSettings />;
  } else if (query.isPending) {
    content = (
      <section className="flex min-h-[280px] items-center justify-center rounded-2xl border border-cream-300 bg-white p-6">
        <div className="flex items-center gap-3 text-sm text-ink-950/50">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          Loading settings…
        </div>
      </section>
    );
  } else if (query.isError || !query.data) {
    content = (
      <section className="rounded-2xl border border-cream-300 bg-white p-6 sm:p-8">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-red-50 text-red-600">
          <AlertCircle className="h-5 w-5" />
        </span>
        <h2 className="mt-4 text-xl font-semibold tracking-tight">
          Settings could not load
        </h2>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-950/55">
          {messageOf(query.error) ??
            "Check your connection and try again. Your saved settings are safe."}
        </p>
        <Button
          variant="secondary"
          onClick={() => void query.refetch()}
          className="mt-5 h-10 rounded-xl"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </Button>
      </section>
    );
  } else if (activeSection === "preferences") {
    content = (
      <PreferencesForm
        preferences={query.data.preferences}
        saving={preferencesMutation.isPending}
        error={
          preferencesMutation.isError
            ? messageOf(preferencesMutation.error)
            : null
        }
        onSave={(input) => preferencesMutation.mutate(input)}
      />
    );
  } else {
    content = (
      <ProfileForm
        profile={query.data.profile}
        saving={profileMutation.isPending}
        error={
          profileMutation.isError ? messageOf(profileMutation.error) : null
        }
        avatarSaving={avatarMutation.isPending || removeAvatarMutation.isPending}
        avatarError={
          avatarMutation.isError
            ? messageOf(avatarMutation.error)
            : removeAvatarMutation.isError
              ? messageOf(removeAvatarMutation.error)
              : null
        }
        onSave={(input) => profileMutation.mutate(input)}
        onUploadAvatar={(file) => avatarMutation.mutate(file)}
        onRemoveAvatar={() => removeAvatarMutation.mutate()}
      />
    );
  }

  return <div className="min-w-0">{content}</div>;
}
