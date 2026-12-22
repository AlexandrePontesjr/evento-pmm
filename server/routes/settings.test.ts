import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { FileCampaignStore } from "../storage/campaignStore";
import { FileSettingsStore, maskSecret } from "../storage/settingsStore";
import { createSession, ORACLE_SESSION_COOKIE } from "../auth/oracleAuth";
import { registerRoutes } from "../routes";

describe("FileSettingsStore", () => {
  it("masks secrets, persists atomically, overrides env, and reverts on clear", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-settings-unit-"));
    try {
      assert.equal(maskSecret(undefined), undefined);
      assert.equal(maskSecret("abc"), "••••");
      assert.equal(maskSecret("sk_test_987654"), "••••7654");

      const store = new FileSettingsStore(dir);
      await store.ensureLoaded();

      const baseEnv = {
        TRIPO_API_KEY: "env_tripo_1111",
        ELEVENLABS_API_KEY: "env_eleven_2222",
        ELEVENLABS_BOTELHINHO_ID: "envVoiceId123",
      };

      const initialStatus = store.getPublicStatus(baseEnv);
      assert.equal(initialStatus.tripo.configured, true);
      assert.equal(initialStatus.tripo.source, "env");
      assert.equal(initialStatus.tripo.maskedKey, "••••1111");
      assert.equal(initialStatus.elevenlabs.modelId, "eleven_flash_v2_5");
      assert.equal(initialStatus.elevenlabs.modelIdSource, "default");

      await store.updateSettings({
        tripoApiKey: "saved_tripo_9999",
        elevenlabsModelId: "eleven_v4",
      });

      const reloaded = new FileSettingsStore(dir);
      await reloaded.ensureLoaded();
      const effective = reloaded.getEffectiveEnv(baseEnv);
      assert.equal(effective.TRIPO_API_KEY, "saved_tripo_9999");
      assert.equal(effective.ELEVENLABS_API_KEY, "env_eleven_2222");
      assert.equal(effective.ELEVENLABS_MODEL_ID, "eleven_v4");

      const savedStatus = reloaded.getPublicStatus(baseEnv);
      assert.equal(savedStatus.tripo.source, "saved");
      assert.equal(savedStatus.tripo.maskedKey, "••••9999");
      assert.equal(savedStatus.elevenlabs.modelIdSource, "saved");

      // Clearing saved tripo override reverts back to baseEnv
      await reloaded.updateSettings({ tripoApiKey: null });
      assert.equal(reloaded.getEffectiveEnv(baseEnv).TRIPO_API_KEY, "env_tripo_1111");
      assert.equal(reloaded.getPublicStatus(baseEnv).tripo.source, "env");

      await assert.rejects(
        () => reloaded.updateSettings({ elevenlabsVoiceId: "bad" }),
        /Voice ID principal inválido/
      );

      // Voice settings defaults, persistence, and validation
      assert.equal(reloaded.getPublicStatus(baseEnv).elevenlabs.voiceSettings.enabled, false);
      assert.equal(reloaded.getPublicStatus(baseEnv).elevenlabs.voiceSettings.stability, 0.5);
      assert.equal(reloaded.getVoiceSettings(), undefined);

      await reloaded.updateSettings({
        elevenlabsVoiceSettings: {
          enabled: true,
          stability: 0.72,
          similarityBoost: 0.65,
          style: 0.1,
          speed: 0.95,
          useSpeakerBoost: false,
        },
      });
      const withVoiceSettings = new FileSettingsStore(dir);
      await withVoiceSettings.ensureLoaded();
      assert.deepEqual(withVoiceSettings.getVoiceSettings(), {
        enabled: true,
        stability: 0.72,
        similarityBoost: 0.65,
        style: 0.1,
        speed: 0.95,
        useSpeakerBoost: false,
      });
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.voiceSettings.enabled, true);

      await assert.rejects(
        () =>
          withVoiceSettings.updateSettings({
            elevenlabsVoiceSettings: {
              enabled: true,
              stability: 1.5,
              similarityBoost: 0.5,
            },
          }),
        /Number must be less than or equal to 1|at most 1/i
      );
      await assert.rejects(
        () =>
          withVoiceSettings.updateSettings({
            elevenlabsVoiceSettings: {
              enabled: true,
              stability: 0.5,
              similarityBoost: 0.5,
              speed: 10,
            },
          }),
        /Number must be less than or equal to 4|at most 4/i
      );

      // Multi-account Tripo switching + .env fallback
      const tripoAccA = await withVoiceSettings.addTripoAccount({
        label: "Conta Tripo A",
        apiKey: "tsk_account_a_1111",
      });
      const tripoAccB = await withVoiceSettings.addTripoAccount({
        label: "Conta Tripo B",
        apiKey: "tsk_account_b_2222",
      });
      assert.equal(tripoAccA.maskedKey, "••••1111");
      assert.equal(tripoAccB.maskedKey, "••••2222");
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).TRIPO_API_KEY, "tsk_account_b_2222");
      assert.equal(
        JSON.stringify(withVoiceSettings.getPublicStatus(baseEnv)).includes("tsk_account_b_2222"),
        false
      );

      await withVoiceSettings.activateTripoAccount(tripoAccA.id);
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).TRIPO_API_KEY, "tsk_account_a_1111");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).tripo.activeAccountId, tripoAccA.id);

      await withVoiceSettings.activateTripoAccount(null);
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).TRIPO_API_KEY, "env_tripo_1111");
      assert.equal(await withVoiceSettings.deleteTripoAccount(tripoAccB.id), true);

      // Multi-account ElevenLabs switching preserves per-account voice configs
      const elAcc1 = await withVoiceSettings.addElevenLabsAccount({
        label: "Eleven Conta 1",
        apiKey: "sk_el_acc1_1010",
        voiceId: "VoiceAccountOne11",
        modelId: "eleven_v4",
      });
      const elAcc2 = await withVoiceSettings.addElevenLabsAccount({
        label: "Eleven Conta 2",
        apiKey: "sk_el_acc2_2020",
        voiceId: "VoiceAccountTwo22",
        modelId: "eleven_flash_v2_5",
      });
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).ELEVENLABS_API_KEY, "sk_el_acc2_2020");
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).ELEVENLABS_BOTELHINHO_ID, "VoiceAccountTwo22");

      await withVoiceSettings.updateSettings({
        elevenlabsSecretVoiceId: "SecretVoiceTwo22",
        elevenlabsRenatoVoiceId: "RenatoVoiceTwo22",
      });
      await withVoiceSettings.activateElevenLabsAccount(elAcc1.id);
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).ELEVENLABS_API_KEY, "sk_el_acc1_1010");
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).ELEVENLABS_BOTELHINHO_ID, "VoiceAccountOne11");
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).ELEVENLABS_SECRET_VOICE_ID, undefined);
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).ELEVENLABS_RENATO_ID, undefined);

      await withVoiceSettings.activateElevenLabsAccount(elAcc2.id);
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).ELEVENLABS_SECRET_VOICE_ID, "SecretVoiceTwo22");
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).ELEVENLABS_RENATO_ID, "RenatoVoiceTwo22");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.renatoVoiceId, "RenatoVoiceTwo22");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.renatoVoiceIdSource, "saved");
      assert.equal(await withVoiceSettings.deleteElevenLabsAccount(elAcc1.id), true);

      // Falls back to ELEVENLABS_RENATO_ID from baseEnv when not overridden
      await withVoiceSettings.activateElevenLabsAccount(null);
      const envWithRenato = { ...baseEnv, ELEVENLABS_RENATO_ID: "i0O9quFoFDIShMR67bQe" };
      assert.equal(withVoiceSettings.getPublicStatus(envWithRenato).elevenlabs.renatoVoiceId, "i0O9quFoFDIShMR67bQe");
      assert.equal(withVoiceSettings.getPublicStatus(envWithRenato).elevenlabs.renatoVoiceIdSource, "env");
      assert.equal(withVoiceSettings.getEffectiveEnv(envWithRenato).ELEVENLABS_RENATO_ID, "i0O9quFoFDIShMR67bQe");

      // Each built-in avatar voice falls back to its own default ID when not set in env or saved
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.secretVoiceId, "mUky0Vj9aTVkI6tfQGMe");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.secretVoiceIdSource, "default");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.renatoVoiceId, "i0O9quFoFDIShMR67bQe");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.renatoVoiceIdSource, "default");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.beatrizVoiceId, "dZhs5khsZjfmnU2UwI6N");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).elevenlabs.beatrizVoiceIdSource, "default");
      const envWithBeatriz = { ...baseEnv, ELEVENLABS_BEATRIZ_ID: "dZhs5khsZjfmnU2UwI6N" };
      assert.equal(withVoiceSettings.getPublicStatus(envWithBeatriz).elevenlabs.beatrizVoiceId, "dZhs5khsZjfmnU2UwI6N");
      assert.equal(withVoiceSettings.getPublicStatus(envWithBeatriz).elevenlabs.beatrizVoiceIdSource, "env");
      assert.equal(withVoiceSettings.getEffectiveEnv(envWithBeatriz).ELEVENLABS_BEATRIZ_ID, "dZhs5khsZjfmnU2UwI6N");
      const envWithBotelhinho = { ELEVENLABS_API_KEY: "env_eleven_2222", ELEVENLABS_BOTELHINHO_ID: "gSqboHdAD2Dx46dcFbVS" };
      assert.equal(withVoiceSettings.getPublicStatus(envWithBotelhinho).elevenlabs.voiceId, "gSqboHdAD2Dx46dcFbVS");
      assert.equal(withVoiceSettings.getPublicStatus(envWithBotelhinho).elevenlabs.voiceIdSource, "env");
      assert.equal(withVoiceSettings.getEffectiveEnv(envWithBotelhinho).ELEVENLABS_BOTELHINHO_ID, "gSqboHdAD2Dx46dcFbVS");

      // Dynamic publicBaseUrl persistence + validation
      await withVoiceSettings.updateSettings({ publicBaseUrl: "http://192.168.1.50:5000/" });
      assert.equal(withVoiceSettings.getEffectiveEnv(baseEnv).PUBLIC_BASE_URL, "http://192.168.1.50:5000");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).photobooth.publicBaseUrl, "http://192.168.1.50:5000");
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).photobooth.publicBaseUrlSource, "saved");

      await assert.rejects(
        () => withVoiceSettings.updateSettings({ publicBaseUrl: "file:///etc/passwd" }),
        /URL/i
      );
      await withVoiceSettings.updateSettings({ publicBaseUrl: null });
      assert.equal(withVoiceSettings.getPublicStatus(baseEnv).photobooth.publicBaseUrlSource, "none");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});

describe("Integration Settings API routes", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let adminCookie: string;
  let prevTripoEnv: string | undefined;

  before(async () => {
    prevTripoEnv = process.env.TRIPO_API_KEY;
    delete process.env.TRIPO_API_KEY;

    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-settings-routes-"));
    const app = express();
    app.use(express.json());
    httpServer = createServer(app);

    const store = new FileCampaignStore(tmpDir);
    const settingsStore = new FileSettingsStore(tmpDir);
    const authEnv = { ORACLE_ENABLED: "false" };
    const token = await createSession(
      { idUsuario: 1, login: "ADMIN_SETTINGS", nome: "Admin", role: "ADMIN" },
      "127.0.0.1",
      "node-test",
      authEnv
    );
    adminCookie = `${ORACLE_SESSION_COOKIE}=${token}`;
    const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]).buffer;
    (globalThis as Record<string, unknown>).__testTtsRequests = [] as Array<{
      url: string;
      apiKey?: string;
      body: Record<string, unknown>;
    }>;

    await registerRoutes(httpServer, app, {
      store,
      settingsStore,
      enableWebSocket: false,
      ttsEnv: {},
      authEnv,
      tripoFetch: async (_input, init) => {
        const auth = (init?.headers as Record<string, string>)?.Authorization ?? "";
        if (auth === "Bearer tsk_live_secret_4321") {
          return new Response(
            JSON.stringify({ code: 0, data: { balance: 250 } }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (auth === "Bearer tsk_live_account_b_7777") {
          return new Response(
            JSON.stringify({ code: 0, data: { balance: 888 } }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ code: 1001, message: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      },
      ttsFetch: async (input, init) => {
        const list = (globalThis as Record<string, unknown>).__testTtsRequests as Array<{
          url: string;
          apiKey?: string;
          body: Record<string, unknown>;
        }>;
        list.push({
          url: String(input),
          apiKey: (init?.headers as Record<string, string>)?.["xi-api-key"],
          body: JSON.parse(String(init?.body ?? "{}")),
        });
        return new Response(fakeMp3, {
          status: 200,
          headers: { "Content-Type": "audio/mpeg" },
        });
      },
    });

    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (prevTripoEnv !== undefined) {
      process.env.TRIPO_API_KEY = prevTripoEnv;
    }
    httpServer.closeAllConnections?.();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("masks secrets, applies Tripo & ElevenLabs live without restart, and validates test endpoints", async () => {
    // Initially unconfigured
    const initialRes = await fetch(`${baseUrl}/api/settings/integrations`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(initialRes.status, 200);
    const initialData = await initialRes.json();
    assert.equal(initialData.photobooth.geminiApiKeyConfigured, false);
    assert.equal(initialData.tripo.configured, false);
    assert.equal(initialData.elevenlabs.ready, false);

    // Avatar capabilities show tripoConfigured=false initially
    const avBeforeRes = await fetch(`${baseUrl}/api/avatars`);
    const avBefore = await avBeforeRes.json();
    assert.equal(avBefore.capabilities.tripoConfigured, false);

    // Save Tripo and ElevenLabs credentials via PATCH
    const rawTripoKey = "tsk_live_secret_4321";
    const rawElevenKey = "sk_eleven_secret_8765";
    const patchRes = await fetch(`${baseUrl}/api/settings/integrations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        tripoApiKey: rawTripoKey,
        elevenlabsApiKey: rawElevenKey,
        elevenlabsVoiceId: "pNInz6obpgDQGcFmaJgB",
        elevenlabsModelId: "eleven_v4",
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchText = await patchRes.text();
    assert.equal(patchText.includes(rawTripoKey), false, "Tripo secret must never leak");
    assert.equal(patchText.includes(rawElevenKey), false, "ElevenLabs secret must never leak");

    const patchJson = JSON.parse(patchText);
    assert.equal(patchJson.tripo.configured, true);
    assert.equal(patchJson.tripo.maskedKey, "••••4321");
    assert.equal(patchJson.elevenlabs.apiKeyConfigured, true);
    assert.equal(patchJson.elevenlabs.maskedApiKey, "••••8765");
    assert.equal(patchJson.elevenlabs.ready, true);

    // Avatar capabilities flip to tripoConfigured=true immediately
    const avAfterRes = await fetch(`${baseUrl}/api/avatars`);
    const avAfter = await avAfterRes.json();
    assert.equal(avAfter.capabilities.tripoConfigured, true);

    // Test Tripo connection endpoint works with newly saved key
    const tripoTestRes = await fetch(`${baseUrl}/api/settings/integrations/test-tripo`, {
      method: "POST",
      headers: { Cookie: adminCookie },
    });
    assert.equal(tripoTestRes.status, 200);
    const tripoTest = await tripoTestRes.json();
    assert.equal(tripoTest.ok, true);
    assert.equal(tripoTest.balance, 250);

    // Test ElevenLabs test endpoint returns audio/mpeg using saved credentials
    const ttsTestRes = await fetch(`${baseUrl}/api/settings/integrations/test-elevenlabs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ voiceSlot: "default" }),
    });
    assert.equal(ttsTestRes.status, 200);
    assert.equal(ttsTestRes.headers.get("content-type"), "audio/mpeg");

    // GET /api/settings/integrations never exposes raw secrets either
    const getAfterRes = await fetch(`${baseUrl}/api/settings/integrations`, {
      headers: { Cookie: adminCookie },
    });
    const getAfterText = await getAfterRes.text();
    assert.equal(getAfterText.includes(rawTripoKey), false);
    assert.equal(getAfterText.includes(rawElevenKey), false);
  });

  it("persists elevenlabsVoiceSettings via PATCH, validates ranges, and forwards customVoiceId + voiceSettings to TTS", async () => {
    const badPatch = await fetch(`${baseUrl}/api/settings/integrations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        elevenlabsVoiceSettings: {
          enabled: true,
          stability: 1.5,
          similarityBoost: 0.5,
        },
      }),
    });
    assert.equal(badPatch.status, 400);

    const goodPatch = await fetch(`${baseUrl}/api/settings/integrations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        elevenlabsModelId: "eleven_flash_v2_5",
        elevenlabsVoiceSettings: {
          enabled: true,
          stability: 0.77,
          similarityBoost: 0.66,
          style: 0.2,
          speed: 0.94,
          useSpeakerBoost: false,
        },
      }),
    });
    assert.equal(goodPatch.status, 200);
    const goodData = await goodPatch.json();
    assert.equal(goodData.elevenlabs.voiceSettings.enabled, true);
    assert.equal(goodData.elevenlabs.voiceSettings.stability, 0.77);

    // Custom test-elevenlabs with customVoiceId
    const capturedList = (globalThis as Record<string, unknown>).__testTtsRequests as Array<{
      url: string;
      body: Record<string, unknown>;
    }>;
    capturedList.length = 0;

    const customTestRes = await fetch(`${baseUrl}/api/settings/integrations/test-elevenlabs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        voiceSlot: "default",
        customVoiceId: "CustomVoiceTest99",
      }),
    });
    assert.equal(customTestRes.status, 200);
    assert.equal(
      capturedList[0]?.url,
      "https://api.elevenlabs.io/v1/text-to-speech/CustomVoiceTest99"
    );
    assert.deepEqual(capturedList[0]?.body.voice_settings, {
      stability: 0.77,
      similarity_boost: 0.66,
      style: 0.2,
      speed: 0.94,
      use_speaker_boost: false,
    });

    // POST /api/tts/announce uses settingsStore effectiveEnv + saved voiceSettings
    const announceRes = await fetch(`${baseUrl}/api/tts/announce`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Teste de locução!" }),
    });
    assert.equal(announceRes.status, 200);
    assert.equal(
      capturedList[1]?.url,
      "https://api.elevenlabs.io/v1/text-to-speech/pNInz6obpgDQGcFmaJgB"
    );
    assert.deepEqual(capturedList[1]?.body.voice_settings, {
      stability: 0.77,
      similarity_boost: 0.66,
      style: 0.2,
      speed: 0.94,
      use_speaker_boost: false,
    });
  });

  it("supports creating, switching, and deleting Tripo & ElevenLabs accounts and updating publicBaseUrl live", async () => {
    const rawTripoA = "tsk_live_secret_4321";
    const rawTripoB = "tsk_live_account_b_7777";
    const authJsonHeaders = { "Content-Type": "application/json", Cookie: adminCookie };

    const addTripoA = await fetch(`${baseUrl}/api/settings/accounts/tripo`, {
      method: "POST",
      headers: authJsonHeaders,
      body: JSON.stringify({ label: "Conta Tripo A", apiKey: rawTripoA }),
    });
    assert.equal(addTripoA.status, 201);
    const tripoAText = await addTripoA.text();
    assert.equal(tripoAText.includes(rawTripoA), false);
    const tripoAJson = JSON.parse(tripoAText);
    assert.equal(tripoAJson.tripo.activeAccountLabel, "Conta Tripo A");

    const addTripoB = await fetch(`${baseUrl}/api/settings/accounts/tripo`, {
      method: "POST",
      headers: authJsonHeaders,
      body: JSON.stringify({ label: "Conta Tripo B", apiKey: rawTripoB }),
    });
    assert.equal(addTripoB.status, 201);
    const tripoBJson = await addTripoB.json();

    // Active is now B (balance 888)
    const testB = await fetch(`${baseUrl}/api/settings/integrations/test-tripo`, {
      method: "POST",
      headers: { Cookie: adminCookie },
    });
    assert.equal((await testB.json()).balance, 888);

    // Switch back to A (balance 250)
    const actA = await fetch(
      `${baseUrl}/api/settings/accounts/tripo/${tripoAJson.account.id}/activate`,
      { method: "POST", headers: { Cookie: adminCookie } }
    );
    assert.equal(actA.status, 200);
    const testA = await fetch(`${baseUrl}/api/settings/integrations/test-tripo`, {
      method: "POST",
      headers: { Cookie: adminCookie },
    });
    assert.equal((await testA.json()).balance, 250);

    // Delete B
    const delB = await fetch(`${baseUrl}/api/settings/accounts/tripo/${tripoBJson.account.id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(delB.status, 200);
    assert.equal((await delB.json()).tripo.accounts.length, 1);

    // ElevenLabs multi-account switching reflects immediately in /api/tts/announce
    const rawEl1 = "sk_el_live_one_1111";
    const rawEl2 = "sk_el_live_two_2222";
    const addEl1 = await fetch(`${baseUrl}/api/settings/accounts/elevenlabs`, {
      method: "POST",
      headers: authJsonHeaders,
      body: JSON.stringify({
        label: "Eleven DSTI",
        apiKey: rawEl1,
        voiceId: "VoiceOne11111111",
      }),
    });
    assert.equal(addEl1.status, 201);
    const el1Text = await addEl1.text();
    assert.equal(el1Text.includes(rawEl1), false);
    const el1Json = JSON.parse(el1Text);

    const addEl2 = await fetch(`${baseUrl}/api/settings/accounts/elevenlabs`, {
      method: "POST",
      headers: authJsonHeaders,
      body: JSON.stringify({
        label: "Eleven SEMAD",
        apiKey: rawEl2,
        voiceId: "VoiceTwo22222222",
      }),
    });
    assert.equal(addEl2.status, 201);
    const el2Json = await addEl2.json();

    const capturedList = (globalThis as Record<string, unknown>).__testTtsRequests as Array<{
      url: string;
      apiKey?: string;
      body: Record<string, unknown>;
    }>;
    capturedList.length = 0;

    await fetch(`${baseUrl}/api/tts/announce`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Anúncio conta 2" }),
    });
    assert.equal(capturedList[0]?.apiKey, rawEl2);
    assert.equal(
      capturedList[0]?.url,
      "https://api.elevenlabs.io/v1/text-to-speech/VoiceTwo22222222"
    );

    // Switch back to El1
    await fetch(`${baseUrl}/api/settings/accounts/elevenlabs/${el1Json.account.id}/activate`, {
      method: "POST",
      headers: { Cookie: adminCookie },
    });
    await fetch(`${baseUrl}/api/tts/announce`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Anúncio conta 1" }),
    });
    assert.equal(capturedList[1]?.apiKey, rawEl1);
    assert.equal(
      capturedList[1]?.url,
      "https://api.elevenlabs.io/v1/text-to-speech/VoiceOne11111111"
    );

    const delEl2 = await fetch(
      `${baseUrl}/api/settings/accounts/elevenlabs/${el2Json.account.id}`,
      { method: "DELETE", headers: { Cookie: adminCookie } }
    );
    assert.equal(delEl2.status, 200);

    // Dynamic publicBaseUrl update via PATCH
    const badUrlPatch = await fetch(`${baseUrl}/api/settings/integrations`, {
      method: "PATCH",
      headers: authJsonHeaders,
      body: JSON.stringify({ publicBaseUrl: "javascript:alert(1)" }),
    });
    assert.equal(badUrlPatch.status, 400);

    const goodUrlPatch = await fetch(`${baseUrl}/api/settings/integrations`, {
      method: "PATCH",
      headers: authJsonHeaders,
      body: JSON.stringify({ publicBaseUrl: "http://192.168.1.90:5000/" }),
    });
    assert.equal(goodUrlPatch.status, 200);
    const goodUrlData = await goodUrlPatch.json();
    assert.equal(goodUrlData.photobooth.publicBaseUrl, "http://192.168.1.90:5000");
    assert.equal(goodUrlData.photobooth.publicBaseUrlSource, "saved");

    // Persist elevenlabsRenatoVoiceId and route voice='renato' via /api/tts/announce & test-elevenlabs
    const patchRenato = await fetch(`${baseUrl}/api/settings/integrations`, {
      method: "PATCH",
      headers: authJsonHeaders,
      body: JSON.stringify({ elevenlabsRenatoVoiceId: "i0O9quFoFDIShMR67bQe" }),
    });
    assert.equal(patchRenato.status, 200);
    const patchRenatoData = await patchRenato.json();
    assert.equal(patchRenatoData.elevenlabs.renatoVoiceId, "i0O9quFoFDIShMR67bQe");
    assert.equal(patchRenatoData.elevenlabs.renatoVoiceIdSource, "saved");

    capturedList.length = 0;
    const renatoAnnounce = await fetch(`${baseUrl}/api/tts/announce`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Fala Renato!", voice: "renato" }),
    });
    assert.equal(renatoAnnounce.status, 200);
    assert.equal(
      capturedList[0]?.url,
      "https://api.elevenlabs.io/v1/text-to-speech/i0O9quFoFDIShMR67bQe"
    );

    const renatoTest = await fetch(`${baseUrl}/api/settings/integrations/test-elevenlabs`, {
      method: "POST",
      headers: authJsonHeaders,
      body: JSON.stringify({ voiceSlot: "renato" }),
    });
    assert.equal(renatoTest.status, 200);
    assert.equal(
      capturedList[1]?.url,
      "https://api.elevenlabs.io/v1/text-to-speech/i0O9quFoFDIShMR67bQe"
    );

    // Persist elevenlabsBeatrizVoiceId and route voice='beatriz' via /api/tts/announce & test-elevenlabs
    const patchBeatriz = await fetch(`${baseUrl}/api/settings/integrations`, {
      method: "PATCH",
      headers: authJsonHeaders,
      body: JSON.stringify({ elevenlabsBeatrizVoiceId: "dZhs5khsZjfmnU2UwI6N" }),
    });
    assert.equal(patchBeatriz.status, 200);
    const patchBeatrizData = await patchBeatriz.json();
    assert.equal(patchBeatrizData.elevenlabs.beatrizVoiceId, "dZhs5khsZjfmnU2UwI6N");
    assert.equal(patchBeatrizData.elevenlabs.beatrizVoiceIdSource, "saved");

    capturedList.length = 0;
    const beatrizAnnounce = await fetch(`${baseUrl}/api/tts/announce`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Fala Beatriz!", voice: "beatriz" }),
    });
    assert.equal(beatrizAnnounce.status, 200);
    assert.equal(
      capturedList[0]?.url,
      "https://api.elevenlabs.io/v1/text-to-speech/dZhs5khsZjfmnU2UwI6N"
    );

    const beatrizTest = await fetch(`${baseUrl}/api/settings/integrations/test-elevenlabs`, {
      method: "POST",
      headers: authJsonHeaders,
      body: JSON.stringify({ voiceSlot: "beatriz" }),
    });
    assert.equal(beatrizTest.status, 200);
    assert.equal(
      capturedList[1]?.url,
      "https://api.elevenlabs.io/v1/text-to-speech/dZhs5khsZjfmnU2UwI6N"
    );
  });
});
