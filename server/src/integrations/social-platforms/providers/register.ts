import { registerSocialProvider } from "../platform.registry";
import { blueskyProvider } from "./bluesky";
import { xProvider } from "./x";

/**
 * Provider registration is an explicit startup side effect. Keeping it out of
 * the registry avoids a circular import between the registry and providers.
 */
registerSocialProvider(xProvider);
registerSocialProvider(blueskyProvider);
