import { Router } from "express";
import type { AlyphModule } from "./module.types";

type ModuleDefinition = Omit<AlyphModule, "router">;

/**
 * Creates the initial router for a planned module. It answers every request
 * with 501 so the client can distinguish "not built yet" from a missing route.
 *
 * Replace the placeholder router with the module's real routes as the feature
 * is implemented. Keep the module definition (key, name, description) stable:
 * the dashboard reads the same concepts from the shared contracts.
 */
export function createPlaceholderModule(
  definition: ModuleDefinition,
): AlyphModule {
  const router = Router();

  router.get("/", (_req, res) => {
    res.status(501).json({
      error: {
        message: `${definition.name} is not implemented yet.`,
        code: "MODULE_NOT_IMPLEMENTED",
      },
      module: {
        key: definition.key,
        name: definition.name,
        description: definition.description,
      },
    });
  });

  return { ...definition, router };
}
