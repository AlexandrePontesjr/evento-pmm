import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { LEGACY_DEFAULT_MODULES, createSeedDstiCampaign } from "@shared/campaignSchema";
import { AuditLogger } from "../../audit/auditLogger";
import { ORACLE_SESSION_COOKIE, createSession } from "../../auth/oracleAuth";
import { FileCampaignStore } from "../../storage/campaignStore";
import { registerCampaignRoutes } from "../campaigns";

describe("Campaign modular preset & flags CRUD routes", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let adminCookie: string;
  let auditorCookie: string;
  let auditLogger: AuditLogger;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "evt-modules-crud-"));
    const store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    const legacy = createSeedDstiCampaign();
    delete (legacy as { modules?: unknown }).modules;
    await store.saveCampaign(legacy);
    auditLogger = new AuditLogger(tmpDir);

    const env = { ORACLE_ENABLED: "false" };
    const adminToken = await createSession(
      { login: "admin.test", idUsuario: 1, nome: "Admin", role: "ADMIN" },
      "127.0.0.1",
      "node-test",
      env
    );
    const auditorToken = await createSession(
      { login: "aud.test", idUsuario: 2, nome: "Auditor", role: "AUDITOR" },
      "127.0.0.1",
      "node-test",
      env
    );
    adminCookie = `${ORACLE_SESSION_COOKIE}=${adminToken}`;
    auditorCookie = `${ORACLE_SESSION_COOKIE}=${auditorToken}`;

    const app = express();
    app.use(express.json());
    registerCampaignRoutes(app, store, undefined, () => env, auditLogger);
    httpServer = createServer(app);
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
  });

  after(async () => {
    httpServer.closeAllConnections?.();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("reads legacy dsti-2026 campaign with backward-compatible module summary", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    const dsti = body.campaigns.find((c: { slug: string }) => c.slug === "dsti-2026");
    assert.ok(dsti);
    assert.deepEqual([...dsti.activeModules].sort(), [...LEGACY_DEFAULT_MODULES].sort());
  });

  it("returns presets and 14 module catalog items on GET /api/presets", async () => {
    const res = await fetch(`${baseUrl}/api/presets`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.presets.length, 5);
    assert.equal(body.modules.length, 14);
  });

  it("creates campaign from oficina preset and audits CAMPAIGN_CREATED", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        name: "Oficina LGPD 2026",
        presetId: "oficina",
        eventDate: "15 Jan 2026 · 08h30",
        eventLocation: "Sala ESPI 04",
        maxCapacity: 80,
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.campaign.presetId, "oficina");
    assert.equal(body.campaign.modules.certificados.enabled, true);
    assert.equal(body.campaign.modules.buffet.enabled, false);
    assert.equal(body.campaign.modules.sorteio.enabled, false);
    assert.equal(body.summary.maxCapacity, 80);

    const logs = await auditLogger.query({ eventSlug: body.campaign.slug, action: "CAMPAIGN_CREATED" });
    assert.equal(logs.length, 1);
  });

  it("toggles modules via PATCH, audits change, and blocks AUDITOR", async () => {
    const denied = await fetch(`${baseUrl}/api/campaigns/oficina-lgpd-2026`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: auditorCookie },
      body: JSON.stringify({ modules: { buffet: { enabled: true } } }),
    });
    assert.equal(denied.status, 403);

    const ok = await fetch(`${baseUrl}/api/campaigns/oficina-lgpd-2026`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ modules: { buffet: { enabled: true, menuPreset: "coffee" } } }),
    });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.campaign.modules.buffet.enabled, true);
    assert.equal(body.campaign.modules.buffet.menuPreset, "coffee");

    const logs = await auditLogger.query({
      eventSlug: "oficina-lgpd-2026",
      action: "CAMPAIGN_MODULES_UPDATED",
    });
    assert.equal(logs.length, 1);
  });
});
