import { createApp } from "./app";
import { env } from "./env";
import { prisma } from "./lib/prisma";

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`\n  Alyph API listening on http://localhost:${env.PORT}`);
  console.log(`  Health check: http://localhost:${env.PORT}/api/health\n`);
});

async function shutdown(signal: string) {
  console.log(`\n${signal} received. Shutting down Alyph API...`);

  const forceExit = setTimeout(() => {
    console.error("Graceful shutdown timed out.");
    process.exit(1);
  }, 10_000);

  forceExit.unref();

  server.close(async () => {
    await prisma.$disconnect();
    clearTimeout(forceExit);
    process.exit(0);
  });
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
