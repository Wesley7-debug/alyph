import type {
  BlueskyConnectInput,
  BlueskyConnectResponse,
  BlueskyConnectionStatus,
  SocialAccountPermissions,
  SocialAccountPermissionsUpdate,
  SocialAccountSummary,
  XConnectResponse,
  XConnectionStatus,
} from "@alyph/shared";
import { api } from "../../lib/api";

type ConnectablePlatform = "bluesky" | "x";

export const socialAccountsApi = {
  list: () => api.get<SocialAccountSummary[]>("/social-accounts"),
  getBlueskyStatus: () =>
    api.get<BlueskyConnectionStatus>("/social-accounts/bluesky/status"),
  connectBluesky: (input: BlueskyConnectInput) =>
    api.post<BlueskyConnectResponse>(
      "/social-accounts/bluesky/connect",
      input,
    ),
  disconnectBluesky: () => api.delete<void>("/social-accounts/bluesky"),
  getXStatus: () =>
    api.get<XConnectionStatus>("/social-accounts/x/status"),
  connectX: () =>
    api.post<XConnectResponse>("/social-accounts/x/connect"),
  disconnectX: () => api.delete<void>("/social-accounts/x"),
  updatePermissions: (
    platform: ConnectablePlatform,
    input: SocialAccountPermissionsUpdate,
  ) =>
    api.patch<SocialAccountPermissions>(
      `/social-accounts/${platform}/permissions`,
      input,
    ),
};
