import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

const authUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim();

if (!authUrl) {
  throw new Error(
    "VITE_NEON_AUTH_URL is not configured. Copy the Auth Base URL from the Neon Console into client/.env.",
  );
}

/**
 * Neon Managed Better Auth client. The session cookie lives on the Neon Auth
 * domain, so cross-origin local development needs `credentials: "include"`.
 */
export const authClient = createAuthClient(authUrl, {
  adapter: BetterAuthReactAdapter({
    fetchOptions: { credentials: "include" },
  }),
});

/**
 * The Neon adapter registers Better Auth's magic-link client at runtime, but
 * its published `signIn` type currently only exposes `social`. This narrow
 * cast keeps the call site typed without losing the rest of the client API.
 */
interface MagicLinkSignIn {
  magicLink: (input: {
    email: string;
    callbackURL: string;
  }) => Promise<{
    data: unknown;
    error: { message?: string } | null;
  }>;
}

export const authSignIn = authClient.signIn as typeof authClient.signIn &
  MagicLinkSignIn;

/**
 * The Neon JWT plugin exposes the raw token on the session. Alyph's Express API
 * verifies that token against the Neon JWKS endpoint.
 */
export async function getNeonSessionToken(): Promise<string | null> {
  try {
    const { data, error } = await authClient.getSession();

    if (error) return null;

    return data?.session?.token ?? null;
  } catch {
    return null;
  }
}

export const authCallbackUrl = `${window.location.origin}/auth/callback`;
