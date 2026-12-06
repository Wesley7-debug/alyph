import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import type { NeonAuthClaims } from "./auth.types";

/**
 * Neon publishes the public keys for its Managed Better Auth JWTs here.
 * `createRemoteJWKSet` caches the keys and refreshes them when `kid` changes.
 */
const jwks = createRemoteJWKSet(new URL(env.NEON_AUTH_JWKS_URL));

/**
 * Verifies a Neon-issued access token. Neon's JWT plugin uses EdDSA (Ed25519),
 * and both the issuer and audience are the auth URL origin.
 */
export async function verifyNeonAuthToken(
  token: string,
): Promise<NeonAuthClaims> {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ["EdDSA"],
      issuer: env.NEON_AUTH_ISSUER,
      audience: env.NEON_AUTH_ISSUER,
    });

    if (
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      typeof payload.email !== "string" ||
      payload.email.length === 0
    ) {
      throw new Error("Neon token is missing required claims");
    }

    if (payload.emailVerified !== true && payload.email_verified !== true) {
      throw new HttpError(
        403,
        "Verify your email before using Alyph.",
        "EMAIL_NOT_VERIFIED",
      );
    }

    return {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      emailVerified: true,
      name: typeof payload.name === "string" ? payload.name.trim() : "",
      avatarUrl: typeof payload.image === "string" ? payload.image : null,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;

    throw new HttpError(
      401,
      "Your session has expired. Please sign in again.",
      "UNAUTHENTICATED",
    );
  }
}
