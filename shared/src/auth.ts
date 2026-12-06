/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

/**
 * The authenticated Alyph account. One person owns exactly one account;
 * there are no workspaces, teams or memberships.
 */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  isAdmin: boolean;
}

export interface AuthResponse {
  user: AuthUser;
}

/**
 * Sign-in, magic-link email delivery, and Google OAuth are handled by Neon
 * Managed Better Auth. The API only accepts the resulting Neon JWT.
 */
export type AuthProvider = "google" | "magic-link";
