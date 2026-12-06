import type { RequestHandler } from "express";
import { env } from "../env";
import { HttpError } from "../lib/http-error";
import { verifyAuthToken } from "../lib/jwt";
import { prisma } from "../lib/prisma";

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.[env.cookieName] as string | undefined;

    if (!token) {
      throw new HttpError(
        401,
        "Authentication required",
        "UNAUTHENTICATED",
      );
    }

    let userId: string;

    try {
      userId = verifyAuthToken(token).sub;
    } catch {
      throw new HttpError(
        401,
        "Your session has expired. Please sign in again.",
        "UNAUTHENTICATED",
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true },
    });

    if (!user) {
      throw new HttpError(
        401,
        "Your session is no longer valid. Please sign in again.",
        "UNAUTHENTICATED",
      );
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};
