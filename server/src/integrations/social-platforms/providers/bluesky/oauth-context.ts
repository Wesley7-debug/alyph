import { AsyncLocalStorage } from "node:async_hooks";

export interface BlueskyOAuthContext {
  userId: string;
  /** Handle or DID submitted to start the flow, kept for audit/debugging. */
  identifier?: string;
}

/**
 * Carries the initiating Alyph user through the SDK callback so the session
 * store can refuse to overwrite a session owned by another user.
 */
export const blueskyOAuthContext =
  new AsyncLocalStorage<BlueskyOAuthContext>();

export class BlueskyAccountLinkConflictError extends Error {
  constructor() {
    super("This Bluesky account is already connected to another Alyph account.");
    this.name = "BlueskyAccountLinkConflictError";
  }
}
