import { toast } from "sonner";
import type {
  AccountPreferencesUpdateInput,
  AccountProfileUpdateInput,
  AccountSettings,
} from "@alyph/shared";
import { useAuthStore } from "../../store/authStore";
import { queryStore, useMutation, useQuery } from "../../store/query";
import { settingsApi } from "./settings-api";

const settingsKey = ["account-settings"] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Could not save your changes.";
}

export function useSettings() {
  const query = useQuery(settingsKey, settingsApi.get);

  const profileMutation = useMutation(
    (input: AccountProfileUpdateInput) => settingsApi.updateProfile(input),
    {
      onSuccess: (data: AccountSettings) => {
        queryStore.setQueryData(settingsKey, data);
        useAuthStore.setState({ user: data.profile });
        toast.success("Profile updated");
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  const preferencesMutation = useMutation(
    (input: AccountPreferencesUpdateInput) =>
      settingsApi.updatePreferences(input),
    {
      onSuccess: (data: AccountSettings) => {
        queryStore.setQueryData(settingsKey, data);
        toast.success("Preferences saved");
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  function handleAvatarSuccess(data: AccountSettings, message: string) {
    queryStore.setQueryData(settingsKey, data);
    useAuthStore.setState({ user: data.profile });
    toast.success(message);
  }

  const avatarMutation = useMutation(
    (file: File) => settingsApi.uploadAvatar(file),
    {
      onSuccess: (data) => handleAvatarSuccess(data, "Avatar updated"),
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  const removeAvatarMutation = useMutation(
    () => settingsApi.removeAvatar(),
    {
      onSuccess: (data) => handleAvatarSuccess(data, "Avatar removed"),
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  return {
    query,
    profileMutation,
    preferencesMutation,
    avatarMutation,
    removeAvatarMutation,
  };
}
