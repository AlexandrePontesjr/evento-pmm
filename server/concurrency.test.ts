import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { FileCampaignStore } from "./storage/campaignStore";
import { FileSettingsStore } from "./storage/settingsStore";
import { createSession, ORACLE_SESSION_COOKIE } from "./auth/oracleAuth";
import { registerRoutes } from "./routes";

async function startConcurrencyServer() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-conc-test-"));
  const store = new FileCampaignStore(tmpDir);
  const settingsStore = new FileSettingsStore(tmpDir);
  const authEnv = { ORACLE_ENABLED: "false" };
  const token = await createSession(
    { idUsuario: 1, login: "ADMIN_CONC", nome: "Admin", role: "ADMIN" },
    "127.0.0.1",
    "node-test",
    authEnv
  );
  const adminCookie = `${ORACLE_SESSION_COOKIE}=${token}`;
  const app = express();
  app.use(express.json({ limit: "8mb" }));
  const httpServer = createServer(app);

  await registerRoutes(httpServer, app, {
    store,
    settingsStore,
    enableWebSocket: false,
    authEnv,
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address() as AddressInfo;

  return {
    tmpDir,
    store,
    settingsStore,
    adminCookie,
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      await fs.rm(tmpDir, { recursive: true, force: true });
    },
  };
}

describe("Concurrency, Idempotency & Atomic Storage — Etapa 4", () => {
  it("never exceeds prize quantity or repeats winners under concurrent POST /draws (5 rounds)", async () => {
    for (let round = 0; round < 5; round++) {
      const ctx = await startConcurrencyServer();
      try {
        const slug = `conc-draw-${round}`;
        const createRes = await fetch(`${ctx.baseUrl}/api/campaigns`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: ctx.adminCookie },
          body: JSON.stringify({
            name: `Concorrência Sorteio ${round}`,
            slug,
            allowRepeatWinners: false,
            prizes: [
              { id: "prize-limited", title: "Notebook", quantity: 2, tier: "master", order: 0 },
            ],
          }),
        });
        assert.equal(createRes.status, 201);

        const participants = Array.from({ length: 10 }, (_, idx) => ({
          numero: idx + 1,
          nome: `Servidor ${idx + 1}`,
          setor: "DSTI",
          peso: 1,
          checkedIn: true,
        }));
        const putP = await fetch(`${ctx.baseUrl}/api/campaigns/${slug}/participants`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Cookie: ctx.adminCookie },
          body: JSON.stringify({ participants }),
        });
        assert.equal(putP.status, 200);

        const responses = await Promise.all(
          Array.from({ length: 8 }, () =>
            fetch(`${ctx.baseUrl}/api/campaigns/${slug}/draws`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Cookie: ctx.adminCookie },
              body: JSON.stringify({ prizeId: "prize-limited" }),
            })
          )
        );

        const statuses = responses.map((r) => r.status);
        const createdCount = statuses.filter((s) => s === 201).length;
        const exhaustedCount = statuses.filter((s) => s === 409).length;
        assert.equal(createdCount, 2, `round ${round}: expected 2 wins, got ${statuses.join(",")}`);
        assert.equal(exhaustedCount, 6, `round ${round}: expected 6 conflicts`);

        const persisted = await ctx.store.getCampaignBySlug(slug);
        assert.ok(persisted);
        assert.equal(persisted.draws.length, 2);
        const winnerNumbers = new Set(persisted.draws.map((d) => d.participantNumero));
        assert.equal(winnerNumbers.size, 2);
      } finally {
        await ctx.close();
      }
    }
  });

  it("serializes concurrent open-registration and duplicate check-ins without losing or duplicating numbers (5 rounds)", async () => {
    for (let round = 0; round < 5; round++) {
      const ctx = await startConcurrencyServer();
      try {
        const slug = `conc-checkin-${round}`;
        const createRes = await fetch(`${ctx.baseUrl}/api/campaigns`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: ctx.adminCookie },
          body: JSON.stringify({
            name: `Concorrência Checkin ${round}`,
            slug,
            checkinMode: "open_registration",
          }),
        });
        assert.equal(createRes.status, 201);

        const putP = await fetch(`${ctx.baseUrl}/api/campaigns/${slug}/participants`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Cookie: ctx.adminCookie },
          body: JSON.stringify({
            participants: [
              { numero: 1, nome: "Existente Um", setor: "RH", peso: 1, checkedIn: false },
            ],
          }),
        });
        assert.equal(putP.status, 200);

        const newRequests = Array.from({ length: 6 }, (_, idx) =>
          fetch(`${ctx.baseUrl}/api/campaigns/${slug}/checkin`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Cookie: ctx.adminCookie },
            body: JSON.stringify({ nome: `Novo Servidor ${idx + 1}`, setor: "TI" }),
          })
        );
        const duplicateExistingRequests = Array.from({ length: 4 }, () =>
          fetch(`${ctx.baseUrl}/api/campaigns/${slug}/checkin`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ numero: 1 }),
          })
        );

        const allResponses = await Promise.all([...newRequests, ...duplicateExistingRequests]);
        for (const res of allResponses) {
          assert.equal(res.status, 200);
        }

        const dupPayloads = await Promise.all(
          allResponses.slice(6).map((r) => r.json() as Promise<{ participant: { alreadyCheckedIn: boolean } }>)
        );
        const firstTimers = dupPayloads.filter((p) => !p.participant.alreadyCheckedIn).length;
        const alreadyChecked = dupPayloads.filter((p) => p.participant.alreadyCheckedIn).length;
        assert.equal(firstTimers, 1);
        assert.equal(alreadyChecked, 3);

        const persisted = await ctx.store.getCampaignBySlug(slug);
        assert.ok(persisted);
        assert.equal(persisted.participants.length, 7);
        const uniqueNums = new Set(persisted.participants.map((p) => p.numero));
        assert.equal(uniqueNums.size, 7);
        assert.equal(persisted.participants.filter((p) => p.checkedIn).length, 7);
      } finally {
        await ctx.close();
      }
    }
  });

  it("keeps POST /draws/:drawId/absent idempotent on repeated calls", async () => {
    const ctx = await startConcurrencyServer();
    try {
      const slug = "absent-idempotent";
      const authHeaders = { "Content-Type": "application/json", Cookie: ctx.adminCookie };
      await fetch(`${ctx.baseUrl}/api/campaigns`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          name: "Absent Idempotent",
          slug,
          prizes: [{ id: "p1", title: "Brinde", quantity: 1, tier: "standard", order: 0 }],
        }),
      });
      await fetch(`${ctx.baseUrl}/api/campaigns/${slug}/participants`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({
          participants: [
            { numero: 1, nome: "Alice", peso: 1, checkedIn: true },
            { numero: 2, nome: "Bruno", peso: 1, checkedIn: true },
          ],
        }),
      });

      const drawRes = await fetch(`${ctx.baseUrl}/api/campaigns/${slug}/draws`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ prizeId: "p1" }),
      });
      assert.equal(drawRes.status, 201);
      const { draw } = await drawRes.json();

      const firstAbsent = await fetch(
        `${ctx.baseUrl}/api/campaigns/${slug}/draws/${draw.id}/absent`,
        { method: "POST", headers: { Cookie: ctx.adminCookie } }
      );
      assert.equal(firstAbsent.status, 200);
      const firstBody = await firstAbsent.json();

      await new Promise((r) => setTimeout(r, 20));

      const secondAbsent = await fetch(
        `${ctx.baseUrl}/api/campaigns/${slug}/draws/${draw.id}/absent`,
        { method: "POST", headers: { Cookie: ctx.adminCookie } }
      );
      assert.equal(secondAbsent.status, 200);
      const secondBody = await secondAbsent.json();

      assert.equal(secondBody.draw.status, "absent");
      assert.equal(secondBody.draw.absentAt, firstBody.draw.absentAt);
      assert.equal(secondBody.campaign.draws.length, 1);
    } finally {
      await ctx.close();
    }
  });

  it("serializes concurrent FileSettingsStore account additions and updates without losing writes (5 rounds)", async () => {
    for (let round = 0; round < 5; round++) {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-settings-conc-"));
      try {
        const store = new FileSettingsStore(tmpDir);
        await store.ensureLoaded();

        await Promise.all([
          ...Array.from({ length: 5 }, (_, idx) =>
            store.addTripoAccount({ label: `Tripo ${idx}`, apiKey: `trp-key-${idx}` })
          ),
          ...Array.from({ length: 5 }, (_, idx) =>
            store.addElevenLabsAccount({ label: `EL ${idx}`, apiKey: `el-key-${idx}` })
          ),
          store.updateSettings({ geminiApiKey: "AIzaTestConcurrencyKey" }),
          store.updateSettings({ publicBaseUrl: "https://sorteio.pmm.local" }),
        ]);

        const statusInMem = store.getPublicStatus({});
        assert.equal(statusInMem.tripo.accounts.length, 5, `round ${round}: tripo in-mem lost writes`);
        assert.equal(
          statusInMem.elevenlabs.accounts.length,
          5,
          `round ${round}: elevenlabs in-mem lost writes`
        );

        const reloaded = new FileSettingsStore(tmpDir);
        await reloaded.ensureLoaded();
        const statusOnDisk = reloaded.getPublicStatus({});
        assert.equal(statusOnDisk.tripo.accounts.length, 5, `round ${round}: tripo disk lost writes`);
        assert.equal(
          statusOnDisk.elevenlabs.accounts.length,
          5,
          `round ${round}: elevenlabs disk lost writes`
        );
        assert.equal(statusOnDisk.photobooth.geminiApiKeyConfigured, true);
        assert.equal(statusOnDisk.photobooth.publicBaseUrl, "https://sorteio.pmm.local");
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
      }
    }
  });

  it("leaves disk and memory untouched when a mid-operation failure occurs", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-partial-fail-"));
    try {
      const campaignStore = new FileCampaignStore(tmpDir);
      await campaignStore.ensureInitialized();
      const beforeCampaign = await campaignStore.getCampaignBySlug("dsti-2026");
      assert.ok(beforeCampaign);

      await assert.rejects(
        () =>
          campaignStore.updateCampaign("dsti-2026", () => {
            throw new Error("simulated crash mid-update");
          }),
        /simulated crash mid-update/
      );

      const afterCampaign = await campaignStore.getCampaignBySlug("dsti-2026");
      assert.deepEqual(afterCampaign, beforeCampaign);
      const campaignDirFiles = await fs.readdir(path.join(tmpDir, "campaigns"));
      assert.equal(campaignDirFiles.some((f) => f.endsWith(".tmp")), false);

      let shouldFailWrite = false;
      const settingsStore = new FileSettingsStore(tmpDir, {
        writeJsonImpl: async (filePath, data, opts) => {
          if (shouldFailWrite) {
            throw new Error("disk write I/O error");
          }
          const { atomicWriteJson } = await import("./storage/atomicWrite");
          return atomicWriteJson(filePath, data, opts);
        },
      } as ConstructorParameters<typeof FileSettingsStore>[1]);

      await settingsStore.updateSettings({ geminiApiKey: "AIzaOriginalKey1234" });
      shouldFailWrite = true;

      await assert.rejects(
        () => settingsStore.updateSettings({ geminiApiKey: "AIzaBrokenKey9999" }),
        /disk write I\/O error/
      );

      // In-memory cache and disk must still hold the original key
      assert.equal(settingsStore.getEffectiveEnv({}).GEMINI_API_KEY, "AIzaOriginalKey1234");
      const freshReload = new FileSettingsStore(tmpDir);
      await freshReload.ensureLoaded();
      assert.equal(freshReload.getEffectiveEnv({}).GEMINI_API_KEY, "AIzaOriginalKey1234");
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
