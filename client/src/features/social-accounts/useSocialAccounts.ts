import { toast } from "sonner";
import type {
  BlueskyConnectInput,
  BlueskyConnectionStatus,
  SocialAccountPermissionsUpdate,
  XConnectionStatus,
} from "@alyph/shared";
import { queryStore, useMutation, useQuery } from "../../store/query";
import { socialAccountsApi } from "./social-accounts-api";

type ConnectablePlatform = "bluesky" | "x";

export const blueskyStatusKey = [
  "social-accounts",
  "bluesky",
  "status",
] as const;

export const xStatusKey = ["social-accounts", "x", "status"] as const;

export const socialAccountsListKey = ["social-accounts", "list"] as const;

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Please try again.";
}

const disconnectedBluesky: BlueskyConnectionStatus = {
  platform: "bluesky",
  connected: false,
  account: null,
};

const disconnectedX: XConnectionStatus = {
  platform: "x",
  connected: false,
  account: null,
};

function redirectToAuthorization(authorizationUrl: string) {
  try {
    const target = new URL(authorizationUrl);

    if (target.protocol !== "https:") {
      toast.error("The provider returned an insecure authorization URL.");
      return;
    }

    window.location.assign(target.toString());
  } catch {
    toast.error("The provider returned an invalid authorization URL.");
  }
}

export function useSocialAccountList() {
  return useQuery(socialAccountsListKey, socialAccountsApi.list);
}

export function useSocialAccounts() {
  const statusQuery = useQuery(
    blueskyStatusKey,
    socialAccountsApi.getBlueskyStatus,
  );

  const xStatusQuery = useQuery(xStatusKey, socialAccountsApi.getXStatus);

  const connectMutation = useMutation(
    (input: BlueskyConnectInput) => socialAccountsApi.connectBluesky(input),
    {
      onSuccess: (data) => redirectToAuthorization(data.authorizationUrl),
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  const connectXMutation = useMutation(socialAccountsApi.connectX, {
    onSuccess: (data) => redirectToAuthorization(data.authorizationUrl),
    onError: (error) => {
      toast.error(errorMessage(error));
    },
  });

  const disconnectMutation = useMutation(socialAccountsApi.disconnectBluesky, {
    onSuccess: () => {
      queryStore.setQueryData(blueskyStatusKey, disconnectedBluesky);
      queryStore.invalidateQueries({ queryKey: blueskyStatusKey });
      queryStore.invalidateQueries({ queryKey: socialAccountsListKey });
      toast.success("Bluesky disconnected");
    },
    onError: (error) => {
      toast.error(errorMessage(error));
    },
  });

  const disconnectXMutation = useMutation(socialAccountsApi.disconnectX, {
    onSuccess: () => {
      queryStore.setQueryData(xStatusKey, disconnectedX);
      queryStore.invalidateQueries({ queryKey: xStatusKey });
      queryStore.invalidateQueries({ queryKey: socialAccountsListKey });
      toast.success("X disconnected");
    },
    onError: (error) => {
      toast.error(errorMessage(error));
    },
  });

  const updatePermissionsMutation = useMutation(
    ({
      platform,
      input,
    }: {
      platform: ConnectablePlatform;
      input: SocialAccountPermissionsUpdate;
    }) => socialAccountsApi.updatePermissions(platform, input),
    {
      onSuccess: (_permissions, { platform }) => {
        queryStore.invalidateQueries({
          queryKey: platform === "x" ? xStatusKey : blueskyStatusKey,
        });
        queryStore.invalidateQueries({ queryKey: socialAccountsListKey });
        toast.success("Permissions updated");
      },
      onError: (error) => {
        toast.error(errorMessage(error));
      },
    },
  );

  return {
    statusQuery,
    connectMutation,
    disconnectMutation,
    xStatusQuery,
    connectXMutation,
    disconnectXMutation,
    updatePermissionsMutation,
  };
}
