import type { Role } from "@alyph/shared";
import { Router } from "express";
import { z } from "zod";
import { env } from "../env";
import { HttpError } from "../lib/http-error";
import { assertRole, getMembership } from "../lib/membership";
import { prisma } from "../lib/prisma";
import {
  toBusinessDetail,
  toBusinessSummary,
  toWhatsAppSummary,
} from "../lib/serializers";
import { uniqueBusinessSlug } from "../lib/slug";
import { requireAuth } from "../middleware/auth";

const router = Router();

const createBusinessSchema = z.object({
  name: z.string().trim().min(2, "Enter a business name").max(80),
  timezone: z.string().trim().min(1).max(64).default("UTC"),
});

const updateBusinessSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
});

const whatsappSchema = z.object({
  phoneNumberId: z.string().trim().max(64).optional(),
  wabaId: z.string().trim().max(64).optional(),
  displayName: z.string().trim().max(80).optional(),
  accessToken: z.string().trim().max(2048).optional(),
  verifyToken: z.string().trim().max(120).optional(),
});

router.use(requireAuth);

router.get("/", async (req, res) => {
  const memberships = await prisma.membership.findMany({
    where: { userId: req.user!.id },
    include: { business: true },
    orderBy: { createdAt: "asc" },
  });

  res.json({ businesses: memberships.map(toBusinessSummary) });
});

router.post("/", async (req, res) => {
  const data = createBusinessSchema.parse(req.body);
  const slug = await uniqueBusinessSlug(data.name);

  const business = await prisma.business.create({
    data: {
      name: data.name,
      slug,
      timezone: data.timezone,
      whatsappAccount: {
        create: {
          status: "DEMO",
          verifyToken: env.WHATSAPP_VERIFY_TOKEN,
        },
      },
      memberships: {
        create: {
          userId: req.user!.id,
          role: "OWNER",
        },
      },
    },
  });

  const membership = await prisma.membership.findUniqueOrThrow({
    where: {
      userId_businessId: {
        userId: req.user!.id,
        businessId: business.id,
      },
    },
    include: { business: true },
  });

  res.status(201).json({ business: toBusinessSummary(membership) });
});

router.get("/:businessId", async (req, res) => {
  const membership = await getMembership(
    req.user!.id,
    req.params.businessId,
  );

  if (!membership) {
    throw new HttpError(404, "Business not found", "BUSINESS_NOT_FOUND");
  }

  const business = await prisma.business.findUnique({
    where: { id: membership.businessId },
    include: {
      whatsappAccount: true,
      _count: {
        select: {
          contacts: true,
          conversations: true,
          templates: true,
        },
      },
    },
  });

  if (!business) {
    throw new HttpError(404, "Business not found", "BUSINESS_NOT_FOUND");
  }

  res.json({
    business: toBusinessDetail(business, membership.role as Role),
  });
});

router.patch("/:businessId", async (req, res) => {
  const data = updateBusinessSchema.parse(req.body);

  if (Object.keys(data).length === 0) {
    throw new HttpError(400, "There is nothing to update", "EMPTY_UPDATE");
  }

  const membership = await getMembership(
    req.user!.id,
    req.params.businessId,
  );

  if (!membership) {
    throw new HttpError(404, "Business not found", "BUSINESS_NOT_FOUND");
  }

  assertRole(membership, ["OWNER", "ADMIN"]);

  const business = await prisma.business.update({
    where: { id: membership.businessId },
    data,
  });

  res.json({
    business: toBusinessSummary({ ...membership, business }),
  });
});

router.put("/:businessId/whatsapp", async (req, res) => {
  const data = whatsappSchema.parse(req.body);

  const membership = await getMembership(
    req.user!.id,
    req.params.businessId,
  );

  if (!membership) {
    throw new HttpError(404, "Business not found", "BUSINESS_NOT_FOUND");
  }

  assertRole(membership, ["OWNER", "ADMIN"]);

  const existing = await prisma.whatsAppAccount.findUnique({
    where: { businessId: membership.businessId },
  });

  const accessToken = data.accessToken?.trim()
    ? data.accessToken.trim()
    : (existing?.accessToken ?? null);

  const phoneNumberId =
    data.phoneNumberId !== undefined
      ? data.phoneNumberId.trim() || null
      : (existing?.phoneNumberId ?? null);

  const wabaId =
    data.wabaId !== undefined
      ? data.wabaId.trim() || null
      : (existing?.wabaId ?? null);

  const displayName =
    data.displayName !== undefined
      ? data.displayName.trim() || null
      : (existing?.displayName ?? null);

  const verifyToken =
    data.verifyToken !== undefined
      ? data.verifyToken.trim() || null
      : (existing?.verifyToken ?? env.WHATSAPP_VERIFY_TOKEN);

  const status =
    phoneNumberId && accessToken
      ? "CONNECTED"
      : phoneNumberId || accessToken
        ? "DEMO"
        : "DISCONNECTED";

  const account = await prisma.whatsAppAccount.upsert({
    where: { businessId: membership.businessId },
    create: {
      businessId: membership.businessId,
      phoneNumberId,
      wabaId,
      displayName,
      accessToken,
      verifyToken,
      status,
    },
    update: {
      phoneNumberId,
      wabaId,
      displayName,
      accessToken,
      verifyToken,
      status,
    },
  });

  res.json({ whatsapp: toWhatsAppSummary(account) });
});

export { router as businessRouter };
