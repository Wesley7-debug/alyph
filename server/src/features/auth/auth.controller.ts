import type { RequestHandler } from "express";
import type { AuthResponse } from "@alyph/shared";
import { clearLegacyAuthCookie } from "../../infrastructure/security/auth-cookie";
import { toAuthUser } from "./auth.serializer";
import { getUser } from "./auth.service";

export const me: RequestHandler = async (req, res) => {
  const user = await getUser(req.user!.id);

  const body: AuthResponse = { user: await toAuthUser(user) };
  res.json(body);
};

/**
 * Neon owns the session. This endpoint only clears the browser cookie used by
 * the old custom auth implementation.
 */
export const logout: RequestHandler = (_req, res) => {
  clearLegacyAuthCookie(res);
  res.status(204).end();
};
