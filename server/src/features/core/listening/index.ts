import type { AlyphModule } from "../../module.types";
import { listeningRouter } from "./listening.routes";

/**
 * Social listening and brand monitoring.
 *
 * Keywords are stored on the brand. Mentions are ingested from Bluesky's
 * public search and reviewed from the dashboard.
 */
export const listeningModule: AlyphModule = {
  key: "listening",
  name: "Social listening",
  description:
    "Brand mentions, keyword streams, sentiment and monitoring alerts across platforms.",
  route: "/listening",
  router: listeningRouter,
};
