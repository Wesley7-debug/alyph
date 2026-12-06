import type { AlyphModule } from "../module.types";
import { settingsRouter } from "./settings.routes";

/**
 * Account settings for the single Alyph account.
 *
 * Surface:
 * - GET   /api/settings
 * - PATCH /api/settings/profile
 * - PATCH /api/settings/preferences
 */
export const settingsModule: AlyphModule = {
  key: "settings",
  name: "Account settings",
  description:
    "Profile, timezone, publishing window, default autonomy and notification preferences.",
  route: "/settings",
  router: settingsRouter,
};
