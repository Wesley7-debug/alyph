import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error";
import { normalizeWaId } from "../lib/phone";
import { isUniqueConstraintError } from "../lib/prisma-errors";
import { prisma } from "../lib/prisma";
import { toContact } from "../lib/serializers";
import { requireAuth } from "../middleware/auth";
import { requireBusiness } from "../middleware/business";

const router = Router();

router.use(requireAuth, requireBusiness);

const optionalEmail = z
  .union([z.string().trim().email(), z.literal("")])
  .optional();

const contactFields = {
  name: z.string().trim().min(1, "Enter a name").max(120),
  waId: z.string().trim().min(1, "Enter a phone number"),
  email: optionalEmail,
  company: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
};

const createContactSchema = z.object(contactFields);
const updateContactSchema = z.object({
  ...contactFields,
  name: contactFields.name.optional(),
  waId: contactFields.waId.optional(),
});

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

function clean(value: string | undefined): string | null {
  return value && value.trim() ? value.trim() : null;
}

router.get("/", async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  const businessId = req.business!.id;

  const where: Prisma.ContactWhereInput = { businessId };

  if (query.search) {
    where.OR = [
      { name: { contains: query.search } },
      { waId: { contains: query.search } },
      { company: { contains: query.search } },
      { email: { contains: query.search } },
    ];
  }

  const contacts = await prisma.contact.findMany({
    where,
    orderBy: { name: "asc" },
    take: query.limit,
  });

  res.json({ contacts: contacts.map(toContact) });
});

router.post("/", async (req, res) => {
  const data = createContactSchema.parse(req.body);
  const businessId = req.business!.id;

  try {
    const contact = await prisma.contact.create({
      data: {
        businessId,
        waId: normalizeWaId(data.waId),
        name: data.name,
        email: clean(data.email),
        company: clean(data.company),
        notes: clean(data.notes),
      },
    });

    res.status(201).json({ contact: toContact(contact) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        "A contact with that WhatsApp number already exists",
        "CONTACT_EXISTS",
      );
    }
    throw error;
  }
});

router.get("/:contactId", async (req, res) => {
  const contact = await prisma.contact.findFirst({
    where: {
      id: req.params.contactId,
      businessId: req.business!.id,
    },
  });

  if (!contact) {
    throw new HttpError(404, "Contact not found", "CONTACT_NOT_FOUND");
  }

  res.json({ contact: toContact(contact) });
});

router.patch("/:contactId", async (req, res) => {
  const data = updateContactSchema.parse(req.body);

  const contact = await prisma.contact.findFirst({
    where: {
      id: req.params.contactId,
      businessId: req.business!.id,
    },
  });

  if (!contact) {
    throw new HttpError(404, "Contact not found", "CONTACT_NOT_FOUND");
  }

  const update: {
    name?: string;
    waId?: string;
    email?: string | null;
    company?: string | null;
    notes?: string | null;
  } = {};

  if (data.name !== undefined) update.name = data.name;
  if (data.waId !== undefined) update.waId = normalizeWaId(data.waId);
  if (data.email !== undefined) update.email = clean(data.email);
  if (data.company !== undefined) update.company = clean(data.company);
  if (data.notes !== undefined) update.notes = clean(data.notes);

  if (Object.keys(update).length === 0) {
    throw new HttpError(400, "There is nothing to update", "EMPTY_UPDATE");
  }

  try {
    const updated = await prisma.contact.update({
      where: { id: contact.id },
      data: update,
    });

    res.json({ contact: toContact(updated) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        "A contact with that WhatsApp number already exists",
        "CONTACT_EXISTS",
      );
    }
    throw error;
  }
});

router.delete("/:contactId", async (req, res) => {
  const contact = await prisma.contact.findFirst({
    where: {
      id: req.params.contactId,
      businessId: req.business!.id,
    },
    select: { id: true },
  });

  if (!contact) {
    throw new HttpError(404, "Contact not found", "CONTACT_NOT_FOUND");
  }

  await prisma.contact.delete({ where: { id: contact.id } });
  res.status(204).end();
});

export { router as contactRouter };
