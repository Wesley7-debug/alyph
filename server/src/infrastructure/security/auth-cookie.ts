import type { Response } from "express";

/**
 * Remove the cookie set by the previous custom JWT auth implementation.
 * New sessions are managed by Neon Managed Better Auth in the browser.
 */
export function clearLegacyAuthCookie(res: Response): void {
  res.clearCookie("alyph_token", { path: "/" });
}
