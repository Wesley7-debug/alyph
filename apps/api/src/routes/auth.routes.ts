import type {
  Business,
  Membership,
  User,
} from "@prisma/client";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import type { AuthResponse } from "@alyph/shared";
import { env } from "../env";
import {
  clearAuthCookie,
  setAuthCookie,
} from "../lib/cookie";
import { HttpError } from "../lib/http-error";
import { signAuthToken } from "../lib/jwt";
import { hashPassword, verifyPassword } from "../lib/password";
import { prisma } from "../lib/prisma";
import {
  toAuthUser,
  toBusinessSummary,
} from "../lib/serializers";
import { uniqueBusinessSlug } from "../lib/slug";
import { requireAuth } from "../middleware/auth";

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      message: "Too many attempts. Please try again in a few minutes.",
      code: "RATE_LIMITED",
    },
  },
});

const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address")
  .transform((value) => value.toLowerCase());

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(128, "That password is too long"),
  businessName: z
    .string()
    .trim()
    .min(2, "Enter your business name")
    .max(80),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password"),
});

type UserWithMemberships = User & {
  memberships: Array<Membership & { business: Business }>;
};

function authResponse(user: UserWithMemberships): AuthResponse {
  return {
    user: toAuthUser(user),
    businesses: user.memberships.map(toBusinessSummary),
  };
}

const membershipsInclude = {
  memberships: {
    include: { business: true },
    orderBy: { createdAt: "asc" as const },
  },
};

router.post("/register", authLimiter, async (req, res) => {
  const data = registerSchema.parse(req.body);

  const existing = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });

  if (existing) {
    throw new HttpError(
      409,
      "An account with that email already exists",
      "EMAIL_TAKEN",
    );
  }

  const passwordHash = await hashPassword(data.password);
  const slug = await uniqueBusinessSlug(data.businessName);

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      passwordHash,
      memberships: {
        create: {
          role: "OWNER",
          business: {
            create: {
              name: data.businessName,
              slug,
              whatsappAccount: {
                create: {
                  status: "DEMO",
                  verifyToken: env.WHATSAPP_VERIFY_TOKEN,
                },
              },
            },
          },
        },
      },
    },
    include: membershipsInclude,
  });

  setAuthCookie(res, signAuthToken(user.id));
  res.status(201).json(authResponse(user));
});

router.post("/login", authLimiter, async (req, res) => {
  const data = loginSchema.parse(req.body);

  const user = await prisma.user.findUnique({
    where: { email: data.email },
    include: membershipsInclude,
  });

  const valid =
    user !== null &&
    (await verifyPassword(data.password, user.passwordHash));

  if (!user || !valid) {
    throw new HttpError(
      401,
      "Incorrect email or password",
      "INVALID_CREDENTIALS",
    );
  }

  setAuthCookie(res, signAuthToken(user.id));
  res.json(authResponse(user));
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: membershipsInclude,
  });

  if (!user) {
    throw new HttpError(
      401,
      "Your session is no longer valid. Please sign in again.",
      "UNAUTHENTICATED",
    );
  }

  res.json(authResponse(user));
});

router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

export { router as authRouter };
