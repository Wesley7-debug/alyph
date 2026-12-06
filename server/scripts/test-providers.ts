#!/usr/bin/env node
/**
 * Provider registration smoke test.
 *
 * This does not call X or Bluesky and does not publish anything. It verifies
 * that the app's provider registration side effect exposes a publisher for each
 * platform the composer will offer.
 */
import { PLATFORMS } from "@alyph/shared";
import "../src/integrations/social-platforms/providers/register";
import {
  getSocialProvider,
  listRegisteredPlatforms,
} from "../src/integrations/social-platforms/platform.registry";

const expected = ["x", "bluesky"] as const;
const registered = listRegisteredPlatforms();
const failures: string[] = [];

for (const platform of expected) {
  const provider = getSocialProvider(platform);

  if (!provider) {
    failures.push(`${platform}: no provider registered`);
    continue;
  }

  if (provider.platform !== platform) {
    failures.push(
      `${platform}: provider reports platform "${provider.platform}"`,
    );
  }

  if (typeof provider.publish !== "function") {
    failures.push(`${platform}: publish() is missing`);
  }
}

for (const platform of registered) {
  if (!PLATFORMS.includes(platform)) {
    failures.push(`${platform}: registered platform is not in PLATFORMS`);
  }
}

if (failures.length > 0) {
  console.error("✖ Provider registration failed");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log("✔ Provider registration passed");
console.log(`  Registered: ${registered.join(", ")}`);
console.log("  No network calls or publishes were made.");
