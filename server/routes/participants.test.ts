import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { FileCampaignStore } from "../storage/campaignStore";
import { createSeedDstiCampaign } from "@shared/campaignSchema";
import { createSession, ORACLE_SESSION_COOKIE } from "../auth/oracleAuth";
import { registerCampaignParticipantRoutes } from "./campaigns/participantRoutes";
import type { CampaignWsHub } from "../realtime/wsHub";

describe("Campaign participant routes: session RBAC check-in & POST checkedInAt", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let store: FileCampaignStore;
  let operatorCookie: string;
  let auditorCookie: string;
  const events: Array<{ type: string; numero?: number }> = [];

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-participants-test-"));
    store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    const seed = createSeedDstiCampaign();
    await store.saveCampaign({
      ...seed,
      participants: [
        { numero: 1, nome: "Ana Paula", setor: "DSTI", peso: 1, checkedIn: false },
        { numero: 2, nome: "Bruno Silva", setor: "SEMAD", peso: 1, checkedIn: true, checkedInAt: "2026-12-15T10:00:00.000Z" },
      ],
    });
    const fakeWsHub = {
      broadcastCampaignUpdated: () => events.push({ type: "CAMPAIGN_UPDATED" }),
      broadcastCheckinAdded: (_slug: string, payload: { participantNumero: number }) =>
        events.push({ type: "CHECKIN_ADDED", numero: payload.participantNumero }),
    } as unknown as CampaignWsHub;

    const env = { ORACLE_ENABLED: "false" };
    const opToken = await createSession(
      { idUsuario: 1, login: "OPERADOR_TEST", nome: "Operador Teste", role: "OPERADOR" },
      "127.0.0.1",
      "node-test",
      env
    );
    const audToken = await createSession(
      { idUsuario: 2, login: "AUDITOR_TEST", nome: "Auditor Teste", role: "AUDITOR" },
      "127.0.0.1",
      "node-test",
      env
    );
    operatorCookie = `${ORACLE_SESSION_COOKIE}=${opToken}`;
    auditorCookie = `${ORACLE_SESSION_COOKIE}=${audToken}`;

    const app = express();
    app.use(express.json());
    registerCampaignParticipantRoutes(app, {
      store,
      wsHub: fakeWsHub,
      envResolver: () => env,
    });
    httpServer = createServer(app);
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    httpServer.closeAllConnections?.();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("rejects PATCH without session (401) and with AUDITOR role (403)", async () => {
    const noAuth = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkedIn: true }),
    });
    assert.equal(noAuth.status, 401);
    assert.equal((await noAuth.json()).error.code, "AUTH_REQUIRED");

    const auditor = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: auditorCookie },
      body: JSON.stringify({ checkedIn: true }),
    });
    assert.equal(auditor.status, 403);
    assert.equal((await auditor.json()).error.code, "FORBIDDEN");
  });

  it("toggles presence on and off with OPERADOR session and emits realtime events", async () => {
    events.length = 0;
    const confirmRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ checkedIn: true, setor: "GAB" }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = await confirmRes.json();
    assert.equal(confirmBody.participant.checkedIn, true);
    assert.equal(confirmBody.participant.setor, "GAB");
    assert.ok(confirmBody.participant.checkedInAt);
    assert.deepEqual(events, [
      { type: "CHECKIN_ADDED", numero: 1 },
      { type: "CAMPAIGN_UPDATED" },
    ]);

    events.length = 0;
    const undoRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ checkedIn: false }),
    });
    assert.equal(undoRes.status, 200);
    const undoBody = await undoRes.json();
    assert.equal(undoBody.participant.checkedIn, false);
    assert.equal(undoBody.participant.checkedInAt, undefined);
    assert.deepEqual(events, [{ type: "CAMPAIGN_UPDATED" }]);
  });

  it("returns 404 for unknown participant and 400 for invalid number or payload", async () => {
    const missing = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/999`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ checkedIn: true }),
    });
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).error.code, "PARTICIPANT_NOT_FOUND");

    const badNum = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/abc`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ checkedIn: true }),
    });
    assert.equal(badNum.status, 400);

    const badBody = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ peso: 99 }),
    });
    assert.equal(badBody.status, 400);
  });

  it("populates checkedInAt and broadcasts CHECKIN_ADDED on POST with checkedIn: true", async () => {
    events.length = 0;
    const res = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ nome: "Carlos Souza", setor: "RH", checkedIn: true }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    const added = body.campaign.participants.find((p: { nome: string }) => p.nome === "Carlos Souza");
    assert.equal(added.checkedIn, true);
    assert.ok(added.checkedInAt);
    assert.deepEqual(events, [
      { type: "CHECKIN_ADDED", numero: added.numero },
      { type: "CAMPAIGN_UPDATED" },
    ]);
  });
});
