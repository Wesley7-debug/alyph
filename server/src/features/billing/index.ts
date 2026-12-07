import type { AlyphModule } from "../module.types";
import { billingRouter } from "./billing.routes";

export const billingModule: AlyphModule = {
  key: "billing",
  name: "Billing",
  description: "Plans, subscription status, usage limits and billing history.",
  route: "/billing",
  router: billingRouter,
};
