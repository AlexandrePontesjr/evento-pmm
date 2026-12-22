import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createModulesFromPreset, createSeedDstiCampaign } from "@shared/campaignSchema";
import { AuditLogger } from "../audit/auditLogger";
import { ORACLE_SESSION_COOKIE, createSession } from "../auth/oracleAuth";
import { FileCampaignStore } from "../storage/campaignStore";
import { registerReportRoutes } from "./reports";

describe("Dynamic modular reports (Excel & PDF)", () => {
  let tmpDir: string;
  let server: Server;
  let baseUrl: string;
  let opCookie: string;
  let auditLogger: AuditLogger;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "evt-reports-"));
    const store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    const legacy = createSeedDstiCampaign();
    delete (legacy as { modules?: unknown }).modules;
    await store.saveCampaign({
      ...legacy,
      participants: [{ numero: 1, nome: "Legado", tamanhoBlusa: "M", possuiAlergia: true, alergiaIntolerancia: "Leite", peso: 1, checkedIn: true }],
    });
    await store.saveCampaign({
      ...createSeedDstiCampaign(),
      slug: "oficina-rel",
      id: "cmp-or",
      modules: createModulesFromPreset("oficina"),
      participants: [{ numero: 1, nome: "Aluno", peso: 1, checkedIn: true }],
    });
    auditLogger = new AuditLogger(tmpDir);
    const env = { ORACLE_ENABLED: "false" };
    const token = await createSession({ idUsuario: 1, login: "op.rep", nome: "Op", role: "OPERADOR" }, "127.0.0.1", "test", env);
    opCookie = `${ORACLE_SESSION_COOKIE}=${token}`;
    const app = express();
    registerReportRoutes(app, store, auditLogger, () => env);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("includes only active module sheets in Excel for oficina preset", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns/oficina-rel/reports/excel`, { headers: { Cookie: opCookie } });
    assert.equal(res.status, 200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await res.arrayBuffer());
    const names = wb.worksheets.map((w) => w.name);
    assert.deepEqual(names, ["Resumo", "Participantes", "Certificados", "NPS"]);
    assert.equal(names.includes("Blusas"), false);
    assert.equal(names.includes("Buffet e Alergias"), false);
    assert.equal(names.includes("Sorteios"), false);
  });

  it("preserves legacy sheets for dsti-2026 without modules and audits export", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns/dsti-2026/reports/excel`, { headers: { Cookie: opCookie } });
    assert.equal(res.status, 200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await res.arrayBuffer());
    const names = wb.worksheets.map((w) => w.name);
    assert.ok(names.includes("Blusas"));
    assert.ok(names.includes("Buffet e Alergias"));
    assert.ok(names.includes("Convidados"));
    assert.ok(names.includes("Sorteios"));

    const pdfRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/reports/pdf`, { headers: { Cookie: opCookie } });
    assert.equal(pdfRes.status, 200);
    assert.equal(Buffer.from(await pdfRes.arrayBuffer()).subarray(0, 4).toString(), "%PDF");

    const logs = await auditLogger.query({ eventSlug: "dsti-2026", action: "REPORT_EXPORT_EXCEL" });
    assert.equal(logs.length, 1);
  });
});
