import type { User } from "@prisma/client";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";
import { isUniqueConstraintError } from "../../infrastructure/database/prisma-errors";
import { prisma } from "../../infrastructure/database/prisma";
import type { NeonAuthClaims } from "./auth.types";

const log = logger.child({ module: "auth.service" });

function displayNameFromEmail(email: string): string {
  const localPart = email.split("@")[0] ?? "there";
  const name = localPart
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());

  return name || "Alyph user";
}

function safeName(name: string, email: string): string {
  return name.trim().slice(0, 80) || displayNameFromEmail(email);
}

async function createAccount(claims: NeonAuthClaims): Promise<User> {
  return prisma.user.create({
    data: {
      neonAuthId: claims.sub,
      email: claims.email,
      name: safeName(claims.name, claims.email),
      avatarUrl: claims.avatarUrl,
    },
  });
}

/**
 * Links a Neon identity to the single local Alyph account. Users created
 * before the Neon migration are matched by verified email and linked.
 */
async function findOrCreateAccount(claims: NeonAuthClaims): Promise<User> {
  const byNeonId = await prisma.user.findUnique({
    where: { neonAuthId: claims.sub },
  });

  if (byNeonId) return byNeonId;

  const byEmail = await prisma.user.findUnique({
    where: { email: claims.email },
  });

  if (byEmail) {
    return prisma.user.update({
      where: { id: byEmail.id },
      data: {
        neonAuthId: claims.sub,
        name: claims.name || byEmail.name,
        avatarUrl: claims.avatarUrl ?? byEmail.avatarUrl,
      },
    });
  }

  try {
    return await createAccount(claims);
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;

    // Two first requests can race to create the same account. The unique
    // indexes on `neonAuthId` and `email` make that safe to resolve.
    const raced = await prisma.user.findFirst({
      where: {
        OR: [{ neonAuthId: claims.sub }, { email: claims.email }],
      },
    });

    if (!raced) throw error;
    return raced;
  }
}

/** Called on every authenticated request to link or refresh the account. */
export async function syncNeonUser(claims: NeonAuthClaims): Promise<User> {
  const user = await findOrCreateAccount(claims);

  log.debug("Neon Auth user synced", {
    userId: user.id,
    neonAuthId: claims.sub,
  });

  return user;
}

export async function getUser(userId: string): Promise<User> {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) {
    log.warn("Session user not found", { userId });
    throw new HttpError(
      401,
      "Your session is no longer valid. Please sign in again.",
      "UNAUTHENTICATED",
    );
  }

  return user;
}
