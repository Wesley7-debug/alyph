import { create } from "zustand";
import type { AuthResponse, AuthUser } from "@alyph/shared";
import { api, setAuthToken, setAuthTokenProvider } from "../lib/api";
import { queryStore } from "./query";

interface AuthStore {
  user: AuthUser | null;
  loading: boolean;
  authError: string | null;
  initialize: () => Promise<void>;
  requestMagicLink: (email: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  completeSignIn: () => Promise<boolean>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

async function loadSession(): Promise<boolean> {
  const { getNeonSessionToken } = await import("../lib/auth-client");
  const token = await getNeonSessionToken();

  if (!token) {
    setAuthToken(null);
    useAuthStore.setState({ user: null });
    return false;
  }

  setAuthToken(token);
  const data = await api.get<AuthResponse>("/auth/me");

  useAuthStore.setState({ user: data.user });
  return true;
}

let initializationPromise: Promise<void> | null = null;

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  loading: true,
  authError: null,

  initialize: async () => {
    if (initializationPromise) return initializationPromise;

    initializationPromise = (async () => {
      set({ loading: true });

      try {
        await loadSession();
        set({ authError: null });
      } catch (error) {
        setAuthToken(null);
        set({
          user: null,
          authError:
            error instanceof Error && error.message
              ? error.message
              : "We couldn't check your session. Please sign in again.",
        });
      } finally {
        set({ loading: false });
      }
    })();

    try {
      await initializationPromise;
    } finally {
      initializationPromise = null;
    }
  },

  requestMagicLink: async (email) => {
    const { authCallbackUrl, authSignIn } = await import("../lib/auth-client");
    const { error } = await authSignIn.magicLink({
      email,
      callbackURL: authCallbackUrl,
    });

    if (error) {
      throw new Error(
        errorMessage(error, "We couldn't send your sign-in link."),
      );
    }
  },

  signInWithGoogle: async () => {
    const { authCallbackUrl, authClient } = await import("../lib/auth-client");
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: authCallbackUrl,
      errorCallbackURL: `${window.location.origin}/login?error=${encodeURIComponent(
        "Google sign-in failed. Please try again.",
      )}`,
    });

    if (error) {
      throw new Error(errorMessage(error, "Google sign-in failed."));
    }
  },

  completeSignIn: async () => {
    set({ loading: true });

    try {
      const signedIn = await loadSession();

      if (!signedIn) {
        return false;
      }

      queryStore.clear();
      set({ authError: null });
      return true;
    } finally {
      set({ loading: false });
    }
  },

  logout: async () => {
    try {
      const { authClient } = await import("../lib/auth-client");
      await authClient.signOut();
    } catch {
      // The local session is cleared even if Neon is temporarily unreachable.
    }

    try {
      await api.post("/auth/logout");
    } catch {
      // Best-effort cleanup of the old cookie.
    }

    setAuthToken(null);
    set({ user: null, authError: null });
    queryStore.clear();
  },

  refresh: async () => {
    const data = await api.get<AuthResponse>("/auth/me");
    set({ user: data.user });
  },
}));

/**
 * Whenever the API sees a 401, it asks this provider for a fresh Neon JWT.
 * `getSession()` refreshes the token when it is close to expiry.
 */
setAuthTokenProvider(async () => {
  const { getNeonSessionToken } = await import("../lib/auth-client");
  const token = await getNeonSessionToken();
  setAuthToken(token);
  return token;
});
