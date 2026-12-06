import type {
  AccountPreferencesUpdateInput,
  AccountProfileUpdateInput,
  AccountSettings,
} from "@alyph/shared";
import { api } from "../../lib/api";

export const settingsApi = {
  get: () => api.get<AccountSettings>("/settings"),
  updateProfile: (input: AccountProfileUpdateInput) =>
    api.patch<AccountSettings>("/settings/profile", input),
  updatePreferences: (input: AccountPreferencesUpdateInput) =>
    api.patch<AccountSettings>("/settings/preferences", input),
  uploadAvatar: (file: File) =>
    api.putRaw<AccountSettings>("/settings/avatar", file, file.type),
  removeAvatar: () => api.delete<AccountSettings>("/settings/avatar"),
};
