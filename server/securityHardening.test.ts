import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import type { AppRole } from "@shared/campaignSchema";
import { createSession, ORACLE_SESSION_COOKIE } from "./auth/oracleAuth";
import { FileCampaignStore } from "./storage/campaignStore";
import { FileSettingsStore } from "./storage/settingsStore";
import { registerRoutes, type RegisterRoutesOptions } from "./routes";
import { buildSyntheticGlbBuffer } from "./avatar/glbInspect";
import type { IAvatarStylizer } from "./avatar/avatarStylizer";
import type { IAvatar3DProvider } from "./avatar/tripoClient";

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function createValidGlb(): Buffer {
  return buildSyntheticGlbBuffer({
    asset: { version: "2.0" },
    skins: [{ joints: [0, 1] }],
    nodes: [{ name: "mixamorig:Hips" }, { name: "mixamorig:Spine" }],
    animations: [],
  });
}

function createFakeAvatarStylizer(): IAvatarStylizer {
  return {
    isConfigured: () => true,
    hasStyleReference: async () => false,
    checkHealth: async () => ({ ready: true }),
    stylizePhoto: async () => ({
      imageBuffer: Buffer.from(TINY_PNG_BASE64, "base64"),
      mimeType: "image/png",
      provider: "gemini",
    }),
  };
}

function createFake3DProvider(): IAvatar3DProvider {
  return {
    isConfigured: () => true,
    generateRiggedGlbFromImage: async () => ({
      glbBuffer: createValidGlb(),
      modelTaskId: "m-1",
      rigTaskId: "r-1",
    }),
  };
}

async function makeRoleCookie(role: AppRole, login: string, env: Record<string, string | undefined>) {
  const token = await createSession(
    { idUsuario: Math.floor(Math.random() * 10000) + 1, login, nome: login, role },
    "127.0.0.1",
    "node-test",
    env
  );
  return `${ORACLE_SESSION_COOKIE}=${token}`;
}

async function createTestServer(opts: Partial<RegisterRoutesOptions> = {}) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-sec-test-"));
  const store = new FileCampaignStore(tmpDir);
  const settingsStore = new FileSettingsStore(tmpDir);
  const authEnv: Record<string, string | undefined> = { ORACLE_ENABLED: "false", ...opts.authEnv };
  const app = express();
  app.use(express.json({ limit: "8mb" }));
  const httpServer = createServer(app);

  await registerRoutes(httpServer, app, {
    store,
    settingsStore,
    avatarStylizer: createFakeAvatarStylizer(),
    avatar3DProvider: createFake3DProvider(),
    ...opts,
    authEnv,
  });

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    wsBaseUrl: `ws://127.0.0.1:${port}`,
    authEnv,
    adminCookie: await makeRoleCookie("ADMIN", "SEC_ADMIN", authEnv),
    operatorCookie: await makeRoleCookie("OPERADOR", "SEC_OP", authEnv),
    auditorCookie: await makeRoleCookie("AUDITOR", "SEC_AUD", authEnv),
    close: async () => {
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      await fs.rm(tmpDir, { recursive: true, force: true });
    },
  };
}

function getWsUpgradeStatus(url: string, headers?: Record<string, string>): Promise<number> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, headers ? { headers } : undefined);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error("Timed out waiting for WS upgrade response"));
    }, 4000);

    ws.on("open", () => {
      clearTimeout(timer);
      ws.close();
      resolve(101);
    });
    ws.on("unexpected-response", (_req, res) => {
      clearTimeout(timer);
      resolve(res.statusCode ?? 0);
    });
    ws.on("error", () => {
      // handled by unexpected-response or timeout
    });
  });
}

describe("Security Hardening — Oracle RBAC", () => {
  it("prevents IDOR across campaigns on avatar job endpoints", async () => {
    const ctx = await createTestServer();
    try {
      const headers = { "Content-Type": "application/json", Cookie: ctx.adminCookie };
      await fetch(`${ctx.baseUrl}/api/campaigns`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Campanha A", slug: "campanha-a" }),
      });
      await fetch(`${ctx.baseUrl}/api/campaigns`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Campanha B", slug: "campanha-b" }),
      });

      const stylizeRes = await fetch(`${ctx.baseUrl}/api/campaigns/campanha-a/avatars/stylize`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          displayName: "Avatar A",
          base64Data: TINY_PNG_BASE64,
          mimeType: "image/png",
        }),
      });
      assert.equal(stylizeRes.status, 201);
      const { job } = await stylizeRes.json();

      const crossGet = await fetch(`${ctx.baseUrl}/api/campaigns/campanha-b/avatars/jobs/${job.id}`);
      assert.equal(crossGet.status, 404);

      const crossRegen = await fetch(
        `${ctx.baseUrl}/api/campaigns/campanha-b/avatars/jobs/${job.id}/regenerate-2d`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ styleHint: "teste" }),
        }
      );
      assert.equal(crossRegen.status, 404);

      const crossGen3d = await fetch(
        `${ctx.baseUrl}/api/campaigns/campanha-b/avatars/jobs/${job.id}/generate-3d`,
        { method: "POST", headers: { Cookie: ctx.adminCookie } }
      );
      assert.equal(crossGen3d.status, 404);

      const ownGet = await fetch(`${ctx.baseUrl}/api/campaigns/campanha-a/avatars/jobs/${job.id}`);
      assert.equal(ownGet.status, 200);
    } finally {
      await ctx.close();
    }
  });

  it("blocks OPERADOR and AUDITOR from editing/deleting global avatars", async () => {
    const ctx = await createTestServer();
    try {
      await fetch(`${ctx.baseUrl}/api/campaigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ctx.adminCookie },
        body: JSON.stringify({ name: "Campanha Op", slug: "campanha-op" }),
      });

      const uploadRes = await fetch(`${ctx.baseUrl}/api/avatars/upload-glb?displayName=Shared`, {
        method: "POST",
        headers: { "Content-Type": "model/gltf-binary", Cookie: ctx.adminCookie },
        body: new Uint8Array(createValidGlb()),
      });
      assert.equal(uploadRes.status, 201);
      const { avatar } = await uploadRes.json();

      const opPatch = await fetch(`${ctx.baseUrl}/api/campaigns/campanha-op/avatars/${avatar.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: ctx.operatorCookie },
        body: JSON.stringify({ displayName: "Hacked" }),
      });
      assert.equal(opPatch.status, 403);

      const audDelete = await fetch(`${ctx.baseUrl}/api/avatars/${avatar.id}`, {
        method: "DELETE",
        headers: { Cookie: ctx.auditorCookie },
      });
      assert.equal(audDelete.status, 403);

      const adminDelete = await fetch(`${ctx.baseUrl}/api/campaigns/campanha-op/avatars/${avatar.id}`, {
        method: "DELETE",
        headers: { Cookie: ctx.adminCookie },
      });
      assert.equal(adminDelete.status, 200);
    } finally {
      await ctx.close();
    }
  });

  it("clears session and cookie on POST /api/auth/logout", async () => {
    const ctx = await createTestServer();
    try {
      const meBefore = await fetch(`${ctx.baseUrl}/api/auth/me`, {
        headers: { Cookie: ctx.adminCookie },
      });
      assert.equal((await meBefore.json()).authenticated, true);

      const logoutRes = await fetch(`${ctx.baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { Cookie: ctx.adminCookie },
      });
      assert.equal(logoutRes.status, 200);
      assert.match(logoutRes.headers.get("set-cookie") ?? "", /evento_pmm_session=/);

      const meAfter = await fetch(`${ctx.baseUrl}/api/auth/me`, {
        headers: { Cookie: ctx.adminCookie },
      });
      assert.equal((await meAfter.json()).authenticated, false);
    } finally {
      await ctx.close();
    }
  });

  it("handles malformed URI encoding safely in x-avatar-name header and WebSocket upgrade", async () => {
    const ctx = await createTestServer();
    try {
      const glbRes = await fetch(`${ctx.baseUrl}/api/avatars/upload-glb`, {
        method: "POST",
        headers: {
          "Content-Type": "model/gltf-binary",
          "x-avatar-name": "%E0%A4%A",
          Cookie: ctx.adminCookie,
        },
        body: new Uint8Array(createValidGlb()),
      });
      assert.equal(glbRes.status, 400);
      assert.equal((await glbRes.json()).error.code, "INVALID_AVATAR_NAME");

      const wsStatus = await getWsUpgradeStatus(`${ctx.wsBaseUrl}/ws/campaigns/%E0%A4%A`);
      assert.equal(wsStatus, 400);
    } finally {
      await ctx.close();
    }
  });

  it("enforces Oracle session RBAC on WebSocket operator upgrade", async () => {
    const ctx = await createTestServer();
    try {
      assert.equal(
        await getWsUpgradeStatus(`${ctx.wsBaseUrl}/ws/campaigns/dsti-2026?role=operator`),
        401
      );
      assert.equal(
        await getWsUpgradeStatus(`${ctx.wsBaseUrl}/ws/campaigns/dsti-2026?role=operator`, {
          Cookie: ctx.auditorCookie,
        }),
        403
      );
      assert.equal(
        await getWsUpgradeStatus(`${ctx.wsBaseUrl}/ws/campaigns/dsti-2026?role=operator`, {
          Cookie: ctx.operatorCookie,
        }),
        101
      );
    } finally {
      await ctx.close();
    }
  });

  it("validates image magic bytes and SVG safety across campaign assets and avatars", async () => {
    const ctx = await createTestServer();
    try {
      const headers = { "Content-Type": "application/json", Cookie: ctx.adminCookie };
      const fakePngBase64 = Buffer.from("not-really-a-png-payload").toString("base64");
      const badAssetRes = await fetch(`${ctx.baseUrl}/api/campaigns/dsti-2026/assets`, {
        method: "POST",
        headers,
        body: JSON.stringify({ base64Data: fakePngBase64, mimeType: "image/png" }),
      });
      assert.equal(badAssetRes.status, 400);

      const unsafeSvgBase64 = Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
      ).toString("base64");
      const badSvgRes = await fetch(`${ctx.baseUrl}/api/campaigns/dsti-2026/assets`, {
        method: "POST",
        headers,
        body: JSON.stringify({ base64Data: unsafeSvgBase64, mimeType: "image/svg+xml" }),
      });
      assert.equal(badSvgRes.status, 400);

      const goodSvgBase64 = Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'
      ).toString("base64");
      const okSvgRes = await fetch(`${ctx.baseUrl}/api/campaigns/dsti-2026/assets`, {
        method: "POST",
        headers,
        body: JSON.stringify({ base64Data: goodSvgBase64, mimeType: "image/svg+xml" }),
      });
      assert.equal(okSvgRes.status, 201);

      const badAvatar = await fetch(`${ctx.baseUrl}/api/avatars/stylize`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          displayName: "Falso",
          base64Data: fakePngBase64,
          mimeType: "image/png",
        }),
      });
      assert.equal(badAvatar.status, 400);
      assert.equal((await badAvatar.json()).error.code, "INVALID_IMAGE_FORMAT");
    } finally {
      await ctx.close();
    }
  });

  it("rate-limits POST /api/tts/announce and supports optional TTS_REQUIRE_AUTH", async () => {
    const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x04]).buffer;
    const rateCtx = await createTestServer({
      ttsEnv: {
        ELEVENLABS_API_KEY: "sk_test_key",
        ELEVENLABS_VOICE_ID: "JBFqnCBsd6RMkjVDRZzb",
        TTS_RATE_LIMIT_PER_MIN: "2",
      },
      ttsFetch: async () =>
        new Response(fakeMp3, { status: 200, headers: { "Content-Type": "audio/mpeg" } }),
    });

    try {
      const r1 = await fetch(`${rateCtx.baseUrl}/api/tts/announce`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Olá um" }),
      });
      assert.equal(r1.status, 200);

      const r2 = await fetch(`${rateCtx.baseUrl}/api/tts/announce`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Olá dois" }),
      });
      assert.equal(r2.status, 200);

      const r3 = await fetch(`${rateCtx.baseUrl}/api/tts/announce`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Olá três" }),
      });
      assert.equal(r3.status, 429);
      assert.ok(r3.headers.get("retry-after"));
      assert.equal((await r3.json()).error.code, "RATE_LIMITED");
    } finally {
      await rateCtx.close();
    }

    const authCtx = await createTestServer({
      ttsEnv: {
        ELEVENLABS_API_KEY: "sk_test_key",
        ELEVENLABS_VOICE_ID: "JBFqnCBsd6RMkjVDRZzb",
        TTS_REQUIRE_AUTH: "true",
      },
      ttsFetch: async () =>
        new Response(fakeMp3, { status: 200, headers: { "Content-Type": "audio/mpeg" } }),
    });
    try {
      const blocked = await fetch(`${authCtx.baseUrl}/api/tts/announce`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Sem sessão" }),
      });
      assert.equal(blocked.status, 401);
      assert.equal((await blocked.json()).error.code, "AUTH_REQUIRED");

      const allowed = await fetch(`${authCtx.baseUrl}/api/tts/announce`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: authCtx.operatorCookie },
        body: JSON.stringify({ text: "Com sessão" }),
      });
      assert.equal(allowed.status, 200);
    } finally {
      await authCtx.close();
    }
  });
});
