import { createHash, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import type { KeepAlivePingResponse } from "@alyph/shared";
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
 * External scheduler endpoint. It stays deliberately small: one insert and a
 * response. Worker verification runs immediately afterwards, off the request
 * path, so a slow database cannot make the keep-alive request time out.
 */
export const getKeepAlive: RequestHandler = async (req, res) => {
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
  const ping = await recordKeepAlivePing({
    source: "external",
    responseMs: Date.now() - startedAt,
    userAgent: req.get("user-agent") ?? null,
    ipHash: hashIp(req.ip ?? req.socket.remoteAddress),
  });

  const body: KeepAlivePingResponse = {
    status: "ok",
    service: "alyph-api",
    timestamp: ping.receivedAt.toISOString(),
    pingId: ping.id,
    uptimeSeconds: Math.round(process.uptime()),
  };

  res.setHeader("Cache-Control", "no-store");
  res.json(body);

  setImmediate(() => {
    void verifyKeepAliveWorkers(ping.id);
  });
};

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
