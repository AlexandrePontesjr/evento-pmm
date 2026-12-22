import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { FileCampaignStore } from "../storage/campaignStore";
import { registerRoutes } from "../routes";
import {
  apiRequestLoggerMiddleware,
  createErrorHandlerMiddleware,
  requestIdMiddleware,
} from "./observability";
import { createGracefulShutdownHandler } from "./shutdown";

async function startTestApp(options: {
  healthCheck?: () => Promise<void>;
  mountExtraRoutes?: (app: express.Express) => void;
} = {}) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-pmm-obs-"));
  const store = new FileCampaignStore(tmpDir);
  const logs: Array<{ message: string; source?: string }> = [];
  const logger = (message: string, source?: string) => {
    logs.push({ message, source });
  };

  const app = express();
  app.use(requestIdMiddleware);
  app.use(apiRequestLoggerMiddleware(logger));
  app.use(express.json({ limit: "8mb" }));

  options.mountExtraRoutes?.(app);

  const httpServer = createServer(app);
  await registerRoutes(httpServer, app, {
    store,
    enableWebSocket: false,
    healthCheck: options.healthCheck,
    logger,
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    logs,
    store,
    close: async () => {
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      await fs.rm(tmpDir, { recursive: true, force: true });
    },
  };
}

describe("HTTP observability, standardized errors, /api/health, and shutdown", () => {
  it("attaches X-Request-Id, preserves valid client IDs, and replaces invalid IDs", async () => {
    const ctx = await startTestApp();
    try {
      const res1 = await fetch(`${ctx.baseUrl}/api/health`);
      assert.equal(res1.status, 200);
      const generatedId = res1.headers.get("x-request-id");
      assert.ok(generatedId && generatedId.length >= 8);

      const res2 = await fetch(`${ctx.baseUrl}/api/health`, {
        headers: { "X-Request-Id": "req-client_123.abc" },
      });
      assert.equal(res2.headers.get("x-request-id"), "req-client_123.abc");

      const res3 = await fetch(`${ctx.baseUrl}/api/health`, {
        headers: { "X-Request-Id": "bad id <script>" },
      });
      const safeId = res3.headers.get("x-request-id");
      assert.ok(safeId && safeId !== "bad id <script>");
    } finally {
      await ctx.close();
    }
  });

  it("returns unified { error: { code, message, requestId } } on 404, malformed JSON, and 500 without crashing", async () => {
    const ctx = await startTestApp({
      mountExtraRoutes: (app) => {
        app.get("/api/test-boom", () => {
          throw new Error("secret database path /var/lib/secret");
        });
        app.get("/api/test-ok", (_req, res) => {
          res.json({ ok: true });
        });
      },
    });

    try {
      const notFoundRes = await fetch(`${ctx.baseUrl}/api/campaigns/nao-existe`);
      assert.equal(notFoundRes.status, 404);
      const notFoundReqId = notFoundRes.headers.get("x-request-id");
      const notFoundBody = await notFoundRes.json();
      assert.equal(notFoundBody.error.code, "NOT_FOUND");
      assert.equal(notFoundBody.error.requestId, notFoundReqId);

      const badJsonRes = await fetch(`${ctx.baseUrl}/api/campaigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad-json",
      });
      assert.equal(badJsonRes.status, 400);
      const badJsonBody = await badJsonRes.json();
      assert.equal(badJsonBody.error.code, "INVALID_JSON");
      assert.equal(badJsonBody.error.requestId, badJsonRes.headers.get("x-request-id"));

      const boomRes = await fetch(`${ctx.baseUrl}/api/test-boom`);
      assert.equal(boomRes.status, 500);
      const boomBody = await boomRes.json();
      assert.equal(boomBody.error.code, "INTERNAL_SERVER_ERROR");
      assert.equal(boomBody.error.requestId, boomRes.headers.get("x-request-id"));
      assert.ok(!JSON.stringify(boomBody).includes("/var/lib/secret"));

      // Server must remain alive after handling a 500 error
      const okRes = await fetch(`${ctx.baseUrl}/api/test-ok`);
      assert.equal(okRes.status, 200);
      assert.deepEqual(await okRes.json(), { ok: true });
    } finally {
      await ctx.close();
    }
  });

  it("logs request metadata with reqId without leaking participant PII or JSON bodies", async () => {
    const ctx = await startTestApp();
    try {
      await ctx.store.updateCampaign("dsti-2026", (current) => ({
        ...current,
        participants: [
          {
            numero: 999,
            nome: "Maria Silva Confidencial",
            setor: "Gabinete Secreto",
            peso: 1,
            checkedIn: true,
          },
        ],
      }));

      const res = await fetch(`${ctx.baseUrl}/api/campaigns/dsti-2026`, {
        headers: { "X-Request-Id": "pii-check-01" },
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.campaign.participants[0].nome, "Maria Silva Confidencial");

      // Wait a tick for 'finish' log callback
      await new Promise((r) => setTimeout(r, 20));
      const matchingLog = ctx.logs.find((l) => l.message.includes("[reqId=pii-check-01]"));
      assert.ok(matchingLog, "expected log line with reqId");
      assert.match(matchingLog.message, /GET \/api\/campaigns\/dsti-2026 200 in \d+ms/);
      for (const entry of ctx.logs) {
        assert.ok(!entry.message.includes("Maria Silva Confidencial"));
        assert.ok(!entry.message.includes("Gabinete Secreto"));
      }
    } finally {
      await ctx.close();
    }
  });

  it("reports 200 on /api/health when storage is healthy and 503 when healthCheck fails", async () => {
    const healthy = await startTestApp();
    try {
      const res = await fetch(`${healthy.baseUrl}/api/health`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.status, "ok");
      assert.equal(body.checks.storage, "ok");
      assert.equal(body.requestId, res.headers.get("x-request-id"));
    } finally {
      await healthy.close();
    }

    const degraded = await startTestApp({
      healthCheck: async () => {
        throw new Error("disk full at /opt/pmm/data/private");
      },
    });
    try {
      const res = await fetch(`${degraded.baseUrl}/api/health`);
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.status, "degraded");
      assert.equal(body.checks.storage, "error");
      assert.equal(body.error.code, "STORAGE_UNAVAILABLE");
      assert.equal(body.error.requestId, res.headers.get("x-request-id"));
      assert.ok(!JSON.stringify(body).includes("/opt/pmm/data/private"));
    } finally {
      await degraded.close();
    }
  });

  it("graceful shutdown closes servers idempotently and enforces timeout fallback", async () => {
    let beforeCloseCount = 0;
    let closeCount = 0;
    let idleClosed = false;
    const exitCodes: number[] = [];

    const shutdown = createGracefulShutdownHandler({
      servers: [
        {
          closeIdleConnections: () => {
            idleClosed = true;
          },
          close: (cb) => {
            closeCount += 1;
            setTimeout(() => cb(), 10);
          },
        },
      ],
      onBeforeClose: () => {
        beforeCloseCount += 1;
      },
      logger: () => undefined,
      timeoutMs: 1000,
      onExit: (code) => exitCodes.push(code),
    });

    await Promise.all([shutdown("SIGTERM"), shutdown("SIGINT")]);
    assert.equal(beforeCloseCount, 1);
    assert.equal(closeCount, 1);
    assert.equal(idleClosed, true);
    assert.deepEqual(exitCodes, [0]);

    const timeoutCodes: number[] = [];
    const stalledShutdown = createGracefulShutdownHandler({
      servers: [
        {
          close: () => {
            // intentionally never invokes callback
          },
        },
      ],
      logger: () => undefined,
      timeoutMs: 25,
      onExit: (code) => timeoutCodes.push(code),
    });

    await stalledShutdown("SIGTERM");
    assert.deepEqual(timeoutCodes, [1]);
  });

  it("exports createErrorHandlerMiddleware cleanly", () => {
    assert.equal(typeof createErrorHandlerMiddleware, "function");
  });
});
