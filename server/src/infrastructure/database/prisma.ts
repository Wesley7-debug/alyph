import { PrismaClient } from "@prisma/client";
import { env } from "../../config/env";
import { logger } from "../logging/logger";

const log = logger.child({ module: "prisma" });

const prismaClient = new PrismaClient({
  log: [
    { emit: "event", level: "warn" },
    { emit: "event", level: "error" },
  ],
});

const globalForPrisma = globalThis as unknown as {
  prisma?: typeof prismaClient;
};

export const prisma = globalForPrisma.prisma ?? prismaClient;

prisma.$on("warn", (event) => {
  log.warn("Prisma warning", {
    target: event.target,
    message: event.message,
  });
});

prisma.$on("error", (event) => {
  log.error("Prisma error", {
    target: event.target,
    message: event.message,
  });
});

if (!env.isProd) {
  globalForPrisma.prisma = prisma;
}
