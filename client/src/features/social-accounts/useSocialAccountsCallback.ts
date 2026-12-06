import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { queryStore } from "../../store/query";
import { blueskyStatusKey, xStatusKey } from "./useSocialAccounts";

function callbackMessage(reason: string | null, platform: "x" | "bluesky") {
  if (reason === "already_connected") {
    return `That ${platform === "x" ? "X" : "Bluesky"} account is already linked to another Alyph account.`;
  }

  if (reason === "invalid_state") {
    return `That ${platform === "x" ? "X" : "Bluesky"} sign-in expired. Please start the connection again.`;
  }

  if (reason === "denied") {
    return "X authorization was cancelled.";
  }

  if (reason === "not_configured") {
    return "X OAuth is not configured on the server yet.";
  }

  if (reason === "credentials_rejected") {
    return "X rejected the app credentials. Check that the Client ID and Client Secret are from the same X app, then restart the server. Public apps should leave X_CLIENT_SECRET empty.";
  }

  return `${platform === "x" ? "X" : "Bluesky"} authorization did not complete. Please try again.`;
}

/**
 * Handles the OAuth callback query once, clears it from the URL, and refreshes
 * the affected account status. Kept as a hook so the page stays presentational.
 */
export function useSocialAccountsCallback() {
  const [searchParams, setSearchParams] = useSearchParams();
  const callbackHandled = useRef(false);

  useEffect(() => {
    const platform = searchParams.has("bluesky")
      ? "bluesky"
      : searchParams.has("x")
        ? "x"
        : null;
    const result = platform ? searchParams.get(platform) : null;

    if (!platform || !result || callbackHandled.current) return;
    callbackHandled.current = true;

    if (result === "connected") {
      toast.success(`${platform === "x" ? "X" : "Bluesky"} connected`);
      queryStore.invalidateQueries({
        queryKey: platform === "x" ? xStatusKey : blueskyStatusKey,
      });
    } else {
      toast.error(callbackMessage(searchParams.get("reason"), platform));
    }

    const next = new URLSearchParams(searchParams);
    next.delete("bluesky");
    next.delete("x");
    next.delete("reason");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
}
