import type { AlyphModule } from "../../module.types";
import { engagementRouter } from "./engagement.routes";

/**
 * Engagement management and approval workflows.
 *
 * The inbox is populated from social listening, then each conversation moves
 * through an AI draft, human approval and reply.
 */
export const engagementModule: AlyphModule = {
  key: "engagement",
  name: "Engagement",
  description:
    "Comments, mentions and DMs with AI reply drafts, human approvals and hybrid autonomy rules.",
  route: "/engagement",
  router: engagementRouter,
};
