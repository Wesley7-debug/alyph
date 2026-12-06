import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./infrastructure/logging/logger";
import { prisma } from "./infrastructure/database/prisma";
import { prismaErrorHint } from "./infrastructure/database/prisma-errors";
import { startWorkers, stopWorkers } from "./workers";

const app = createApp();

function databaseTarget(): string {
  try {
    const url = new URL(env.DATABASE_URL);
    const database = url.pathname.replace(/^\//, "");
    return `${url.hostname}/${database}`;
  } catch {
    return "configured database";
  }
}

async function checkDatabase(): Promise<void> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    logger.info("Database connection ready", { database: databaseTarget() });
  } catch (error) {
    logger.error("Database connection check failed", {
      database: databaseTarget(),
      hint: prismaErrorHint(error),
      error,
    });
  }
}

void checkDatabase();
startWorkers();

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info("Alyph API listening", {
    url: `http://${env.HOST}:${env.PORT}`,
    environment: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
  });
});

server.on("error", (error) => {
  logger.error("Alyph API server error", {
    port: env.PORT,
    host: env.HOST,
    error,
  });
  process.exit(1);
});

async function shutdown(signal: string) {
  logger.info("Shutting down Alyph API", { signal });

  const forceExit = setTimeout(() => {
    logger.error("Graceful shutdown timed out");
    process.exit(1);
  }, 10_000);

  forceExit.unref();

  await stopWorkers();

  server.close(async () => {
    await prisma.$disconnect();
    clearTimeout(forceExit);
    logger.info("Alyph API stopped");
    process.exit(0);
  });
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", { error: reason });
  process.exit(1);
});

process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", { error });
  // Continuing after an uncaught exception can leave auth and persistence
  // state inconsistent. Let the development watcher restart the process too.
  process.exit(1);
});
