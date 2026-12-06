import type { AuthUser } from "./auth";
import type { AutonomyMode } from "./brands";

/* ------------------------------------------------------------------ */
/* Account settings                                                    */
/* ------------------------------------------------------------------ */

/**
 * Publishing and notification defaults for the account. A brand can override
 * autonomy later; these values are the starting point for new brands.
 */
export interface AccountPreferences {
  /** IANA timezone, e.g. "Africa/Lagos". */
  timezone: string;
  /** 0 = Sunday, 1 = Monday … 6 = Saturday. */
  weekStartsOn: number;
  defaultAutonomyMode: AutonomyMode;
  /** Local time in HH:mm (24-hour). */
  publishingWindowStart: string;
  publishingWindowEnd: string;
  notifyApprovals: boolean;
  notifyFailures: boolean;
}

export interface AccountSettings {
  profile: AuthUser;
  preferences: AccountPreferences;
}

export interface AccountProfileUpdateInput {
  name?: string;
}

export type AccountPreferencesUpdateInput = Partial<AccountPreferences>;
