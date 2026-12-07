import { agentModule } from "./agent";
import { billingModule } from "./billing";
import { analyticsModule } from "./analytics";
import { brandsModule } from "./brands";
import { contentModule } from "./content";
import { engagementModule } from "./core/engagement";
import { listeningModule } from "./core/listening";
import { strategiesModule } from "./core/strategies";
import { postsModule } from "./posts";
import { publishingModule } from "./publishing";
import { monitoringModule } from "./monitoring";
import { settingsModule } from "./settings";
import { socialAccountsModule } from "./social-accounts";

/**
 * Product modules mounted by `routes/index.ts`.
 *
 * Order here is also the order the dashboard uses for module discovery.
 * Add a module by creating its folder and appending it to this list.
 */
export const modules = [
  brandsModule,
  socialAccountsModule,
  contentModule,
  strategiesModule,
  postsModule,
  publishingModule,
  listeningModule,
  engagementModule,
  analyticsModule,
  agentModule,
  settingsModule,
  billingModule,
  monitoringModule,
];

export type { AlyphModule } from "./module.types";
