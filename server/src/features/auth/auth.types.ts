import type { User } from "@prisma/client";

/** The local Alyph account linked to a verified Neon Auth identity. */
export type AlyphAccount = User;

/**
 * The verified claims Alyph needs from a Neon Managed Better Auth JWT.
 * Neon sets both `iss` and `aud` to the auth URL origin.
 */
export interface NeonAuthClaims {
  /** Neon Auth user id, stored locally as `User.neonAuthId`. */
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
}
