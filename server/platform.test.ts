import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import { createSession, ORACLE_SESSION_COOKIE } from "./auth/oracleAuth";
import { FileCampaignStore } from "./storage/campaignStore";
import { registerRoutes } from "./routes";

describe("Campaigns, Prizes, Check-in, Templates and WebSocket integration", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let wsBaseUrl: string;
  let adminCookie: string;
  let operatorCookie: string;
  let auditorCookie: string;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-pmm-test-"));
    const store = new FileCampaignStore(tmpDir);
    const app = express();
    app.use(express.json({ limit: "8mb" }));
    httpServer = createServer(app);
    const authEnv = { ORACLE_ENABLED: "false" };
    adminCookie = `${ORACLE_SESSION_COOKIE}=${await createSession({ idUsuario: 1, login: "ADM_PLT", nome: "Admin", role: "ADMIN" }, "127.0.0.1", "node-test", authEnv)}`;
    operatorCookie = `${ORACLE_SESSION_COOKIE}=${await createSession({ idUsuario: 2, login: "OP_PLT", nome: "Operador", role: "OPERADOR" }, "127.0.0.1", "node-test", authEnv)}`;
    auditorCookie = `${ORACLE_SESSION_COOKIE}=${await createSession({ idUsuario: 3, login: "AUD_PLT", nome: "Auditor", role: "AUDITOR" }, "127.0.0.1", "node-test", authEnv)}`;

    await registerRoutes(httpServer, app, { store, authEnv });

    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
    wsBaseUrl = `ws://127.0.0.1:${port}`;
  });

  after(async () => {
    httpServer.closeAllConnections?.();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("seeds default dsti-2026 campaign and templates automatically", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns`, { headers: { Cookie: adminCookie } });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.campaigns.length, 1);
    assert.equal(data.campaigns[0].slug, "dsti-2026");

    const tplRes = await fetch(`${baseUrl}/api/templates`, { headers: { Cookie: adminCookie } });
    assert.equal(tplRes.status, 200);
    const tplData = await tplRes.json();
    assert.ok(tplData.templates.length >= 5);
    const ids = new Set(tplData.templates.map((t: { id: string }) => t.id));
    assert.ok(ids.has("tpl-confra-gala-semad"));
    assert.ok(ids.has("tpl-natal-bola-cristal-semad"));
    assert.ok(ids.has("tpl-brinde-dourado-semad"));
  });

  it("incrementally seeds missing built-in templates without overwriting existing ones", async () => {
    const partialDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-pmm-seed-"));
    try {
      await fs.mkdir(path.join(partialDir, "templates"), { recursive: true });
      const customName = "Custom Preserved Template";
      const existingFile = path.join(partialDir, "templates", "tpl-dsti-festivo.json");
      const sampleRes = await fetch(`${baseUrl}/api/templates`, { headers: { Cookie: adminCookie } });
      const sampleData = await sampleRes.json();
      const baseDsti = sampleData.templates.find((t: { id: string }) => t.id === "tpl-dsti-festivo");
      await fs.writeFile(existingFile, JSON.stringify({ ...baseDsti, name: customName }), "utf8");

      const partialStore = new FileCampaignStore(partialDir);
      const listed = await partialStore.listTemplates();
      assert.equal(listed.length, 5);
      const preserved = listed.find((t) => t.id === "tpl-dsti-festivo");
      assert.equal(preserved?.name, customName);
      assert.ok(listed.some((t) => t.id === "tpl-natal-bola-cristal-semad"));
    } finally {
      await fs.rm(partialDir, { recursive: true, force: true });
    }
  });

  it("creates SEMAD campaign from template, enforces Oracle RBAC, runs draws, absent redraw, check-in, and template promotion", async () => {
    const createRes = await fetch(`${baseUrl}/api/campaigns`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        name: "Encontro SEMAD 2026",
        slug: "semad-2026",
        checkinMode: "open_registration",
        templateId: "tpl-semad-institucional",
      }),
    });
    assert.equal(createRes.status, 201);
    const createdPayload = await createRes.json();
    assert.equal(createdPayload.campaign.theme.stage.uiStyle, "corporate");
    assert.equal(createdPayload.campaign.theme.stage.stageType, "corporate_stage");

    // Reject mutation without session (401) and with AUDITOR (403)
    const unauthRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/draws`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(unauthRes.status, 401);

    const audDrawRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/draws`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: auditorCookie },
      body: JSON.stringify({}),
    });
    assert.equal(audDrawRes.status, 403);

    // Save participants with OPERADOR session
    const savePRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/participants`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({
        participants: [
          { numero: 10, nome: "Ana Paula", setor: "SEMAD", peso: 1, checkedIn: false },
          { numero: 11, nome: "Carlos Eduardo", setor: "DSTI", peso: 2, checkedIn: false },
        ],
      }),
    });
    assert.equal(savePRes.status, 200);

    // Public checkin-info exposes pre-loaded participants even in open_registration mode
    const infoRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/checkin-info`);
    assert.equal(infoRes.status, 200);
    const infoData = await infoRes.json();
    assert.equal(infoData.participants.length, 2);
    assert.equal(infoData.participants[0].nome, "Ana Paula");

    // Confirm an existing pre-loaded participant by numero WITHOUT session
    const confirmExistingRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ numero: 10 }),
    });
    assert.equal(confirmExistingRes.status, 200);
    const confirmExistingData = await confirmExistingRes.json();
    assert.equal(confirmExistingData.participant.numero, 10);
    assert.equal(confirmExistingData.participant.isNew, false);
    assert.equal(confirmExistingData.checkedInCount, 1);

    // Reject adding a NEW participant without session (401) or with AUDITOR (403)
    const newNoAuthRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: "Beatriz Mendes", setor: "RH" }),
    });
    assert.equal(newNoAuthRes.status, 401);

    const newAudRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: auditorCookie },
      body: JSON.stringify({ nome: "Beatriz Mendes", setor: "RH" }),
    });
    assert.equal(newAudRes.status, 403);

    // Register a NEW participant WITH OPERADOR session
    const checkinRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ nome: "Beatriz Mendes", setor: "RH" }),
    });
    assert.equal(checkinRes.status, 200);
    const checkinData = await checkinRes.json();
    assert.equal(checkinData.participant.numero, 12);
    assert.equal(checkinData.participant.isNew, true);
    assert.equal(checkinData.checkedInCount, 2);

    // Execute server audited draw
    const drawRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/draws`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({}),
    });
    assert.equal(drawRes.status, 201);
    const drawPayload = await drawRes.json();
    assert.ok(drawPayload.draw.auditHash.length >= 16);
    assert.equal(drawPayload.draw.prizeTitle, "Kit Institucional");

    // Mark winner absent and verify prize returns as activePrizeId
    const absentRes = await fetch(
      `${baseUrl}/api/campaigns/semad-2026/draws/${drawPayload.draw.id}/absent`,
      {
        method: "POST",
        headers: { Cookie: operatorCookie },
      }
    );
    assert.equal(absentRes.status, 200);
    const absentData = await absentRes.json();
    assert.equal(absentData.draw.status, "absent");
    assert.equal(absentData.campaign.activePrizeId, drawPayload.draw.prizeId);

    // Promote campaign to reusable template library
    const promoteRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/promote-template`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        name: "Template SEMAD Oficial",
        description: "Reutilizável para próximos eventos da secretaria",
        tags: ["semad"],
      }),
    });
    assert.equal(promoteRes.status, 201);
  });

  it("blocks unauthorized operator WebSocket and syncs a single draw across multiple stage panels", async () => {
    await assert.rejects(
      () =>
        new Promise<void>((resolve, reject) => {
          const badWs = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=operator`);
          badWs.on("open", () => {
            badWs.close();
            resolve();
          });
          badWs.on("error", (err) => reject(err));
        })
    );

    await assert.rejects(
      () =>
        new Promise<void>((resolve, reject) => {
          const audWs = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=operator`, {
            headers: { Cookie: auditorCookie },
          });
          audWs.on("open", () => {
            audWs.close();
            resolve();
          });
          audWs.on("error", (err) => reject(err));
        })
    );

    for (const nome of ["Daniela Lima", "Eduardo Costa"]) {
      const addRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: operatorCookie },
        body: JSON.stringify({ nome, setor: "DSTI" }),
      });
      assert.equal(addRes.status, 200);
    }

    const beforeRes = await fetch(`${baseUrl}/api/campaigns/semad-2026`);
    assert.equal(beforeRes.status, 200);
    const beforeData = await beforeRes.json();
    const initialDrawCount = beforeData.campaign.draws.length;

    const connectStage = async () => {
      const ws = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=stage`);
      const syncPromise = new Promise<any>((resolve) => {
        ws.on("message", (raw) => {
          const msg = JSON.parse(raw.toString("utf8"));
          if (msg.type === "STATE_SYNC") resolve(msg);
        });
      });
      await new Promise<void>((resolve) => ws.on("open", () => resolve()));
      const syncEvent = await syncPromise;
      return { ws, syncEvent };
    };

    const { ws: stageWs1 } = await connectStage();
    const { ws: stageWs2 } = await connectStage();

    const operatorWs = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=operator`, {
      headers: { Cookie: operatorCookie },
    });
    await new Promise<void>((resolve) => operatorWs.on("open", () => resolve()));

    const waitNextDrawExecuted = (ws: WebSocket) =>
      new Promise<any>((resolve) => {
        const handler = (raw: WebSocket.RawData) => {
          const msg = JSON.parse(raw.toString("utf8"));
          if (msg.type === "DRAW_EXECUTED") {
            ws.off("message", handler);
            resolve(msg);
          }
        };
        ws.on("message", handler);
      });

    const wsDraw1P = waitNextDrawExecuted(stageWs1);
    const wsDraw2P = waitNextDrawExecuted(stageWs2);
    operatorWs.send(JSON.stringify({ action: "START_DRAW" }));
    const [wsDraw1, wsDraw2] = await Promise.all([wsDraw1P, wsDraw2P]);

    assert.equal(wsDraw1.draw.id, wsDraw2.draw.id);
    assert.equal(wsDraw1.draw.participantNumero, wsDraw2.draw.participantNumero);
    assert.equal(wsDraw1.draw.auditHash, wsDraw2.draw.auditHash);
    assert.equal(wsDraw1.runtime.stagePhase, "spinning");
    assert.equal(wsDraw1.campaign.draws.length, initialDrawCount + 1);

    const httpDraw1P = waitNextDrawExecuted(stageWs1);
    const httpDraw2P = waitNextDrawExecuted(stageWs2);
    const postDrawRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/draws`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({}),
    });
    assert.equal(postDrawRes.status, 201);
    const postDrawPayload = await postDrawRes.json();
    const [httpDraw1, httpDraw2] = await Promise.all([httpDraw1P, httpDraw2P]);

    assert.equal(httpDraw1.draw.id, postDrawPayload.draw.id);
    assert.equal(httpDraw2.draw.id, postDrawPayload.draw.id);
    assert.equal(httpDraw1.draw.auditHash, httpDraw2.draw.auditHash);
    assert.equal(httpDraw1.campaign.draws.length, initialDrawCount + 2);

    const operatorIdleSync = new Promise<any>((resolve) => {
      const handler = (raw: WebSocket.RawData) => {
        const msg = JSON.parse(raw.toString("utf8"));
        if (msg.type === "STATE_SYNC" && msg.runtime?.connectedStages === 0) {
          operatorWs.off("message", handler);
          resolve(msg);
        }
      };
      operatorWs.on("message", handler);
    });

    stageWs1.close();
    stageWs2.close();
    const idleSync = await operatorIdleSync;
    assert.equal(idleSync.runtime.connectedStages, 0);
    assert.equal(idleSync.runtime.stagePhase, "idle");

    operatorWs.terminate();
  });

  it("manages prize groups CRUD, bulk prize import (append/replace with auto-groups), reordering, and draw group recording", async () => {
    const headers = { "Content-Type": "application/json", Cookie: operatorCookie };

    const createGroupRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/prize-groups`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Brindes", color: "#1e7880", defaultTier: "standard" }),
    });
    assert.equal(createGroupRes.status, 201);
    const { group: brindesGroup } = await createGroupRes.json();
    assert.equal(brindesGroup.name, "Brindes");

    const dupGroupRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/prize-groups`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "brindes" }),
    });
    assert.equal(dupGroupRes.status, 409);

    const bulkRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/prizes`, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        mode: "replace",
        defaultGroupId: brindesGroup.id,
        defaultTier: "standard",
        prizes: [
          { title: "Caneca Térmica", quantity: 2 },
          { title: "Fone Bluetooth", quantity: 1, groupName: "Especiais", tier: "special" },
          { title: "Kit Café", quantity: 3, groupName: "Brindes" },
        ],
      }),
    });
    assert.equal(bulkRes.status, 200);
    const bulkData = await bulkRes.json();
    assert.equal(bulkData.importedCount, 3);
    assert.equal(bulkData.createdGroupCount, 1);
    assert.equal(bulkData.campaign.prizeGroups.length, 2);
    assert.deepEqual(
      bulkData.campaign.prizes.map((p: any) => p.title),
      ["Caneca Térmica", "Kit Café", "Fone Bluetooth"]
    );

    const especiaisGroup = bulkData.campaign.prizeGroups.find((g: any) => g.name === "Especiais");
    const reorderGroupsRes = await fetch(
      `${baseUrl}/api/campaigns/semad-2026/prize-groups/reorder`,
      {
        method: "PUT",
        headers,
        body: JSON.stringify({ orderedIds: [especiaisGroup.id, brindesGroup.id] }),
      }
    );
    assert.equal(reorderGroupsRes.status, 200);
    const reorderedData = await reorderGroupsRes.json();
    assert.deepEqual(
      reorderedData.campaign.prizes.map((p: any) => p.title),
      ["Fone Bluetooth", "Caneca Térmica", "Kit Café"]
    );

    const fonePrize = reorderedData.campaign.prizes[0];
    const drawRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/draws`, {
      method: "POST",
      headers,
      body: JSON.stringify({ prizeId: fonePrize.id }),
    });
    assert.equal(drawRes.status, 201);
    const drawData = await drawRes.json();
    assert.equal(drawData.draw.prizeGroupId, especiaisGroup.id);
    assert.equal(drawData.draw.prizeGroupName, "Especiais");

    const delGroupRes = await fetch(
      `${baseUrl}/api/campaigns/semad-2026/prize-groups/${especiaisGroup.id}`,
      { method: "DELETE", headers }
    );
    assert.equal(delGroupRes.status, 200);
    const delData = await delGroupRes.json();
    assert.equal(delData.campaign.prizeGroups.length, 1);
    assert.equal(delData.campaign.prizes.length, 3);
    const foneAfterDelete = delData.campaign.prizes.find((p: any) => p.id === fonePrize.id);
    assert.equal(foneAfterDelete.groupId, undefined);
  });

  it("resets ws room lastDraw and stagePhase to idle when replacing participants with resetDraws", async () => {
    const ws = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=stage`);
    const initialSync = new Promise<any>((resolve) => {
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString("utf8"));
        if (msg.type === "STATE_SYNC") resolve(msg);
      });
    });
    await new Promise<void>((resolve) => ws.on("open", () => resolve()));
    await initialSync;

    let unexpectedDrawExecuted = false;
    const updatedSyncP = new Promise<any>((resolve) => {
      const handler = (raw: WebSocket.RawData) => {
        const msg = JSON.parse(raw.toString("utf8"));
        if (msg.type === "DRAW_EXECUTED") {
          unexpectedDrawExecuted = true;
        }
        if (msg.type === "CAMPAIGN_UPDATED") {
          ws.off("message", handler);
          resolve(msg);
        }
      };
      ws.on("message", handler);
    });

    const replaceRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/participants`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({
        resetDraws: true,
        participants: [
          { numero: 1, nome: "Participante CSV 1", peso: 1, checkedIn: false },
          { numero: 2, nome: "Participante CSV 2", peso: 1, checkedIn: false },
        ],
      }),
    });
    assert.equal(replaceRes.status, 200);

    const updatedSync = await updatedSyncP;
    assert.equal(unexpectedDrawExecuted, false);
    assert.equal(updatedSync.campaign.draws.length, 0);
    assert.equal(updatedSync.runtime.lastDraw, null);
    assert.equal(updatedSync.runtime.stagePhase, "idle");

    ws.terminate();
  });

  it("toggles showPrizeDisplay via REST and WebSocket TOGGLE_PRIZE_DISPLAY and adds quick prizes with setAsActive", async () => {
    const getRes = await fetch(`${baseUrl}/api/campaigns/semad-2026`);
    assert.equal(getRes.status, 200);
    const getInitial = await getRes.json();
    assert.equal(getInitial.campaign.showPrizeDisplay, true);

    const stageWs = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=stage`);
    const operatorWs = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=operator`, {
      headers: { Cookie: operatorCookie },
    });

    const waitSync = (ws: WebSocket, predicate: (msg: any) => boolean) =>
      new Promise<any>((resolve) => {
        const handler = (raw: WebSocket.RawData) => {
          const msg = JSON.parse(raw.toString("utf8"));
          if (predicate(msg)) {
            ws.off("message", handler);
            resolve(msg);
          }
        };
        ws.on("message", handler);
      });

    try {
      await Promise.all([
        waitSync(stageWs, (m) => m.type === "STATE_SYNC"),
        waitSync(operatorWs, (m) => m.type === "STATE_SYNC"),
      ]);

      const stageHiddenP = waitSync(
        stageWs,
        (m) => m.type === "STATE_SYNC" && m.runtime?.showPrizeDisplay === false
      );
      operatorWs.send(JSON.stringify({ action: "TOGGLE_PRIZE_DISPLAY" }));
      const stageHidden = await stageHiddenP;
      assert.equal(stageHidden.runtime.showPrizeDisplay, false);
      assert.equal(stageHidden.campaign.showPrizeDisplay, false);

      const persistedRes = await fetch(`${baseUrl}/api/campaigns/semad-2026`);
      const persistedData = await persistedRes.json();
      assert.equal(persistedData.campaign.showPrizeDisplay, false);

      const stageVisibleP = waitSync(
        stageWs,
        (m) => m.type === "CAMPAIGN_UPDATED" && m.runtime?.showPrizeDisplay === true
      );
      const patchRes = await fetch(`${baseUrl}/api/campaigns/semad-2026`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: operatorCookie },
        body: JSON.stringify({ showPrizeDisplay: true }),
      });
      assert.equal(patchRes.status, 200);
      const stageVisible = await stageVisibleP;
      assert.equal(stageVisible.campaign.showPrizeDisplay, true);

      const prizeAddedSyncP = waitSync(
        stageWs,
        (m) =>
          m.type === "CAMPAIGN_UPDATED" &&
          m.campaign?.prizes?.some((p: any) => p.title === "Brinde Surpresa Ao Vivo")
      );
      const addPrizeRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/prizes`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: operatorCookie },
        body: JSON.stringify({
          title: "Brinde Surpresa Ao Vivo",
          quantity: 2,
          tier: "special",
          sponsorName: "Parceiro Local",
          setAsActive: true,
        }),
      });
      assert.equal(addPrizeRes.status, 201);
      const addPrizeData = await addPrizeRes.json();
      assert.equal(addPrizeData.campaign.activePrizeId, addPrizeData.prize.id);
      assert.equal("setAsActive" in addPrizeData.prize, false);

      const prizeAddedSync = await prizeAddedSyncP;
      assert.equal(prizeAddedSync.campaign.activePrizeId, addPrizeData.prize.id);
    } finally {
      stageWs.terminate();
      operatorWs.terminate();
    }
  });

  it("toggles showStageControls via WebSocket TOGGLE_STAGE_CONTROLS and REST PATCH", async () => {
    const getRes = await fetch(`${baseUrl}/api/campaigns/semad-2026`);
    assert.equal(getRes.status, 200);
    const getInitial = await getRes.json();
    assert.equal(getInitial.campaign.showStageControls, true);

    const stageWs = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=stage`);
    const operatorWs = new WebSocket(`${wsBaseUrl}/ws/campaigns/semad-2026?role=operator`, {
      headers: { Cookie: operatorCookie },
    });

    const waitSync = (ws: WebSocket, predicate: (msg: any) => boolean) =>
      new Promise<any>((resolve) => {
        const handler = (raw: WebSocket.RawData) => {
          const msg = JSON.parse(raw.toString("utf8"));
          if (predicate(msg)) {
            ws.off("message", handler);
            resolve(msg);
          }
        };
        ws.on("message", handler);
      });

    try {
      await Promise.all([
        waitSync(stageWs, (m) => m.type === "STATE_SYNC"),
        waitSync(operatorWs, (m) => m.type === "STATE_SYNC"),
      ]);

      const stageHiddenP = waitSync(
        stageWs,
        (m) => m.type === "STATE_SYNC" && m.runtime?.showStageControls === false
      );
      operatorWs.send(JSON.stringify({ action: "TOGGLE_STAGE_CONTROLS" }));
      const stageHidden = await stageHiddenP;
      assert.equal(stageHidden.runtime.showStageControls, false);
      assert.equal(stageHidden.campaign.showStageControls, false);

      const persistedRes = await fetch(`${baseUrl}/api/campaigns/semad-2026`);
      const persistedData = await persistedRes.json();
      assert.equal(persistedData.campaign.showStageControls, false);

      const stageVisibleP = waitSync(
        stageWs,
        (m) => m.type === "CAMPAIGN_UPDATED" && m.runtime?.showStageControls === true
      );
      const patchRes = await fetch(`${baseUrl}/api/campaigns/semad-2026`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: operatorCookie },
        body: JSON.stringify({ showStageControls: true }),
      });
      assert.equal(patchRes.status, 200);
      const stageVisible = await stageVisibleP;
      assert.equal(stageVisible.campaign.showStageControls, true);
    } finally {
      stageWs.terminate();
      operatorWs.terminate();
    }
  });

  it("auto-advances runtime.activePrizeId on DRAW_EXECUTED when current prize is exhausted", async () => {
    const createRes = await fetch(`${baseUrl}/api/campaigns`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        slug: "auto-prize-test",
        name: "Auto Prize Test",
        checkinMode: "open_registration",
        templateId: "tpl-semad-institucional",
      }),
    });
    assert.equal(createRes.status, 201);

    const prizesRes = await fetch(`${baseUrl}/api/campaigns/auto-prize-test/prizes`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({
        mode: "replace",
        prizes: [
          { id: "p1", order: 1, title: "Brinde 1", quantity: 1, tier: "standard" },
          { id: "p2", order: 2, title: "Brinde 2", quantity: 1, tier: "standard" },
        ],
      }),
    });
    assert.equal(prizesRes.status, 200);
    const prizesData = await prizesRes.json();
    const prize1 = prizesData.campaign.prizes[0];
    const prize2 = prizesData.campaign.prizes[1];

    const participantsRes = await fetch(`${baseUrl}/api/campaigns/auto-prize-test/participants`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({
        participants: [
          { numero: 1, nome: "Ana", checkedIn: true },
          { numero: 2, nome: "Beto", checkedIn: true },
        ],
      }),
    });
    assert.equal(participantsRes.status, 200);

    const operatorWs = new WebSocket(`${wsBaseUrl}/ws/campaigns/auto-prize-test?role=operator`, {
      headers: { Cookie: operatorCookie },
    });
    try {
      const initialSync = await new Promise<any>((resolve) => {
        operatorWs.on("message", (raw) => {
          const msg = JSON.parse(raw.toString("utf8"));
          if (msg.type === "STATE_SYNC") resolve(msg);
        });
      });
      assert.equal(initialSync.runtime.activePrizeId, prize1.id);

      const drawEventP = new Promise<any>((resolve) => {
        operatorWs.on("message", (raw) => {
          const msg = JSON.parse(raw.toString("utf8"));
          if (msg.type === "DRAW_EXECUTED") resolve(msg);
        });
      });

      const drawRes = await fetch(`${baseUrl}/api/campaigns/auto-prize-test/draws`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: operatorCookie },
        body: JSON.stringify({ prizeId: prize1.id }),
      });
      assert.equal(drawRes.status, 201);

      const drawEvent = await drawEventP;
      assert.equal(drawEvent.campaign.activePrizeId, prize2.id);
      assert.equal(drawEvent.runtime.activePrizeId, prize2.id);
    } finally {
      operatorWs.terminate();
    }
  });
});
