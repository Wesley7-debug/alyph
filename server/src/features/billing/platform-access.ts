import type { Platform } from "@alyph/shared";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { getUserBillingPlan } from "./billing.service";
import { BILLING_PLANS } from "./billing.plans";

/**
 * X is the only platform with a paid API bill attached to normal use. Keep the
 * product rule in one place so OAuth, listening, observation and publishing
 * cannot drift apart: free and Monthly users can use Bluesky, while X requires
 * Pro. When billing is not configured the plan resolves to free, which means
 * only the configured complimentary Pro emails can use X.
 */
export async function isPlatformAllowedForPlan(
  userId: string,
  platform: Platform,
): Promise<boolean> {
  if (platform !== "x" || !env.X_PRO_ONLY) return true;
  return (await getUserBillingPlan(userId)) === "pro";
}

export async function assertPlatformAccess(
  userId: string,
  platform: Platform,
): Promise<void> {
  if (platform !== "x" || !env.X_PRO_ONLY) return;

  const plan = await getUserBillingPlan(userId);
  if (plan === "pro") return;

  throw new HttpError(
    402,
    `X is available on the Pro plan. Your current plan is ${BILLING_PLANS[plan].name}.`,
    "X_PRO_PLAN_REQUIRED",
    {
      platform,
      requiredPlan: "pro",
      currentPlan: plan,
    },
  );
}
