import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createSeedDstiCampaign } from "@shared/campaignSchema";
import { AuditLogger } from "../audit/auditLogger";
import type { IImportacaoLogRepo, ImportacaoLogRecord } from "../db/importacaoLogRepo";
import { FileCampaignStore } from "../storage/campaignStore";
import { registerPreRegistrationRoutes } from "./preRegistration";

const MOCK_RECORDS: ImportacaoLogRecord[] = [
  {
    idImportacaoLog: 501,
    nome: "Ana Paula Lima",
    cpf: "12345678901",
    matricula: "001.234-5 A",
    setor: "SEMAD/DSTI",
    cargo: "Analista de Sistemas",
    telefone: "92999991111",
    situacao: "A0",
  },
  {
    idImportacaoLog: 502,
    nome: "Ana Maria Souza",
    cpf: "98765432100",
    matricula: "002.345-6 B",
    setor: "SEMED",
    cargo: "Professora",
    telefone: "92999992222",
    situacao: "A0",
  },
];

describe("PreRegistration routes: lookup by CPF or name and simplified pre-register", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let noOracleServer: Server;
  let noOracleUrl: string;
  let store: FileCampaignStore;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-prereg-test-"));
    store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    await store.saveCampaign({ ...createSeedDstiCampaign(), participants: [] });
    const auditLogger = new AuditLogger(tmpDir);

    const mockRepo: IImportacaoLogRepo = {
      async search(params) {
        assert.equal(params.searchScope, "cpf_or_name");
        const q = params.q.toLowerCase();
        return MOCK_RECORDS.filter((r) => r.nome.toLowerCase().includes(q) || r.cpf.startsWith(q.replace(/\D/g, "")));
      },
      async findByIds(ids) {
        return MOCK_RECORDS.filter((r) => ids.includes(r.idImportacaoLog));
      },
      async lookupByCpf(cpf) {
        return MOCK_RECORDS.find((r) => r.cpf === cpf) ?? null;
      },
    };

    const app = express();
    app.use(express.json());
    registerPreRegistrationRoutes(app, store, auditLogger, undefined, () => ({ ORACLE_ENABLED: "false" }), mockRepo);
    httpServer = createServer(app);
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

    const noOracleRepo: IImportacaoLogRepo = {
      async search() { return null; },
      async findByIds() { return null; },
      async lookupByCpf() { return null; },
    };
    const noOracleApp = express();
    noOracleApp.use(express.json());
    registerPreRegistrationRoutes(noOracleApp, store, auditLogger, undefined, () => ({ ORACLE_ENABLED: "false" }), noOracleRepo);
    noOracleServer = createServer(noOracleApp);
    await new Promise<void>((resolve) => noOracleServer.listen(0, "127.0.0.1", resolve));
    noOracleUrl = `http://127.0.0.1:${(noOracleServer.address() as AddressInfo).port}`;
  });

  after(async () => {
    httpServer.closeAllConnections?.();
    noOracleServer.closeAllConnections?.();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await new Promise<void>((resolve) => noOracleServer.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("rejects short lookup queries with 400", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns/dsti-2026/lookup?q=an`);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, "INVALID_LOOKUP_QUERY");
  });

  it("returns masked CPF list when searching by name and handles Oracle offline", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns/dsti-2026/lookup?q=Ana`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.mode, "search");
    assert.equal(body.oracleAvailable, true);
    assert.equal(body.items.length, 2);
    assert.equal(body.items[0].cpfMasked, "***.456.789-**");
    assert.equal("cpf" in body.items[0], false);

    const offlineRes = await fetch(`${noOracleUrl}/api/campaigns/dsti-2026/lookup?q=Ana`);
    assert.equal(offlineRes.status, 200);
    const offlineBody = await offlineRes.json();
    assert.equal(offlineBody.mode, "search");
    assert.equal(offlineBody.oracleAvailable, false);
    assert.deepEqual(offlineBody.items, []);
  });

  it("resolves exact CPF lookup with masked item", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns/dsti-2026/lookup?q=123.456.789-01`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.mode, "cpf");
    assert.equal(body.oracleAvailable, true);
    assert.equal(body.items.length, 1);
    assert.equal(body.items[0].idImportacaoLog, 501);
    assert.equal(body.items[0].cpfMasked, "***.456.789-**");
    assert.equal("cpf" in body.items[0], false);
    assert.equal(body.alreadyRegistered, false);
  });

  it("enriches CPF/matricula/setor/cargo from idImportacaoLog and updates on resubmit", async () => {
    const first = await fetch(`${baseUrl}/api/campaigns/dsti-2026/pre-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Ana Paula Lima",
        telefone: "92988887777",
        tamanhoBlusa: "M",
        modelagemBlusa: "BABY_LOOK",
        possuiAlergia: true,
        alergiaIntolerancia: "Lactose",
        restricaoAlimentar: "Sem açúcar",
        possuiAcompanhante: true,
        nomeAcompanhante: "João Lima",
        consentimentoLgpd: true,
        idImportacaoLog: 501,
      }),
    });
    assert.equal(first.status, 201);
    const firstBody = await first.json();
    assert.equal(firstBody.ok, true);
    assert.equal(firstBody.updated, false);
    assert.equal(firstBody.participant.setor, "SEMAD/DSTI");
    assert.equal(firstBody.participant.possuiAcompanhante, true);

    const storedAfterFirst = await store.getCampaignBySlug("dsti-2026");
    assert.equal(storedAfterFirst?.participants.length, 1);
    assert.equal(storedAfterFirst?.participants[0].cpf, "12345678901");
    assert.equal(storedAfterFirst?.participants[0].matricula, "001.234-5 A");
    assert.equal(storedAfterFirst?.participants[0].cargo, "Analista de Sistemas");
    assert.equal(storedAfterFirst?.participants[0].possuiAcompanhante, true);
    assert.equal(storedAfterFirst?.participants[0].nomeAcompanhante, "João Lima");

    const lookupExisting = await fetch(`${baseUrl}/api/campaigns/dsti-2026/lookup?q=12345678901`);
    assert.equal(lookupExisting.status, 200);
    const lookupBody = await lookupExisting.json();
    assert.equal(lookupBody.alreadyRegistered, true);
    assert.equal(lookupBody.existingParticipant.possuiAcompanhante, true);
    assert.equal(lookupBody.existingParticipant.nomeAcompanhante, "João Lima");

    const second = await fetch(`${baseUrl}/api/campaigns/dsti-2026/pre-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Ana Paula Lima",
        telefone: "92977776666",
        tamanhoBlusa: "G",
        modelagemBlusa: "BABY_LOOK",
        possuiAlergia: false,
        consentimentoLgpd: true,
        idImportacaoLog: 501,
      }),
    });
    assert.equal(second.status, 200);
    const secondBody = await second.json();
    assert.equal(secondBody.updated, true);
    const storedAfterSecond = await store.getCampaignBySlug("dsti-2026");
    assert.equal(storedAfterSecond?.participants.length, 1);
    assert.equal(storedAfterSecond?.participants[0].tamanhoBlusa, "G");
    assert.equal(storedAfterSecond?.participants[0].telefone, "92977776666");
  });

  it("allows manual pre-register without CPF and rejects allergy without detail", async () => {
    const missingDetail = await fetch(`${baseUrl}/api/campaigns/dsti-2026/pre-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Carlos Manual",
        tamanhoBlusa: "G",
        modelagemBlusa: "UNISSEX",
        possuiAlergia: true,
        consentimentoLgpd: true,
      }),
    });
    assert.equal(missingDetail.status, 400);
    assert.equal((await missingDetail.json()).error.code, "ALLERGY_DETAILS_REQUIRED");

    const okRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/pre-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: "Carlos Manual",
        telefone: "92911112222",
        tamanhoBlusa: "GG",
        modelagemBlusa: "UNISSEX",
        possuiAlergia: false,
        restricaoAlimentar: "Vegetariano",
        consentimentoLgpd: true,
      }),
    });
    assert.equal(okRes.status, 201);
    const okBody = await okRes.json();
    assert.equal(okBody.participant.nome, "Carlos Manual");
    assert.equal(okBody.participant.tamanhoBlusa, "GG");
  });

  it("supports conditional validation based on active modules", async () => {
    const { createModulesFromPreset } = await import("@shared/campaignSchema");
    const oficina = {
      ...createSeedDstiCampaign(),
      slug: "oficina-cond",
      id: "cmp-oficina-cond",
      modules: createModulesFromPreset("oficina"),
      participants: [],
    };
    await store.saveCampaign(oficina);

    const pubRes = await fetch(`${baseUrl}/api/campaigns/oficina-cond/public-config`);
    assert.equal(pubRes.status, 200);
    const pub = await pubRes.json();
    assert.equal(pub.modules.kits.enabled, false);

    const okRes = await fetch(`${baseUrl}/api/campaigns/oficina-cond/pre-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: "Pedro Almeida", consentimentoLgpd: true }),
    });
    assert.equal(okRes.status, 201);

    const failRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/pre-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: "Sem Blusa Teste", consentimentoLgpd: true }),
    });
    assert.equal(failRes.status, 400);
    assert.equal((await failRes.json()).error.code, "SHIRT_SIZE_REQUIRED");

    const closed = {
      ...createSeedDstiCampaign(),
      slug: "inscricao-fechada",
      id: "cmp-closed",
      modules: createModulesFromPreset("cerimonia"),
      participants: [],
    };
    await store.saveCampaign(closed);
    const closedRes = await fetch(`${baseUrl}/api/campaigns/inscricao-fechada/pre-register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: "Teste Fechado", consentimentoLgpd: true }),
    });
    assert.equal(closedRes.status, 403);
    assert.equal((await closedRes.json()).error.code, "MODULE_DISABLED");
  });
});
