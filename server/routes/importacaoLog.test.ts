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
import { createSession, ORACLE_SESSION_COOKIE } from "../auth/oracleAuth";
import {
  buildFindImportacaoLogByIdsQuery,
  buildLookupImportacaoLogByCpfQuery,
  buildSearchImportacaoLogQuery,
  isNumericSearchTerm,
  type IImportacaoLogRepo,
  type ImportacaoLogRecord,
} from "../db/importacaoLogRepo";
import type { CampaignWsHub } from "../realtime/wsHub";
import { FileCampaignStore } from "../storage/campaignStore";
import {
  mergeImportedParticipants,
  registerImportacaoLogRoutes,
} from "./importacaoLog";

const MOCK_RECORDS: ImportacaoLogRecord[] = [
  {
    idImportacaoLog: 101,
    nome: "Maria Silva",
    cpf: "11122233344",
    matricula: "MAT-001",
    setor: "SEMAD",
    cargo: "Analista",
    telefone: "92999990001",
    situacao: "A0",
  },
  {
    idImportacaoLog: 102,
    nome: "João Souza",
    cpf: "55566677788",
    matricula: "mat-002",
    setor: "DSTI",
    cargo: "Desenvolvedor",
    telefone: "92999990002",
    situacao: "A0",
  },
  {
    idImportacaoLog: 103,
    nome: "Carla Oliveira",
    cpf: "99988877766",
    matricula: "MAT-003",
    setor: "RH",
    cargo: "Assistente",
    telefone: "92999990003",
    situacao: "A0",
  },
  {
    idImportacaoLog: 104,
    nome: "Carla Duplicada CPF",
    cpf: "99988877766",
    matricula: "MAT-004",
    setor: "RH",
    cargo: "Assistente",
    telefone: "",
    situacao: "I0",
  },
];

function assertAllBindsUsedInSql(sql: string, binds: Record<string, unknown>): void {
  for (const key of Object.keys(binds)) {
    const pattern = new RegExp(`:${key}\\b`);
    assert.equal(pattern.test(sql), true, `Bind :${key} not referenced in SQL:\n${sql}`);
  }
}

describe("importacaoLogRepo SQL query builders", () => {
  it("classifies numeric/CPF search terms accurately", () => {
    assert.equal(isNumericSearchTerm("123"), true);
    assert.equal(isNumericSearchTerm("123.456.789-01"), true);
    assert.equal(isNumericSearchTerm("12 34 56"), true);
    assert.equal(isNumericSearchTerm("12"), false);
    assert.equal(isNumericSearchTerm("Maria 123"), false);
    assert.equal(isNumericSearchTerm("SEMAD"), false);
  });

  it("builds deduplicated text search query with filters pushed before ROW_NUMBER()", () => {
    const { sql, binds } = buildSearchImportacaoLogQuery("SEMAD", {
      q: "Maria' OR 1=1 --",
      onlyActive: true,
      limit: 15,
    });

    assert.match(sql, /WITH filtered AS/i);
    assert.match(sql, /ROW_NUMBER\(\) OVER/i);
    assert.match(sql, /PARTITION BY NVL\(CPF, 'ID:' \|\| TO_CHAR\(ID_LOG\)\)/i);
    assert.equal(/REGEXP_REPLACE/i.test(sql), false);
    assert.equal(/CASE WHEN SITUACAO = 'A0'/i.test(sql), false);
    assert.ok(sql.indexOf("SITUACAO = 'A0'") > sql.indexOf("FROM SEMAD.IMPORTACAO_LOG"));
    assert.ok(sql.indexOf("SITUACAO = 'A0'") < sql.indexOf("WHERE rn = 1"));
    assert.match(sql, /UPPER\(NOME\) LIKE :termUpper/i);
    assert.match(sql, /UPPER\(TX_LOTACAO\) LIKE :termUpper/i);
    assert.match(sql, /FETCH FIRST :limit ROWS ONLY/i);
    assert.equal(sql.includes("Maria"), false);
    assert.equal(sql.includes("OR 1=1"), false);
    assert.equal(binds.termUpper, "%MARIA' OR 1=1 --%");
    assert.equal(binds.limit, 15);
    assertAllBindsUsedInSql(sql, binds);
  });

  it("builds exact 11-digit CPF search query using IX_IMPORTACAO_LOG_CPF", () => {
    const { sql, binds } = buildSearchImportacaoLogQuery("SEMAD", {
      q: "111.222.333-44",
      onlyActive: false,
      limit: 20,
    });

    assert.equal(/REGEXP_REPLACE/i.test(sql), false);
    const cteWhereClause = sql.slice(sql.indexOf("FROM SEMAD.IMPORTACAO_LOG"), sql.indexOf("SELECT ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO\n      FROM filtered"));
    assert.equal(/TX_MATRICULA/i.test(cteWhereClause), false);
    assert.match(sql, /ORDER BY CASE WHEN SITUACAO = 'A0' THEN 0 ELSE 1 END/i);
    assert.match(sql, /CPF IN \(:cpfExact, :cpfFormatted\)/i);
    assert.equal(binds.cpfExact, "11122233344");
    assert.equal(binds.cpfFormatted, "111.222.333-44");
    assert.equal(binds.limit, 20);
    assert.equal("termUpper" in binds, false);
    assertAllBindsUsedInSql(sql, binds);
  });

  it("respects searchScope=cpf_or_name for partial numeric and text queries", () => {
    const partialCpf = buildSearchImportacaoLogQuery("SEMAD", {
      q: "111.222",
      onlyActive: true,
      limit: 10,
      searchScope: "cpf_or_name",
    });
    assert.match(partialCpf.sql, /CPF LIKE :digitsPrefix ESCAPE '\\'/i);
    assert.equal(/UPPER\(TX_MATRICULA\) LIKE/i.test(partialCpf.sql), false);
    assert.equal(partialCpf.binds.digitsPrefix, "111222%");
    assert.equal("termUpper" in partialCpf.binds, false);
    assertAllBindsUsedInSql(partialCpf.sql, partialCpf.binds);

    const partialAll = buildSearchImportacaoLogQuery("SEMAD", {
      q: "111.222",
      onlyActive: true,
      limit: 10,
      searchScope: "all",
    });
    assert.match(partialAll.sql, /CPF LIKE :digitsPrefix ESCAPE '\\'/i);
    assert.match(partialAll.sql, /UPPER\(TX_MATRICULA\) LIKE :termUpper ESCAPE '\\'/i);
    assertAllBindsUsedInSql(partialAll.sql, partialAll.binds);

    const textOnlyName = buildSearchImportacaoLogQuery("SEMAD", {
      q: "Maria",
      onlyActive: true,
      limit: 10,
      searchScope: "cpf_or_name",
    });
    assert.match(textOnlyName.sql, /UPPER\(NOME\) LIKE :termUpper ESCAPE '\\'/i);
    assert.equal(/UPPER\(TX_LOTACAO\) LIKE/i.test(textOnlyName.sql), false);
    assertAllBindsUsedInSql(textOnlyName.sql, textOnlyName.binds);
  });

  it("builds lookupByCpf query using indexed CPF IN predicate", () => {
    const { sql, binds } = buildLookupImportacaoLogByCpfQuery("SEMAD", "111.222.333-44");
    assert.equal(/REGEXP_REPLACE/i.test(sql), false);
    assert.match(sql, /WHERE CPF IN \(:cpf, :cpfFormatted\)/i);
    assert.deepEqual(binds, { cpf: "11122233344", cpfFormatted: "111.222.333-44" });
    assertAllBindsUsedInSql(sql, binds);
  });

  it("builds findByIds query with deduplicated dynamic bind parameters", () => {
    const { sql, binds } = buildFindImportacaoLogByIdsQuery("SEMAD", [10, 20, 10]);
    assert.match(sql, /WHERE ID_LOG IN \(:id0, :id1\)/i);
    assert.deepEqual(binds, { id0: 10, id1: 20 });
    assertAllBindsUsedInSql(sql, binds);
  });
});

describe("mergeImportedParticipants", () => {
  it("deduplicates against existing CPF/matricula and within the batch", () => {
    const existing = [
      {
        numero: 5,
        nome: "Maria Já Cadastrada",
        cpf: "111.222.333-44",
        matricula: "OTHER",
        peso: 1,
        checkedIn: false,
      },
      {
        numero: 8,
        nome: "João Já Cadastrado",
        cpf: "00000000000",
        matricula: "MAT-002",
        peso: 1,
        checkedIn: false,
      },
    ];
    const nowIso = "2026-12-22T15:00:00.000Z";
    const result = mergeImportedParticipants(existing, MOCK_RECORDS, true, nowIso);

    assert.equal(result.added.length, 1);
    assert.equal(result.skippedCount, 3);
    assert.deepEqual(result.added[0], {
      numero: 9,
      nome: "Carla Oliveira",
      cpf: "99988877766",
      matricula: "MAT-003",
      setor: "RH",
      cargo: "Assistente",
      telefone: "92999990003",
      peso: 1,
      origemCadastro: "importacao_log",
      checkedIn: true,
      checkedInAt: nowIso,
    });
  });
});

describe("ImportacaoLog routes: RBAC, validation, Oracle fallback & import", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let noOracleServer: Server;
  let noOracleUrl: string;
  let store: FileCampaignStore;
  let auditLogger: AuditLogger;
  let operatorCookie: string;
  let adminCookie: string;
  let auditorCookie: string;
  const wsBroadcasts: string[] = [];

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-implog-test-"));
    store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    const seed = createSeedDstiCampaign();
    await store.saveCampaign({
      ...seed,
      participants: [
        {
          numero: 1,
          nome: "Maria Existente",
          cpf: "111.222.333-44",
          matricula: "EXT-1",
          setor: "SEMAD",
          peso: 1,
          checkedIn: false,
        },
        {
          numero: 2,
          nome: "João Existente",
          matricula: "MAT-002",
          setor: "DSTI",
          peso: 1,
          checkedIn: false,
        },
      ],
    });
    auditLogger = new AuditLogger(tmpDir);

    const env = { ORACLE_ENABLED: "false" };
    const opToken = await createSession(
      { idUsuario: 1, login: "OP_IMPLOG", nome: "Operador", role: "OPERADOR" },
      "127.0.0.1",
      "node-test",
      env
    );
    const adminToken = await createSession(
      { idUsuario: 2, login: "ADM_IMPLOG", nome: "Admin", role: "ADMIN" },
      "127.0.0.1",
      "node-test",
      env
    );
    const audToken = await createSession(
      { idUsuario: 3, login: "AUD_IMPLOG", nome: "Auditor", role: "AUDITOR" },
      "127.0.0.1",
      "node-test",
      env
    );
    operatorCookie = `${ORACLE_SESSION_COOKIE}=${opToken}`;
    adminCookie = `${ORACLE_SESSION_COOKIE}=${adminToken}`;
    auditorCookie = `${ORACLE_SESSION_COOKIE}=${audToken}`;

    const mockRepo: IImportacaoLogRepo = {
      async search(params) {
        const q = params.q.toLowerCase();
        return MOCK_RECORDS.filter((r) => {
          if (params.onlyActive && r.situacao !== "A0") return false;
          return r.nome.toLowerCase().includes(q) || r.setor.toLowerCase().includes(q);
        }).slice(0, params.limit);
      },
      async findByIds(ids) {
        return MOCK_RECORDS.filter((r) => ids.includes(r.idImportacaoLog));
      },
      async lookupByCpf(cpf) {
        return MOCK_RECORDS.find((r) => r.cpf === cpf) ?? null;
      },
    };
    const fakeWsHub = {
      broadcastCampaignUpdated: (cmp: { slug: string }) => wsBroadcasts.push(cmp.slug),
    } as unknown as CampaignWsHub;

    const app = express();
    app.use(express.json());
    registerImportacaoLogRoutes(app, {
      store,
      auditLogger,
      wsHub: fakeWsHub,
      envResolver: () => env,
      repo: mockRepo,
    });
    httpServer = createServer(app);
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

    const noOracleApp = express();
    noOracleApp.use(express.json());
    registerImportacaoLogRoutes(noOracleApp, {
      store,
      auditLogger,
      envResolver: () => ({ ORACLE_ENABLED: "false" }),
    });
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

  it("returns 401 without session on search and import", async () => {
    const searchRes = await fetch(`${baseUrl}/api/importacao-log/search?q=maria`);
    assert.equal(searchRes.status, 401);
    assert.equal((await searchRes.json()).error.code, "AUTH_REQUIRED");

    const importRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/import-from-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idImportacaoLogList: [101] }),
    });
    assert.equal(importRes.status, 401);
    assert.equal((await importRes.json()).error.code, "AUTH_REQUIRED");
  });

  it("returns 403 for AUDITOR on search and import", async () => {
    const searchRes = await fetch(`${baseUrl}/api/importacao-log/search?q=maria`, {
      headers: { Cookie: auditorCookie },
    });
    assert.equal(searchRes.status, 403);
    assert.equal((await searchRes.json()).error.code, "FORBIDDEN");

    const importRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/import-from-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: auditorCookie },
      body: JSON.stringify({ idImportacaoLogList: [101] }),
    });
    assert.equal(importRes.status, 403);
    assert.equal((await importRes.json()).error.code, "FORBIDDEN");
  });

  it("returns 400 for invalid search query or import body", async () => {
    const shortQ = await fetch(`${baseUrl}/api/importacao-log/search?q=ab`, {
      headers: { Cookie: operatorCookie },
    });
    assert.equal(shortQ.status, 400);
    assert.equal((await shortQ.json()).error.code, "INVALID_SEARCH_QUERY");

    const paddedShortQ = await fetch(`${baseUrl}/api/importacao-log/search?q=%20%20a%20`, {
      headers: { Cookie: operatorCookie },
    });
    assert.equal(paddedShortQ.status, 400);

    const badLimit = await fetch(`${baseUrl}/api/importacao-log/search?q=maria&limit=99`, {
      headers: { Cookie: operatorCookie },
    });
    assert.equal(badLimit.status, 400);

    const badBool = await fetch(`${baseUrl}/api/importacao-log/search?q=maria&onlyActive=maybe`, {
      headers: { Cookie: operatorCookie },
    });
    assert.equal(badBool.status, 400);

    const emptyList = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/import-from-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ idImportacaoLogList: [] }),
    });
    assert.equal(emptyList.status, 400);
    assert.equal((await emptyList.json()).error.code, "INVALID_IMPORT_REQUEST");
  });

  it("returns 503 ORACLE_NOT_CONFIGURED when Oracle is disabled", async () => {
    const searchRes = await fetch(`${noOracleUrl}/api/importacao-log/search?q=maria`, {
      headers: { Cookie: operatorCookie },
    });
    assert.equal(searchRes.status, 503);
    assert.equal((await searchRes.json()).error.code, "ORACLE_NOT_CONFIGURED");

    const importRes = await fetch(`${noOracleUrl}/api/campaigns/dsti-2026/participants/import-from-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ idImportacaoLogList: [101] }),
    });
    assert.equal(importRes.status, 503);
    assert.equal((await importRes.json()).error.code, "ORACLE_NOT_CONFIGURED");
  });

  it("searches with OPERADOR and ADMIN respecting onlyActive", async () => {
    const activeRes = await fetch(`${baseUrl}/api/importacao-log/search?q=carla&onlyActive=true`, {
      headers: { Cookie: operatorCookie },
    });
    assert.equal(activeRes.status, 200);
    const activeBody = await activeRes.json();
    assert.equal(activeBody.items.length, 1);
    assert.equal(activeBody.items[0].idImportacaoLog, 103);

    const allRes = await fetch(`${baseUrl}/api/importacao-log/search?q=carla&onlyActive=false`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(allRes.status, 200);
    const allBody = await allRes.json();
    assert.equal(allBody.items.length, 2);
  });

  it("imports non-duplicate records, broadcasts WS, and logs audit entry", async () => {
    wsBroadcasts.length = 0;
    const res = await fetch(`${baseUrl}/api/campaigns/dsti-2026/participants/import-from-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({
        idImportacaoLogList: [101, 102, 103, 104],
        checkedIn: true,
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.addedCount, 1);
    assert.equal(body.skippedCount, 3);
    assert.equal(body.added[0].numero, 3);
    assert.equal(body.added[0].nome, "Carla Oliveira");
    assert.equal(body.added[0].origemCadastro, "importacao_log");
    assert.equal(body.added[0].peso, 1);
    assert.equal(body.added[0].checkedIn, true);
    assert.ok(body.added[0].checkedInAt);
    assert.equal(body.campaign.participants.length, 3);
    assert.deepEqual(wsBroadcasts, ["dsti-2026"]);

    const auditEntries = await auditLogger.query({
      eventSlug: "dsti-2026",
      action: "PARTICIPANT_IMPORTED_FROM_LOG",
    });
    assert.equal(auditEntries.length, 1);
    assert.equal(auditEntries[0].login, "OP_IMPLOG");
    assert.deepEqual(auditEntries[0].after, {
      requestedIds: [101, 102, 103, 104],
      addedCount: 1,
      skippedCount: 3,
      checkedIn: true,
      addedNumeros: [3],
    });
  });

  it("returns 404 when importing into an unknown campaign", async () => {
    const res = await fetch(`${baseUrl}/api/campaigns/inexistente/participants/import-from-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({ idImportacaoLogList: [101] }),
    });
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error.code, "NOT_FOUND");
  });
});
