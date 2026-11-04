import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/http-error";
import { isUniqueConstraintError } from "../lib/prisma-errors";
import { prisma } from "../lib/prisma";
import { toTemplate } from "../lib/serializers";
import { requireAuth } from "../middleware/auth";
import { requireBusiness } from "../middleware/business";

const router = Router();

router.use(requireAuth, requireBusiness);

const createTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(
      /^[a-z0-9_]+$/,
      "Use lowercase letters, numbers and underscores",
    ),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
  language: z.string().trim().min(2).max(10),
  body: z
    .string()
    .trim()
    .min(1, "Add the message body")
    .max(1024, "Template bodies are limited to 1024 characters"),
});

router.get("/", async (req, res) => {
  const templates = await prisma.template.findMany({
    where: { businessId: req.business!.id },
    orderBy: { createdAt: "desc" },
  });

  res.json({ templates: templates.map(toTemplate) });
});

router.post("/", async (req, res) => {
  const data = createTemplateSchema.parse(req.body);

  try {
    const template = await prisma.template.create({
      data: {
        businessId: req.business!.id,
        name: data.name,
        category: data.category,
        language: data.language,
        body: data.body,
        status: "DRAFT",
      },
    });

    res.status(201).json({ template: toTemplate(template) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(
        409,
        "A template with that name and language already exists",
        "TEMPLATE_EXISTS",
      );
    }
    throw error;
  }
});

router.delete("/:templateId", async (req, res) => {
  const template = await prisma.template.findFirst({
    where: {
      id: req.params.templateId,
      businessId: req.business!.id,
    },
    select: { id: true },
  });

  if (!template) {
    throw new HttpError(404, "Template not found", "TEMPLATE_NOT_FOUND");
  }

  await prisma.template.delete({ where: { id: template.id } });
  res.status(204).end();
});

export { router as templateRouter };
