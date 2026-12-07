export type BillingPlan = "free" | "monthly" | "pro";

export const BILLING_PLANS = {
  free: {
    id: "free" as const,
    name: "Free",
    price: 0,
    interval: null,
    limits: { postsPerMonth: 10, listeningKeywords: 3, socialAccounts: 1 },
  },
  monthly: {
    id: "monthly" as const,
    name: "Monthly",
    price: 5,
    interval: "month",
    limits: { postsPerMonth: 100, listeningKeywords: 40, socialAccounts: 3 },
  },
  pro: {
    id: "pro" as const,
    name: "Pro",
    price: 19,
    interval: "month",
    limits: { postsPerMonth: 500, listeningKeywords: 100, socialAccounts: 5 },
  },
} as const;

export function isPaidSubscription(
  status: string,
  periodEnd: Date | null,
  endedAt: Date | null = null,
): boolean {
  if (status === "active" || status === "trialing") return true;
  return (
    status === "canceled" &&
    endedAt === null &&
    periodEnd !== null &&
    periodEnd > new Date()
  );
}
