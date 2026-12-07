import { webhooks } from "@polar-sh/sdk/2026-10";
import type { Prisma } from "@prisma/client";
import type { BillingPlan } from "./billing.plans";
import { BILLING_PLANS, isPaidSubscription } from "./billing.plans";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { prisma } from "../../infrastructure/database/prisma";

const polarApi = env.POLAR_SERVER === "production"
  ? "https://api.polar.sh/v1"
  : "https://sandbox-api.polar.sh/v1";

function planProductId(plan: BillingPlan): string | null {
  if (plan === "monthly") return env.POLAR_MONTHLY_PRODUCT_ID;
  if (plan === "pro") return env.POLAR_PRO_PRODUCT_ID;
  return null;
}

/**
 * Billing is paused for the current test phase: without Polar credentials
 * there is no plan to enforce and the billing tables may not exist yet. Every
 * path that creates posts, keywords or accounts must keep working, so the
 * limit checks below return without touching the database until billing is
 * configured.
 */
function billingConfigured(): boolean {
  return Boolean(
    env.POLAR_ACCESS_TOKEN &&
      env.POLAR_MONTHLY_PRODUCT_ID &&
      env.POLAR_PRO_PRODUCT_ID,
  );
}

interface ComplimentaryAccess {
  plan: BillingPlan;
  until: Date | null;
}

/**
 * Resolves the env allowlist for a verified email. This deliberately runs
 * before the Polar checks: a complimentary tester should keep full access even
 * while checkout is not configured, and should stop getting it automatically
 * once FREE_ACCESS_UNTIL has passed.
 */
function complimentaryAccessForEmail(
  email: string,
): ComplimentaryAccess | null {
  if (env.FREE_ACCESS_EMAILS.length === 0) return null;

  const normalized = email.trim().toLowerCase();

  if (!env.FREE_ACCESS_EMAILS.includes(normalized)) return null;

  if (
    env.FREE_ACCESS_UNTIL &&
    env.FREE_ACCESS_UNTIL.getTime() <= Date.now()
  ) {
    return null;
  }

  return {
    plan: env.FREE_ACCESS_PLAN,
    until: env.FREE_ACCESS_UNTIL,
  };
}

async function getComplimentaryAccess(
  userId: string,
): Promise<ComplimentaryAccess | null> {
  if (env.FREE_ACCESS_EMAILS.length === 0) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  return user ? complimentaryAccessForEmail(user.email) : null;
}

function billingComingSoon(): never {
  throw new HttpError(503, "Billing is coming soon.", "BILLING_COMING_SOON");
}

function requirePolar(): string {
  if (!env.POLAR_ACCESS_TOKEN) {
    throw new HttpError(503, "Billing is not configured yet.", "BILLING_NOT_CONFIGURED");
  }
  return env.POLAR_ACCESS_TOKEN;
}

async function polarRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${polarApi}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${requirePolar()}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    throw new HttpError(502, "Polar could not complete the billing request. Please try again.", "POLAR_REQUEST_FAILED", { status: response.status });
  }
  return await response.json() as T;
}

async function audit(userId: string, action: string, resourceId?: string | null, details: Record<string, unknown> = {}) {
  await prisma.billingAuditEvent.create({
    data: { userId, source: "app", action, resourceId: resourceId ?? undefined, details: details as Prisma.InputJsonValue },
  });
}

export async function getBillingOverview(userId: string) {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true },
  });
  const complimentary = user
    ? complimentaryAccessForEmail(user.email)
    : null;

  if (complimentary) {
    const [postCount, keywordCount, socialAccountCount] =
      await Promise.all([
        prisma.post.count({
          where: { userId, createdAt: { gte: monthStart } },
        }),
        prisma.listeningKeyword.count({ where: { userId } }),
        prisma.socialAccount.count({ where: { userId } }),
      ]);
    // The billing tables may not exist until the Polar migration is deployed,
    // so a complimentary test must not depend on them.
    const activity = billingConfigured()
      ? await prisma.billingAuditEvent.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          take: 15,
        })
      : [];
    const plan = complimentary.plan;
    const limits = BILLING_PLANS[plan].limits;

    return {
      plan,
      planName: BILLING_PLANS[plan].name,
      status: "complimentary",
      interval: "month",
      currentPeriodEnd: complimentary.until?.toISOString() ?? null,
      cancelAtPeriodEnd: false,
      hasCustomer: false,
      complimentaryAccess: true,
      complimentaryUntil: complimentary.until?.toISOString() ?? null,
      usage: {
        postsThisMonth: postCount,
        listeningKeywords: keywordCount,
        socialAccounts: socialAccountCount,
        limits,
      },
      activity: activity.map((event) => ({
        action: event.action,
        createdAt: event.createdAt.toISOString(),
        details: event.details,
      })),
      configured: billingConfigured(),
      email: user?.email ?? null,
    };
  }

  if (!billingConfigured()) billingComingSoon();

  const [subscription, postCount, keywordCount, socialAccountCount] =
    await Promise.all([
      prisma.billingSubscription.findUnique({ where: { userId } }),
      prisma.post.count({
        where: { userId, createdAt: { gte: monthStart } },
      }),
      prisma.listeningKeyword.count({ where: { userId } }),
      prisma.socialAccount.count({ where: { userId } }),
    ]);
  const live =
    subscription &&
    isPaidSubscription(
      subscription.status,
      subscription.currentPeriodEnd,
      subscription.endedAt,
    );
  const plan: BillingPlan =
    live &&
    (subscription.plan === "monthly" || subscription.plan === "pro")
      ? subscription.plan
      : "free";
  const limits = BILLING_PLANS[plan].limits;
  const activity = await prisma.billingAuditEvent.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 15,
  });
  return {
    plan: plan,
    planName: BILLING_PLANS[plan].name,
    status: live ? subscription!.status : "free",
    interval: subscription?.recurringInterval ?? null,
    currentPeriodEnd: subscription?.currentPeriodEnd?.toISOString() ?? null,
    cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
    hasCustomer: Boolean(subscription?.polarCustomerId),
    complimentaryAccess: false,
    complimentaryUntil: null,
    usage: {
      postsThisMonth: postCount,
      listeningKeywords: keywordCount,
      socialAccounts: socialAccountCount,
      limits,
    },
    activity: activity.map((event) => ({
      action: event.action,
      createdAt: event.createdAt.toISOString(),
      details: event.details,
    })),
    configured: Boolean(
      env.POLAR_ACCESS_TOKEN &&
        env.POLAR_MONTHLY_PRODUCT_ID &&
        env.POLAR_PRO_PRODUCT_ID &&
        env.POLAR_WEBHOOK_SECRET,
    ),
    email: user?.email ?? null,
  };
}

export async function getUserBillingPlan(userId: string): Promise<BillingPlan> {
  const complimentary = await getComplimentaryAccess(userId);

  if (complimentary) return complimentary.plan;

  if (!billingConfigured()) return "free";

  const subscription = await prisma.billingSubscription.findUnique({ where: { userId } });
  if (!subscription || !isPaidSubscription(subscription.status, subscription.currentPeriodEnd, subscription.endedAt)) return "free";
  return subscription.plan === "monthly" || subscription.plan === "pro" ? subscription.plan : "free";
}

export async function assertBillingLimit(userId: string, resource: "posts" | "keywords" | "socialAccounts", currentCount: number) {
  const complimentary = await getComplimentaryAccess(userId);

  // Complimentary testers get the plan's full allowance without a Polar row.
  if (complimentary) return;

  if (!billingConfigured()) return;
  const plan = await getUserBillingPlan(userId);
  const limits = BILLING_PLANS[plan].limits;
  const max = resource === "posts" ? limits.postsPerMonth : resource === "keywords" ? limits.listeningKeywords : limits.socialAccounts;
  if (currentCount < max) return;
  const label = resource === "posts" ? "posts this month" : resource === "keywords" ? "listening keywords" : "connected social accounts";
  throw new HttpError(402, `Your ${BILLING_PLANS[plan].name} plan includes ${max} ${label}. Upgrade to continue.`, "BILLING_LIMIT_REACHED", { resource, current: currentCount, limit: max, plan });
}

export async function createCheckout(userId: string, plan: BillingPlan, idempotencyKey: string) {
  const complimentary = await getComplimentaryAccess(userId);

  if (complimentary) {
    throw new HttpError(
      409,
      complimentary.until
        ? `You already have complimentary ${BILLING_PLANS[complimentary.plan].name} access until ${complimentary.until.toISOString().slice(0, 10)}.`
        : `You already have complimentary ${BILLING_PLANS[complimentary.plan].name} access.`,
      "COMPLIMENTARY_ACCESS_ACTIVE",
    );
  }

  if (!billingConfigured()) billingComingSoon();
  if (plan === "free") throw new HttpError(400, "Choose a paid plan to open checkout.", "INVALID_BILLING_PLAN");
  const existingSubscription = await prisma.billingSubscription.findUnique({ where: { userId } });
  if (existingSubscription && isPaidSubscription(existingSubscription.status, existingSubscription.currentPeriodEnd, existingSubscription.endedAt)) {
    throw new HttpError(409, "You already have an active subscription. Use Manage subscription to change or cancel it.", "SUBSCRIPTION_ALREADY_ACTIVE");
  }
  const productId = planProductId(plan);
  if (!productId) throw new HttpError(503, "This plan is not configured in Polar yet.", "BILLING_PLAN_NOT_CONFIGURED");
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true } });
  if (!user) throw new HttpError(404, "Account not found.", "USER_NOT_FOUND");

  let attempt;
  try {
    attempt = await prisma.billingCheckoutAttempt.create({ data: { userId, plan, idempotencyKey } });
  } catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === "P2002")) throw error;
    attempt = await prisma.billingCheckoutAttempt.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey } } });
    if (!attempt) throw error;
    if (attempt.checkoutUrl) return { url: attempt.checkoutUrl };
    if (attempt.plan !== plan) throw new HttpError(409, "This idempotency key was already used for a different plan.", "IDEMPOTENCY_KEY_REUSED");
  }

  const now = new Date();
  const lease = await prisma.billingCheckoutAttempt.updateMany({
    where: { id: attempt.id, checkoutUrl: null, OR: [{ lockedAt: null }, { lockedAt: { lt: new Date(now.getTime() - 60_000) } }] },
    data: { lockedAt: now },
  });
  if (lease.count === 0) {
    const existing = await prisma.billingCheckoutAttempt.findUnique({ where: { id: attempt.id }, select: { checkoutUrl: true } });
    if (existing?.checkoutUrl) return { url: existing.checkoutUrl };
    throw new HttpError(409, "This checkout request is already being prepared. Try again shortly.", "CHECKOUT_IN_PROGRESS");
  }

  try {
    const origin = env.WEB_ORIGIN.split(",")[0]!.replace(/\/$/, "");
    const openCheckouts = await polarRequest<{ items?: Array<{ id: string; url: string; metadata?: Record<string, unknown> | null }> }>(`/checkouts/?external_customer_id=${encodeURIComponent(userId)}&status=open&limit=100`, { method: "GET" });
    const recovered = openCheckouts.items?.find((checkout) => checkout.metadata?.alyph_checkout_attempt_id === attempt.id);
    const result = recovered ?? await polarRequest<{ id: string; url: string }>("/checkouts/", {
      method: "POST",
      body: JSON.stringify({
        products: [productId],
        customer_external_id: userId,
        customer_email: user.email,
        customer_name: user.name,
        metadata: { alyph_user_id: userId, alyph_plan: plan, alyph_checkout_attempt_id: attempt.id },
        success_url: `${origin}/dashboard/settings?section=billing&billing=success&checkout_id={CHECKOUT_ID}`,
        return_url: `${origin}/dashboard/settings?section=billing&billing=cancelled`,
      }),
    });
    const saved = await prisma.billingCheckoutAttempt.updateMany({
      where: { id: attempt.id, checkoutUrl: null },
      data: { checkoutId: result.id, checkoutUrl: result.url },
    });
    if (saved.count === 1) await audit(userId, "checkout.created", result.id, { plan });
    const persisted = await prisma.billingCheckoutAttempt.findUnique({ where: { id: attempt.id }, select: { checkoutUrl: true } });
    return { url: persisted?.checkoutUrl ?? result.url };
  } catch (error) {
    await prisma.billingCheckoutAttempt.updateMany({ where: { id: attempt.id, lockedAt: now, checkoutUrl: null }, data: { lockedAt: null } });
    throw error;
  }
}

export async function createCustomerPortal(userId: string) {
  if (!billingConfigured()) billingComingSoon();
  const billing = await prisma.billingSubscription.findUnique({ where: { userId }, select: { polarCustomerId: true } });
  if (!billing?.polarCustomerId) throw new HttpError(400, "There is no Polar billing profile to manage yet.", "BILLING_CUSTOMER_NOT_FOUND");
  const session = await polarRequest<{ customer_portal_url: string }>("/customer-sessions/", {
    method: "POST",
    body: JSON.stringify({ customer_id: billing.polarCustomerId, return_url: `${env.WEB_ORIGIN.split(",")[0]}/dashboard/settings?section=billing` }),
  });
  await audit(userId, "portal.opened");
  return { url: session.customer_portal_url };
}

type PolarRecord = Record<string, unknown>;
function record(value: unknown): PolarRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as PolarRecord : null;
}
function stringValue(value: unknown): string | null { return typeof value === "string" ? value : null; }
function dateValue(value: unknown): Date | null { if (typeof value !== "string") return null; const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; }

export async function processPolarWebhook(body: Buffer, headers: Record<string, string | string[] | undefined>) {
  if (!env.POLAR_WEBHOOK_SECRET) throw new HttpError(503, "Billing webhook is not configured.", "BILLING_WEBHOOK_NOT_CONFIGURED");
  const signatureHeaders = {
    "webhook-id": String(headers["webhook-id"] ?? ""),
    "webhook-timestamp": String(headers["webhook-timestamp"] ?? ""),
    "webhook-signature": String(headers["webhook-signature"] ?? ""),
  };
  const event = await webhooks.validateEvent(body, signatureHeaders, env.POLAR_WEBHOOK_SECRET);
  const eventId = signatureHeaders["webhook-id"];
  const eventData = record(event.data) ?? {};
  const metadata = record(eventData.metadata) ?? {};
  const customer = record(eventData.customer) ?? {};
  const product = record(eventData.product) ?? {};
  const userId = stringValue(metadata.alyph_user_id) ?? stringValue(customer.external_id);
  const polarSubscriptionId = stringValue(eventData.id);
  const polarCustomerId = stringValue(eventData.customer_id) ?? stringValue(customer.id);
  const productId = stringValue(eventData.product_id) ?? stringValue(product.id);
  const plan: BillingPlan | null = productId === env.POLAR_MONTHLY_PRODUCT_ID ? "monthly" : productId === env.POLAR_PRO_PRODUCT_ID ? "pro" : null;
  const status = stringValue(eventData.status) ?? event.type.replace("subscription.", "");
  const periodStart = dateValue(eventData.current_period_start);
  const periodEnd = dateValue(eventData.current_period_end) ?? dateValue(eventData.ends_at);
  const endedAt = dateValue(eventData.ended_at);
  const polarModifiedAt = dateValue(eventData.modified_at);
  const currentUser = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }) : null;
  const resolvedUserId = currentUser?.id ?? (polarCustomerId ? (await prisma.billingSubscription.findFirst({ where: { polarCustomerId }, select: { userId: true } }))?.userId : null);
  const subscriptionEvent = event.type.startsWith("subscription.");

  try {
    await prisma.$transaction(async (tx) => {
      await tx.polarWebhookEvent.create({ data: { id: eventId, type: event.type, userId: resolvedUserId } });
      if (subscriptionEvent && resolvedUserId && polarSubscriptionId) {
        const previous = await tx.billingSubscription.findUnique({ where: { userId: resolvedUserId }, select: { polarModifiedAt: true } });
        const isNewer = !previous?.polarModifiedAt || !polarModifiedAt || polarModifiedAt >= previous.polarModifiedAt;
        if (isNewer) {
          const finalPlan = plan ?? "free";
          const remainsPaid = isPaidSubscription(status, periodEnd, endedAt);
          await tx.billingSubscription.upsert({
            where: { userId: resolvedUserId },
            create: {
              userId: resolvedUserId,
              polarCustomerId,
              polarSubscriptionId,
              polarProductId: productId,
              polarModifiedAt,
              plan: remainsPaid ? finalPlan : "free",
              status,
              recurringInterval: stringValue(eventData.recurring_interval),
              currentPeriodStart: periodStart,
              currentPeriodEnd: periodEnd,
              endedAt,
              cancelAtPeriodEnd: eventData.cancel_at_period_end === true,
            },
            update: {
              polarCustomerId: polarCustomerId ?? undefined,
              polarSubscriptionId,
              polarProductId: productId,
              polarModifiedAt,
              plan: remainsPaid ? finalPlan : "free",
              status,
              recurringInterval: stringValue(eventData.recurring_interval),
              currentPeriodStart: periodStart,
              currentPeriodEnd: periodEnd,
              endedAt,
              cancelAtPeriodEnd: eventData.cancel_at_period_end === true,
            },
          });
        }
      }
      await tx.billingAuditEvent.create({
        data: {
          userId: resolvedUserId,
          source: "polar",
          action: event.type,
          resourceId: polarSubscriptionId ?? polarCustomerId ?? eventId,
          details: { plan, status, productId, cancelAtPeriodEnd: eventData.cancel_at_period_end === true },
        },
      });
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      if (await prisma.polarWebhookEvent.findUnique({ where: { id: eventId }, select: { id: true } })) return { received: true, duplicate: true };
    }
    throw error;
  }
  return { received: true, duplicate: false };
}
