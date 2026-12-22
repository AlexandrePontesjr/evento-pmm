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
import { registerBuffetRoutes } from "./buffetRoutes";

describe("Buffet shifts, kitchen map PDF & idempotent vouchers", () => {
  let tmpDir: string;
  let server: Server;
  let baseUrl: string;
  let opCookie: string;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "evt-buffet-"));
    const store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    await store.saveCampaign({
      ...createSeedDstiCampaign(),
      slug: "confra-buffet",
      id: "cmp-buf",
      modules: createModulesFromPreset("confra"),
      participants: [
        { numero: 1, nome: "Mariana Costa", mesa: "04", possuiAlergia: true, alergiaIntolerancia: "Camarão", possuiAcompanhante: true, nomeAcompanhante: "Carlos", peso: 1, checkedIn: true },
        { numero: 2, nome: "Ana Paula", restricaoAlimentar: "Celíaca", peso: 1, checkedIn: true },
      ],
    });
    await store.saveCampaign({
      ...createSeedDstiCampaign(),
      slug: "oficina-no-buffet",
      id: "cmp-nobuf",
      modules: createModulesFromPreset("oficina"),
      participants: [{ numero: 1, nome: "João", peso: 1, checkedIn: true }],
    });
    const env = { ORACLE_ENABLED: "false" };
    const token = await createSession({ idUsuario: 1, login: "op.buf", nome: "Op", role: "OPERADOR" }, "127.0.0.1", "test", env);
    opCookie = `${ORACLE_SESSION_COOKIE}=${token}`;
    const app = express();
    app.use(express.json());
    registerBuffetRoutes(app, { store, auditLogger: new AuditLogger(tmpDir), envResolver: () => env });
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("manages shifts, computes heads + allergies, exports PDF and redeems idempotently", async () => {
    const createRes = await fetch(`${baseUrl}/api/campaigns/confra-buffet/buffet/shifts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ name: "Coquetel", type: "coquetel", timeLabel: "19h00" }),
    });
    assert.equal(createRes.status, 201);
    const shiftId = (await createRes.json()).shift.id;

    const patchRes = await fetch(`${baseUrl}/api/campaigns/confra-buffet/buffet/shifts/${shiftId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ timeLabel: "19h30" }),
    });
    assert.equal(patchRes.status, 200);

    const ovRes = await fetch(`${baseUrl}/api/campaigns/confra-buffet/buffet/overview`, { headers: { Cookie: opCookie } });
    const ov = await ovRes.json();
    assert.equal(ov.titulares, 2);
    assert.equal(ov.acompanhantes, 1);
    assert.equal(ov.totalHeads, 3);
    assert.equal(ov.criticalAllergies.length, 2);

    const pdfRes = await fetch(`${baseUrl}/api/campaigns/confra-buffet/buffet/kitchen-map.pdf`, { headers: { Cookie: opCookie } });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 4).toString(), "%PDF");

    const issueRes = await fetch(`${baseUrl}/api/campaigns/confra-buffet/buffet/vouchers/issue`, { method: "POST", headers: { Cookie: opCookie } });
    const issueBody = await issueRes.json();
    assert.equal(issueBody.createdCount, 2);
    const code = issueBody.campaign.buffetVouchers[0].code;

    const redeem1 = await fetch(`${baseUrl}/api/campaigns/confra-buffet/buffet/vouchers/redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ code }),
    });
    assert.equal(redeem1.status, 200);

    const redeem2 = await fetch(`${baseUrl}/api/campaigns/confra-buffet/buffet/vouchers/redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ code }),
    });
    assert.equal(redeem2.status, 409);
    assert.equal((await redeem2.json()).alreadyRedeemed, true);
  });

  it("blocks buffet endpoints when module is disabled", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns/oficina-no-buffet/buffet/overview`, { headers: { Cookie: opCookie } });
    assert.equal(res.status, 403);
  });
});
