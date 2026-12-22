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
import { registerPostEventRoutes } from "./postEventRoutes";

describe("Post-event routes: certificates & NPS", () => {
  let tmpDir: string;
  let server: Server;
  let baseUrl: string;
  let opCookie: string;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "evt-post-"));
    const store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    await store.saveCampaign({
      ...createSeedDstiCampaign(),
      slug: "oficina-cert",
      id: "cmp-oc",
      modules: createModulesFromPreset("oficina", {
        certificados: { enabled: true, minAttendancePercent: 75, workloadHours: 8 },
        nps: { enabled: true },
      }),
      participants: [
        { numero: 1, nome: "Mariana Presente", peso: 1, checkedIn: true },
        { numero: 2, nome: "Ausente Teste", peso: 1, checkedIn: false },
      ],
    });
    const env = { ORACLE_ENABLED: "false" };
    const token = await createSession({ idUsuario: 1, login: "op.pe", nome: "Op", role: "OPERADOR" }, "127.0.0.1", "test", env);
    opCookie = `${ORACLE_SESSION_COOKIE}=${token}`;
    const app = express();
    app.use(express.json());
    registerPostEventRoutes(app, { store, auditLogger: new AuditLogger(tmpDir), envResolver: () => env });
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("issues certificates only to eligible participants, streams PDF and validates publicly", async () => {
    const issueRes = await fetch(`${baseUrl}/api/campaigns/oficina-cert/certificates/issue`, { method: "POST", headers: { Cookie: opCookie } });
    assert.equal(issueRes.status, 201);
    const body = await issueRes.json();
    assert.equal(body.issuedCount, 1);
    const code = body.created[0].code;

    const pdfRes = await fetch(`${baseUrl}/api/campaigns/oficina-cert/certificates/${code}/pdf`);
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
    assert.equal(Buffer.from(await pdfRes.arrayBuffer()).subarray(0, 4).toString(), "%PDF");

    const valRes = await fetch(`${baseUrl}/api/certificates/validate/${code}`);
    assert.equal(valRes.status, 200);
    const val = await valRes.json();
    assert.equal(val.valid, true);
    assert.equal(val.participantNome, "Mariana Presente");

    const badRes = await fetch(`${baseUrl}/api/certificates/validate/PMM-CERT-INVALID`);
    assert.equal(badRes.status, 404);
  });

  it("accepts public NPS responses and computes summary", async () => {
    const p1 = await fetch(`${baseUrl}/api/campaigns/oficina-cert/nps`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ score: 5, comment: "Excelente!" }),
    });
    assert.equal(p1.status, 201);
    const p2 = await fetch(`${baseUrl}/api/campaigns/oficina-cert/nps`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ score: 4 }),
    });
    assert.equal(p2.status, 201);

    const sumRes = await fetch(`${baseUrl}/api/campaigns/oficina-cert/nps/summary`, { headers: { Cookie: opCookie } });
    const sum = await sumRes.json();
    assert.equal(sum.total, 2);
    assert.equal(sum.average, 4.5);
  });
});
