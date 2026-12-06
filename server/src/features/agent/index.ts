import type { AlyphModule } from "../module.types";
import { agentRouter } from "./agent.routes";

/**
 * Continuous AI operator.
 *
 * Surface:
 * - GET   /api/agent
 * - PATCH /api/agent/policy
 * - GET   /api/agent/actions
 * - POST  /api/agent/actions/:actionId/approve
 * - POST  /api/agent/actions/:actionId/reject
 * - POST  /api/agent/observe
 * - POST  /api/agent/analyze
 * - POST  /api/agent/discover
 */
export const agentModule: AlyphModule = {
  key: "agent",
  name: "AI operator",
  description:
    "Continuous account observation, conversation research, analysis and reviewable proposals.",
  route: "/agent",
  router: agentRouter,
};
