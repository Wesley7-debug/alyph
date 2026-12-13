import { createHash, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { env } from "../../config/env";
import { HttpError } from "../../infrastructure/errors/http-error";
import { logger } from "../../infrastructure/logging/logger";
import {
  recordKeepAlivePing,
  runWorkerHealthCheck,
} from "../monitoring/monitoring.service";
import { recoverStalledWorkers } from "../../workers/worker-recovery";

const log = logger.child({ module: "health" });

function readKeepAliveToken(req: Request): string | null {
  const header = req.get("x-keep-alive-token")?.trim();
  if (header) return header;

  const authorization = req.headers.authorization;
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice("Bearer ".length).trim() || null;
  }

  return null;
}

function tokensMatch(provided: string, expected: string): boolean {
  const providedBytes = Buffer.from(provided);
  const expectedBytes = Buffer.from(expected);

  if (providedBytes.length !== expectedBytes.length) return false;

  return timingSafeEqual(providedBytes, expectedBytes);
}

function hashIp(value: string | undefined): string | null {
  if (!value) return null;

  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

export const getHealth: RequestHandler = (_req, res) => {
  res.json({
    status: "ok",
    service: "alyph-api",
    timestamp: new Date().toISOString(),
  });
};

/**
 * External scheduler endpoint. It returns a deliberately tiny body before any
 * database work so cron providers with strict response-size limits never
 * disable the job. The ping record and worker verification happen afterwards,
 * off the request path.
 */
export const getKeepAlive: RequestHandler = (req, res) => {
  if (!env.KEEP_ALIVE_TOKEN) {
    throw new HttpError(
      503,
      "Keep-alive is not configured on this deployment.",
      "KEEP_ALIVE_NOT_CONFIGURED",
    );
  }

  const provided = readKeepAliveToken(req);

  if (!provided || !tokensMatch(provided, env.KEEP_ALIVE_TOKEN)) {
    throw new HttpError(
      401,
      "Invalid keep-alive token.",
      "INVALID_KEEP_ALIVE_TOKEN",
    );
  }

  const startedAt = Date.now();
  const userAgent = req.get("user-agent") ?? null;
  const ipHash = hashIp(req.ip ?? req.socket.remoteAddress);

  res.setHeader("Cache-Control", "no-store");
  res.status(200).type("text/plain").send("ok");

  setImmediate(() => {
    void recordAndVerifyKeepAlive({
      startedAt,
      userAgent,
      ipHash,
    });
  });
};

async function recordAndVerifyKeepAlive(input: {
  startedAt: number;
  userAgent: string | null;
  ipHash: string | null;
}): Promise<void> {
  try {
    const ping = await recordKeepAlivePing({
      source: "external",
      responseMs: Date.now() - input.startedAt,
      userAgent: input.userAgent,
      ipHash: input.ipHash,
    });
    await verifyKeepAliveWorkers(ping.id);
  } catch (error) {
    log.warn("Keep-alive ping could not be recorded", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Runs after the ping response: verify durable worker heartbeats and restart
 * the in-process loops only when one is provably stalled. A verification that
 * cannot complete (usually a database problem) never triggers a restart.
 */
async function verifyKeepAliveWorkers(pingId: string): Promise<void> {
  try {
    const check = await runWorkerHealthCheck({
      source: "keep-alive",
      pingId,
    });

    if (check.error) {
      log.warn("Skipping worker recovery because verification failed", {
        pingId,
        error: check.error,
      });
      return;
    }

    log.info("Keep-alive worker verification completed", {
      pingId,
      status: check.status,
    });

    await recoverStalledWorkers("keep-alive");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (message.startsWith("WORKER_RESTART_TIMEOUT")) {
      log.error(
        "Worker restart timed out; exiting so Render can restart the service",
        { pingId, error: message },
      );
      process.exit(1);
    }

    log.error("Keep-alive worker verification failed", { pingId, error: message });
  }
}
