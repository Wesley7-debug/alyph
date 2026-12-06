import type { AlyphModule } from "../../module.types";
import { strategiesRouter } from "./strategies.routes";

/**
 * AI-generated weekly strategies and the approved plan that becomes real posts.
 *
 * Surface:
 * - GET  /api/strategies
 * - POST /api/strategies/generate
 * - GET  /api/strategies/:strategyId
 * - POST /api/strategies/:strategyId/approve
 * - POST /api/strategies/:strategyId/plan
 */
export const strategiesModule: AlyphModule = {
  key: "strategies",
  name: "Weekly strategies",
  description:
    "A weekly plan per brand with pillars, platform slots, deterministic media rotation and approval.",
  route: "/strategies",
  router: strategiesRouter,
};
