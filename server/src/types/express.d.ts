import type { AuthUser, BusinessSummary } from "@alyph/shared";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      business?: BusinessSummary;
      rawBody?: Buffer;
    }
  }
}

export {};
