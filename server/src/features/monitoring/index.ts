import type { AlyphModule } from "../module.types";
import { monitoringRouter } from "./monitoring.routes";

/**
 * Admin-only operational monitoring.
 *
 * Surface:
 * - GET  /api/admin/monitoring
 * - POST /api/admin/monitoring/verify
 */
export const monitoringModule: AlyphModule = {
  key: "monitoring",
  name: "Monitoring",
  description:
    "External keep-alive history, worker heartbeats, queue backlog and recovery timeline.",
  route: "/admin/monitoring",
  router: monitoringRouter,
};
