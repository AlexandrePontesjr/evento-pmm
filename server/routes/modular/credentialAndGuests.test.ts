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
import { registerCredentialAndGuestRoutes } from "./credentialRoutes";

describe("Credential, Badges, Companions & LBI routes", () => {
  let tmpDir: string;
  let server: Server;
  let baseUrl: string;
  let opCookie: string;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "evt-cred-lbi-"));
    const store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    await store.saveCampaign({
      ...createSeedDstiCampaign(),
      slug: "evento-vip",
      id: "cmp-vip",
      modules: createModulesFromPreset("confra", {
        acessibilidade: { enabled: true },
        convidados: { enabled: true, maxCompanions: 2 },
      }),
      participants: [
        { numero: 1, nome: "Mariana Costa", cpf: "12345678901", setor: "DSTI", peso: 1, checkedIn: true },
      ],
    });
    await store.saveCampaign({
      ...createSeedDstiCampaign(),
      slug: "oficina-sem-lbi",
      id: "cmp-nolbi",
      modules: createModulesFromPreset("oficina"),
      participants: [{ numero: 1, nome: "João", peso: 1, checkedIn: true }],
    });

    const env = { ORACLE_ENABLED: "false" };
    const token = await createSession({ idUsuario: 1, login: "op.test", nome: "Op", role: "OPERADOR" }, "127.0.0.1", "test", env);
    opCookie = `${ORACLE_SESSION_COOKIE}=${token}`;
    const app = express();
    app.use(express.json());
    registerCredentialAndGuestRoutes(app, { store, auditLogger: new AuditLogger(tmpDir), envResolver: () => env });
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("returns public credential without leaking CPF", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns/evento-vip/credential?numero=1`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.participant.nome, "Mariana Costa");
    assert.equal("cpf" in body.participant, false);
    assert.ok(body.participant.badgeCode.startsWith("PMM-CRED-"));
  });

  it("updates badge category and prints batch", async () => {
    const patchRes = await fetch(`${baseUrl}/api/campaigns/evento-vip/participants/1/credential`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ categoria: "VIP", mesa: "04" }),
    });
    assert.equal(patchRes.status, 200);
    const batchRes = await fetch(`${baseUrl}/api/campaigns/evento-vip/badges/print-batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({}),
    });
    assert.equal(batchRes.status, 200);
    assert.equal((await batchRes.json()).printedCount, 1);
  });

  it("enforces maxCompanions limit and individual companion check-in", async () => {
    const add1 = await fetch(`${baseUrl}/api/campaigns/evento-vip/participants/1/companions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ nome: "Carlos Lima", categoria: "VIP" }),
    });
    assert.equal(add1.status, 201);
    const compId = (await add1.json()).campaign.participants[0].acompanhantes[0].id;

    const add2 = await fetch(`${baseUrl}/api/campaigns/evento-vip/participants/1/companions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ nome: "Ana Paula" }),
    });
    assert.equal(add2.status, 201);

    const add3 = await fetch(`${baseUrl}/api/campaigns/evento-vip/participants/1/companions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ nome: "Excesso" }),
    });
    assert.equal(add3.status, 400);

    const chk = await fetch(`${baseUrl}/api/campaigns/evento-vip/participants/1/companions/${compId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ checkedIn: true }),
    });
    assert.equal(chk.status, 200);
    assert.equal((await chk.json()).campaign.participants[0].acompanhantes[0].checkedIn, true);
  });

  it("persists LBI summary and blocks when module is disabled", async () => {
    const lbiPatch = await fetch(`${baseUrl}/api/campaigns/evento-vip/participants/1/accessibility`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ items: ["Libras", "Assento reservado"] }),
    });
    assert.equal(lbiPatch.status, 200);

    const sumRes = await fetch(`${baseUrl}/api/campaigns/evento-vip/operational/lbi-summary`, {
      headers: { Cookie: opCookie },
    });
    assert.equal(sumRes.status, 200);
    assert.equal((await sumRes.json()).totalWithNeeds, 1);

    const blocked = await fetch(`${baseUrl}/api/campaigns/oficina-sem-lbi/operational/lbi-summary`, {
      headers: { Cookie: opCookie },
    });
    assert.equal(blocked.status, 403);
  });
});
