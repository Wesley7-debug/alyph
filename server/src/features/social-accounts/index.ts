import type { AlyphModule } from "../module.types";
import { socialAccountsRouter } from "./social-accounts.routes";

/**
 * Connected social accounts. OAuth transport lives under
 * `server/src/integrations/social-platforms/providers/`; this module owns
 * user-facing routes and connection persistence.
 */
export const socialAccountsModule: AlyphModule = {
  key: "social-accounts",
  name: "Social accounts",
  description:
    "Connect Bluesky now; X and LinkedIn providers are scaffolded for later.",
  route: "/social-accounts",
  router: socialAccountsRouter,
};
