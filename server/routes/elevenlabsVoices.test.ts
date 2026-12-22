import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { FileCampaignStore } from "../storage/campaignStore";
import { FileSettingsStore } from "../storage/settingsStore";
import { createSession, ORACLE_SESSION_COOKIE } from "../auth/oracleAuth";
import { registerRoutes } from "../routes";

describe("ElevenLabs Voice Management API routes", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let adminCookie: string;
  let upstreamMode: "ok" | "free_plan_402" = "ok";
  let lastCloneForm: FormData | null = null;
  let lastDeletedVoiceId: string | null = null;
  const secretKey = "sk_eleven_super_secret_key_9999";

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-eleven-voices-"));
    const app = express();
    app.use(express.json());
    httpServer = createServer(app);

    const store = new FileCampaignStore(tmpDir);
    const settingsStore = new FileSettingsStore(tmpDir);
    const authEnv = { ORACLE_ENABLED: "false" };
    const token = await createSession(
      { idUsuario: 1, login: "ADMIN_VOICES", nome: "Admin", role: "ADMIN" },
      "127.0.0.1",
      "node-test",
      authEnv
    );
    adminCookie = `${ORACLE_SESSION_COOKIE}=${token}`;

    await registerRoutes(httpServer, app, {
      store,
      settingsStore,
      enableWebSocket: false,
      ttsEnv: {},
      authEnv,
      elevenlabsFetch: async (input, init) => {
        const url = String(input);
        const method = init?.method ?? "GET";

        if (url.endsWith("/v1/voices") && method === "GET") {
          return new Response(
            JSON.stringify({
              voices: [
                {
                  voice_id: "JBFqnCBsd6RMkjVDRZzb",
                  name: "George",
                  category: "premade",
                  preview_url: "https://cdn.example/george.mp3",
                  labels: { language: "en" },
                },
                {
                  voice_id: "CustomVoice987654",
                  name: "Botelinho Oficial",
                  category: "cloned",
                  preview_url: "https://cdn.example/botelinho.mp3",
                  labels: { language: "pt" },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }

        if (url.endsWith("/v1/user/subscription") && method === "GET") {
          return new Response(
            JSON.stringify({
              tier: upstreamMode === "free_plan_402" ? "free" : "creator",
              status: "active",
              character_count: 1500,
              character_limit: 100000,
              voice_limit: 30,
              can_use_instant_voice_cloning: upstreamMode !== "free_plan_402",
              can_use_professional_voice_cloning: false,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }

        if (url.endsWith("/v1/voices/add") && method === "POST") {
          if (upstreamMode === "free_plan_402") {
            return new Response(
              JSON.stringify({
                detail: {
                  status: "paid_plan_required",
                  message: `Blocked ${secretKey}`,
                },
              }),
              { status: 402, headers: { "Content-Type": "application/json" } }
            );
          }
          lastCloneForm = init?.body instanceof FormData ? init.body : null;
          return new Response(
            JSON.stringify({ voice_id: "ClonedNewVoice123", requires_verification: false }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }

        if (url.includes("/v1/voices/") && method === "DELETE") {
          lastDeletedVoiceId = decodeURIComponent(url.split("/v1/voices/")[1] ?? "");
          return new Response(JSON.stringify({ status: "ok" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        return new Response("Not found", { status: 404 });
      },
    });

    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    httpServer.closeAllConnections?.();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("returns 400 when ELEVENLABS_API_KEY is missing, then lists voices and subscription after saving key without leaking secret", async () => {
    const unauthRes = await fetch(`${baseUrl}/api/settings/elevenlabs/voices`);
    assert.equal(unauthRes.status, 401);

    const missingVoices = await fetch(`${baseUrl}/api/settings/elevenlabs/voices`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(missingVoices.status, 400);
    const missingData = await missingVoices.json();
    assert.equal(missingData.error.code, "ELEVENLABS_NOT_CONFIGURED");

    const patchRes = await fetch(`${baseUrl}/api/settings/integrations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        elevenlabsApiKey: secretKey,
        elevenlabsVoiceId: "CustomVoice987654",
      }),
    });
    assert.equal(patchRes.status, 200);

    const voicesRes = await fetch(`${baseUrl}/api/settings/elevenlabs/voices`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(voicesRes.status, 200);
    const voicesText = await voicesRes.text();
    assert.equal(voicesText.includes(secretKey), false);
    const voicesJson = JSON.parse(voicesText);
    assert.equal(voicesJson.ok, true);
    assert.equal(voicesJson.voices.length, 2);
    assert.equal(voicesJson.voices[0].voiceId, "CustomVoice987654");
    assert.equal(voicesJson.voices[0].isCustom, true);

    const subRes = await fetch(`${baseUrl}/api/settings/elevenlabs/subscription`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(subRes.status, 200);
    const subJson = await subRes.json();
    assert.equal(subJson.ok, true);
    assert.equal(subJson.subscription.isFreeTier, false);
    assert.equal(subJson.subscription.canUseInstantVoiceCloning, true);
  });

  it("validates multipart clone uploads, forwards multiple audio files, and maps 402 without leaking key", async () => {
    // 0 files rejected
    const emptyForm = new FormData();
    emptyForm.append("name", "Voz Teste");
    const noFilesRes = await fetch(`${baseUrl}/api/settings/elevenlabs/voices/clone`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: emptyForm,
    });
    assert.equal(noFilesRes.status, 400);

    // Invalid extension rejected
    const badExtForm = new FormData();
    badExtForm.append("name", "Voz Teste");
    badExtForm.append(
      "files",
      new File([Buffer.from("MZ...")], "malware.exe", { type: "audio/mpeg" })
    );
    const badExtRes = await fetch(`${baseUrl}/api/settings/elevenlabs/voices/clone`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: badExtForm,
    });
    assert.equal(badExtRes.status, 400);

    // Empty 0-byte file rejected
    const zeroByteForm = new FormData();
    zeroByteForm.append("name", "Voz Teste");
    zeroByteForm.append("files", new File([], "empty.mp3", { type: "audio/mpeg" }));
    const zeroRes = await fetch(`${baseUrl}/api/settings/elevenlabs/voices/clone`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: zeroByteForm,
    });
    assert.equal(zeroRes.status, 400);

    // Valid 2-file upload (.mp3 + .webm)
    const validForm = new FormData();
    validForm.append("name", "Apresentador PMM");
    validForm.append("description", "Voz animada do sorteio");
    validForm.append("removeBackgroundNoise", "true");
    validForm.append("files", new File([Buffer.from("fake-mp3-data")], "amostra1.mp3", { type: "audio/mpeg" }));
    validForm.append("files", new File([Buffer.from("fake-webm-data")], "gravacao.webm", { type: "audio/webm" }));

    const okCloneRes = await fetch(`${baseUrl}/api/settings/elevenlabs/voices/clone`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: validForm,
    });
    assert.equal(okCloneRes.status, 201);
    const cloneData = await okCloneRes.json();
    assert.equal(cloneData.ok, true);
    assert.equal(cloneData.voiceId, "ClonedNewVoice123");
    assert.ok(lastCloneForm);
    assert.equal(lastCloneForm.get("name"), "Apresentador PMM");
    assert.equal(lastCloneForm.getAll("files").length, 2);

    // Upstream 402 mapped cleanly without secret leak
    upstreamMode = "free_plan_402";
    const freeForm = new FormData();
    freeForm.append("name", "Voz Free");
    freeForm.append("files", new File([Buffer.from("fake-mp3")], "amostra.mp3", { type: "audio/mpeg" }));
    const freeRes = await fetch(`${baseUrl}/api/settings/elevenlabs/voices/clone`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: freeForm,
    });
    assert.equal(freeRes.status, 402);
    const freeText = await freeRes.text();
    assert.equal(freeText.includes(secretKey), false);
    upstreamMode = "ok";
  });

  it("rejects malformed voiceId on DELETE and clears active saved voice slots when deleted", async () => {
    const badDelete = await fetch(`${baseUrl}/api/settings/elevenlabs/voices/..%2Fadmin`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(badDelete.status, 400);

    const delRes = await fetch(`${baseUrl}/api/settings/elevenlabs/voices/CustomVoice987654`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.ok, true);
    assert.equal(delJson.deleted, true);
    assert.equal(delJson.voiceId, "CustomVoice987654");
    assert.deepEqual(delJson.clearedSlots, ["default"]);
    assert.equal(lastDeletedVoiceId, "CustomVoice987654");

    // Verify settings status cleared the saved voiceId override
    const settingsRes = await fetch(`${baseUrl}/api/settings/integrations`, {
      headers: { Cookie: adminCookie },
    });
    const settingsJson = await settingsRes.json();
    assert.equal(settingsJson.elevenlabs.voiceId, "gSqboHdAD2Dx46dcFbVS");
    assert.equal(settingsJson.elevenlabs.voiceIdSource, "default");
  });
});
