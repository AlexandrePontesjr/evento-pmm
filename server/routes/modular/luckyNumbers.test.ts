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
import { registerLuckyNumberRoutes } from "./luckyNumberRoutes";
import { ensureAutoLuckyNumber } from "./luckyNumberGenerator";

describe("Lucky numbers generator & routes", () => {
  let tmpDir: string;
  let server: Server;
  let baseUrl: string;
  let opCookie: string;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "evt-lucky-"));
    const store = new FileCampaignStore(tmpDir);
    await store.ensureInitialized();
    await store.saveCampaign({
      ...createSeedDstiCampaign(),
      slug: "confra-lucky",
      id: "cmp-lck",
      modules: createModulesFromPreset("confra", {
        sorteio: { enabled: true, luckyNumberEnabled: true, luckyPrefix: "CF-", luckyMode: "sequencial", autoGenerateOnCheckin: true },
      }),
      participants: [
        { numero: 1, nome: "Mariana", setor: "DSTI", peso: 1, checkedIn: true },
        { numero: 2, nome: "Carlos", setor: "SEMAD", peso: 1, checkedIn: true },
      ],
    });
    const env = { ORACLE_ENABLED: "false" };
    const token = await createSession({ idUsuario: 1, login: "op.lck", nome: "Op", role: "OPERADOR" }, "127.0.0.1", "test", env);
    opCookie = `${ORACLE_SESSION_COOKIE}=${token}`;
    const app = express();
    app.use(express.json());
    registerLuckyNumberRoutes(app, { store, auditLogger: new AuditLogger(tmpDir), envResolver: () => env });
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("auto-generates unique sequential lucky number idempotently", () => {
    const base = {
      ...createSeedDstiCampaign(),
      modules: createModulesFromPreset("confra", { sorteio: { enabled: true, luckyPrefix: "A-", luckyMode: "sequencial", autoGenerateOnCheckin: true } }),
      participants: [{ numero: 1, nome: "Ana", peso: 1, checkedIn: true }],
    };
    const once = ensureAutoLuckyNumber(base, 1);
    const twice = ensureAutoLuckyNumber(once, 1);
    assert.equal(once.luckyNumbers?.length, 1);
    assert.equal(twice.luckyNumbers?.length, 1);
    assert.equal(once.participants[0].numeroSorte, "A-0001");
  });

  it("generates batch numbers and transitions print/reprint/invalid status", async () => {
    const genRes = await fetch(`${baseUrl}/api/campaigns/confra-lucky/lucky-numbers/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ mode: "batch_checked_in" }),
    });
    assert.equal(genRes.status, 201);
    const genBody = await genRes.json();
    assert.equal(genBody.created.length, 2);
    assert.notEqual(genBody.created[0].code, genBody.created[1].code);
    const id = genBody.created[0].id;

    const impRes = await fetch(`${baseUrl}/api/campaigns/confra-lucky/lucky-numbers/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ status: "impresso" }),
    });
    assert.equal(impRes.status, 200);
    assert.equal((await impRes.json()).luckyNumber.printCount, 1);

    const invRes = await fetch(`${baseUrl}/api/campaigns/confra-lucky/lucky-numbers/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ status: "invalidado", invalidatedReason: "Perda" }),
    });
    assert.equal(invRes.status, 200);
    assert.equal((await invRes.json()).stats.invalidado, 1);
  });
});
