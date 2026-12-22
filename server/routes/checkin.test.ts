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
import { registerCheckinRoutes } from "./checkin";

describe("Check-in routes: idempotency and rate limiting", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let store: FileCampaignStore;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-checkin-test-"));
    store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    const seed = createSeedDstiCampaign();
    await store.saveCampaign({
      ...seed,
      participants: [
        { numero: 1, nome: "Ana Paula", setor: "DSTI", cargo: "Analista", possuiAcompanhante: true, nomeAcompanhante: "Lucas Paula", peso: 1, checkedIn: false },
        { numero: 2, nome: "Bruno Silva", setor: "SEMAD", peso: 1, checkedIn: false },
        { numero: 3, nome: "Carlos Souza", setor: "GAB", peso: 1, checkedIn: false },
      ],
    });
    const app = express();
    app.use(express.json());
    registerCheckinRoutes(app, store);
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

  it("hides setor and cargo in checkin-info while returning companion info", async () => {
    const infoRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/checkin-info`);
    assert.equal(infoRes.status, 200);
    const infoBody = await infoRes.json();
    const ana = infoBody.participants.find((p: { numero: number }) => p.numero === 1);
    const bruno = infoBody.participants.find((p: { numero: number }) => p.numero === 2);
    assert.equal("setor" in ana, false);
    assert.equal("cargo" in ana, false);
    assert.equal(ana.possuiAcompanhante, true);
    assert.equal(ana.nomeAcompanhante, "Lucas Paula");
    assert.equal(bruno.possuiAcompanhante, false);
    assert.equal(bruno.nomeAcompanhante, undefined);
  });

  it("handles repeated check-in clicks idempotently without incrementing count", async () => {
    const first = await fetch(`${baseUrl}/api/campaigns/dsti-2026/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ numero: 1 }),
    });
    assert.equal(first.status, 200);
    const firstBody = await first.json();
    assert.equal(firstBody.participant.alreadyCheckedIn, false);
    assert.equal("setor" in firstBody.participant, false);
    assert.equal("cargo" in firstBody.participant, false);
    assert.equal(firstBody.participant.possuiAcompanhante, true);
    assert.equal(firstBody.participant.nomeAcompanhante, "Lucas Paula");
    assert.ok(firstBody.participant.checkedInAt);

    const second = await fetch(`${baseUrl}/api/campaigns/dsti-2026/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ numero: 1 }),
    });
    assert.equal(second.status, 200);
    const secondBody = await second.json();
    assert.equal(secondBody.participant.alreadyCheckedIn, true);
    assert.equal("setor" in secondBody.participant, false);
    assert.equal("cargo" in secondBody.participant, false);
    assert.equal(secondBody.participant.possuiAcompanhante, true);
    assert.equal(secondBody.participant.nomeAcompanhante, "Lucas Paula");
    assert.equal(secondBody.participant.checkedInAt, firstBody.participant.checkedInAt);
    assert.equal(secondBody.checkedInCount, firstBody.checkedInCount);
  });

  it("rate-limits spamming the same participant while allowing other participants from the same IP", async () => {
    for (let i = 0; i < 15; i++) {
      const res = await fetch(`${baseUrl}/api/campaigns/dsti-2026/checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numero: 2 }),
      });
      assert.equal(res.status, 200);
    }

    const blocked = await fetch(`${baseUrl}/api/campaigns/dsti-2026/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ numero: 2 }),
    });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get("retry-after"));
    const blockedBody = await blocked.json();
    assert.equal(blockedBody.error.code, "RATE_LIMITED");

    const otherParticipant = await fetch(`${baseUrl}/api/campaigns/dsti-2026/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ numero: 3 }),
    });
    assert.equal(otherParticipant.status, 200);
  });
});
