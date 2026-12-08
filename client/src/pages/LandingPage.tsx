import { useAuthStore } from "../store/authStore";
import { LandingAutonomy } from "./landing/LandingAutonomy";
import {
  LandingCallToAction,
  LandingFooter,
} from "./landing/LandingClosing";
import { LandingCoreFeatures } from "./landing/LandingCoreFeatures";
import { LandingFeatureGrid } from "./landing/LandingFeatureGrid";
import { LandingHeader } from "./landing/LandingHeader";
import { LandingHero } from "./landing/LandingHero";
import { LandingPlatformStrip } from "./landing/LandingPlatformStrip";

export function LandingPage() {
  const user = useAuthStore((state) => state.user);

  return (
    <div
      id="top"
      className="min-h-screen overflow-x-hidden bg-cream-50 text-ink-950"
    >
      <LandingHeader signedIn={Boolean(user)} />
      <main>
        <LandingHero />
        <LandingPlatformStrip />
        <LandingCoreFeatures />
        <LandingAutonomy />
        <LandingFeatureGrid />
        <LandingCallToAction />
      </main>
      <LandingFooter />
    </div>
  );
}
