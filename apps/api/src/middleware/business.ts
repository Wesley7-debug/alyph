import type { RequestHandler } from "express";
import { HttpError } from "../lib/http-error";
import { getMembership } from "../lib/membership";
import { prisma } from "../lib/prisma";
import { toBusinessSummary } from "../lib/serializers";

/**
 * Resolves the active business from the X-Business-Id header (or a
 * ?businessId query parameter) and verifies that the current user is a member.
 */
export const requireBusiness: RequestHandler = async (req, _res, next) => {
  try {
    if (!req.user) {
      throw new HttpError(401, "Authentication required", "UNAUTHENTICATED");
    }

    const headerId = req.header("x-business-id");
    const queryId =
      typeof req.query.businessId === "string"
        ? req.query.businessId
        : undefined;
    const businessId = headerId ?? queryId;

    if (!businessId) {
      throw new HttpError(
        400,
        "Select a business before making this request",
        "BUSINESS_REQUIRED",
      );
    }

    const membership = await getMembership(req.user.id, businessId);

    if (!membership) {
      throw new HttpError(
        403,
        "You do not have access to this business",
        "FORBIDDEN",
      );
    }

    const business = await prisma.business.findUnique({
      where: { id: businessId },
    });

    if (!business) {
      throw new HttpError(404, "Business not found", "BUSINESS_NOT_FOUND");
    }

    req.business = toBusinessSummary({ ...membership, business });
    next();
  } catch (error) {
    next(error);
  }
};
