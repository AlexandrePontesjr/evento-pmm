import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createModulesFromPreset, createSeedDstiCampaign } from "@shared/campaignSchema";
import { AuditLogger } from "../../audit/auditLogger";
import { ORACLE_SESSION_COOKIE, createSession } from "../../auth/oracleAuth";
import { FileCampaignStore } from "../../storage/campaignStore";
import { registerScheduleAndCeremonialRoutes } from "./scheduleCeremonialRoutes";

describe("Schedule & Ceremonial routes", () => {
  let tmpDir: string;
  let server: Server;
  let baseUrl: string;
  let opCookie: string;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "evt-sch-cer-"));
    const store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    await store.saveCampaign({
      ...createSeedDstiCampaign(),
      slug: "forum-cer",
      id: "cmp-fc",
      modules: createModulesFromPreset("seminario", { cerimonial: { enabled: true } }),
      participants: [
        { numero: 1, nome: "A", peso: 1, checkedIn: true },
        { numero: 2, nome: "B", peso: 1, checkedIn: true },
      ],
    });
    const env = { ORACLE_ENABLED: "false" };
    const token = await createSession({ idUsuario: 1, login: "op.sc", nome: "Op", role: "OPERADOR" }, "127.0.0.1", "test", env);
    opCookie = `${ORACLE_SESSION_COOKIE}=${token}`;
    const app = express();
    app.use(express.json());
    registerScheduleAndCeremonialRoutes(app, { store, auditLogger: new AuditLogger(tmpDir), envResolver: () => env });
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("handles session capacity and automatic waitlist on check-in", async () => {
    const createRes = await fetch(`${baseUrl}/api/campaigns/forum-cer/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ title: "Oficina LGPD", room: "Sala 02", timeLabel: "11:00", capacity: 1, librasActive: true }),
    });
    assert.equal(createRes.status, 201);
    const sid = (await createRes.json()).session.id;

    const c1 = await fetch(`${baseUrl}/api/campaigns/forum-cer/sessions/${sid}/checkin`, {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: opCookie }, body: JSON.stringify({ participantNumero: 1 }),
    });
    assert.equal((await c1.json()).status, "presente");

    const c2 = await fetch(`${baseUrl}/api/campaigns/forum-cer/sessions/${sid}/checkin`, {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: opCookie }, body: JSON.stringify({ participantNumero: 2 }),
    });
    assert.equal((await c2.json()).status, "espera");
  });

  it("manages ceremonial authorities and script", async () => {
    const aRes = await fetch(`${baseUrl}/api/campaigns/forum-cer/ceremonial/authorities`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ order: 1, name: "Prefeito", roleTitle: "Chefe do Executivo", confirmed: true }),
    });
    assert.equal(aRes.status, 201);

    const sRes = await fetch(`${baseUrl}/api/campaigns/forum-cer/ceremonial/script`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ timeLabel: "10:00", title: "Abertura Oficial", durationMinutes: 10 }),
    });
    assert.equal(sRes.status, 201);
  });
});
