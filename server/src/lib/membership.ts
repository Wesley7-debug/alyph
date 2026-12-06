import type { Membership } from "@prisma/client";
import type { Role } from "@alyph/shared";
import { HttpError } from "./http-error";
import { prisma } from "./prisma";

export function getMembership(userId: string, businessId: string) {
  return prisma.membership.findUnique({
    where: {
      userId_businessId: { userId, businessId },
    },
  });
}

export function assertRole(membership: Membership, roles: Role[]): void {
  if (!roles.includes(membership.role as Role)) {
    throw new HttpError(
      403,
      "You do not have permission to do that",
      "FORBIDDEN",
    );
  }
}
