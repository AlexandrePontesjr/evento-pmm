import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { FileCampaignStore } from "../storage/campaignStore";
import { createSession, ORACLE_SESSION_COOKIE } from "../auth/oracleAuth";
import { registerRoutes } from "../routes";
import { ThemeStageSchema } from "../../shared/campaignSchema";
import { AvatarJobManager } from "./avatarJobManager";
import { buildSyntheticGlbBuffer, inspectGlbBuffer } from "./glbInspect";
import { TripoPlatformProvider, type IAvatar3DProvider } from "./tripoClient";
import { GeminiDirectAvatarStylizer, type IAvatarStylizer } from "./avatarStylizer";

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function createValidMixamoGlb(): Buffer {
  return buildSyntheticGlbBuffer({
    asset: { version: "2.0" },
    skins: [{ joints: [0, 1, 2, 3, 4] }],
    nodes: [
      { name: "mixamorig:Hips" },
      { name: "mixamorig:Spine" },
      { name: "mixamorig:Spine1" },
      { name: "mixamorig:Neck" },
      { name: "mixamorig:Head" },
      { name: "mixamorig:LeftArm" },
      { name: "mixamorig:RightArm" },
    ],
    animations: [],
  });
}

describe("GLB inspection and TripoPlatformProvider", () => {
  it("validates GLB binary headers and detects Mixamo rigs", async () => {
    const validBuf = createValidMixamoGlb();
    const res = inspectGlbBuffer(validBuf);
    assert.equal(res.valid, true);
    if (res.valid) {
      assert.equal(res.hasMixamoRig, true);
      assert.equal(res.mixamoBoneCount, 7);
      assert.equal(res.hasEmbeddedAnimations, false);
    }

    const invalid = inspectGlbBuffer(Buffer.from("not a glb file"));
    assert.equal(invalid.valid, false);

    // Real secret.glb inspection
    const secretPath = path.resolve(process.cwd(), "client/public/models/secret.glb");
    const secretBuf = await fs.readFile(secretPath);
    const secretRes = inspectGlbBuffer(secretBuf);
    assert.equal(secretRes.valid, true);
    if (secretRes.valid) {
      assert.equal(secretRes.hasMixamoRig, true);
      assert.equal(secretRes.hasEmbeddedAnimations, true);
      assert.ok(secretRes.animationNames.length >= 14);
    }
  });

  it("orchestrates Tripo upload -> image_to_model -> animate_rig (mixamo glb) -> download", async () => {
    const validGlb = createValidMixamoGlb();
    const calls: string[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      calls.push(`${init?.method ?? "GET"} ${url}`);

      if (url.endsWith("/upload")) {
        return new Response(JSON.stringify({ code: 0, data: { image_token: "tok-123" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/task") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        if (body.type === "image_to_model") {
          assert.equal(body.file.file_token, "tok-123");
          return new Response(JSON.stringify({ code: 0, data: { task_id: "model-task-1" } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (body.type === "animate_rig") {
          assert.equal(body.original_model_task_id, "model-task-1");
          assert.equal(body.skeleton, "mixamo");
          assert.equal(body.out_format, "glb");
          return new Response(JSON.stringify({ code: 0, data: { task_id: "rig-task-2" } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
      }

      if (url.endsWith("/task/model-task-1")) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: { task_id: "model-task-1", status: "success", progress: 100 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/task/rig-task-2")) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              task_id: "rig-task-2",
              status: "success",
              progress: 100,
              output: { model: "https://mock.tripo.local/rigged.glb" },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "https://mock.tripo.local/rigged.glb") {
        return new Response(new Uint8Array(validGlb), {
          status: 200,
          headers: { "Content-Type": "model/gltf-binary" },
        });
      }

      return new Response("Not Found", { status: 404 });
    };

    const provider = new TripoPlatformProvider({
      apiKey: "test-tripo-key",
      fetchImpl: mockFetch,
      pollIntervalMs: 0,
    });

    const stages: string[] = [];
    const result = await provider.generateRiggedAvatar(
      Buffer.from(TINY_PNG_BASE64, "base64"),
      "image/png",
      (ev) => {
        stages.push(ev.stage);
      }
    );

    assert.equal(result.tripoModelTaskId, "model-task-1");
    assert.equal(result.tripoRigTaskId, "rig-task-2");
    assert.equal(result.glbBuffer.equals(validGlb), true);
    assert.ok(stages.includes("generating_3d"));
    assert.ok(stages.includes("rigging"));
    assert.ok(stages.includes("downloading"));
    assert.ok(calls.some((c) => c.includes("/upload")));
  });
});

describe("GeminiDirectAvatarStylizer", () => {
  it("calls Google Gemini API directly with x-goog-api-key and A-pose prompt", async () => {
    let calledUrl = "";
    let seenApiKey = "";
    let sentParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

    const stylizer = new GeminiDirectAvatarStylizer({
      apiKey: "test-gemini-avatar-key",
      model: "gemini-3.1-flash-image",
      fetchImpl: async (input, init) => {
        calledUrl = String(input);
        seenApiKey = new Headers(init?.headers).get("x-goog-api-key") ?? "";
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          contents?: Array<{ parts?: typeof sentParts }>;
        };
        sentParts = body.contents?.[0]?.parts ?? [];
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "image/png",
                        data: TINY_PNG_BASE64,
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const health = await stylizer.checkHealth();
    assert.equal(health.ready, true);

    const result = await stylizer.stylizePhoto({
      photoBuffer: Buffer.from(TINY_PNG_BASE64, "base64"),
      mimeType: "image/png",
      styleHint: "vestido rosa",
    });

    assert.equal(
      calledUrl,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent"
    );
    assert.equal(seenApiKey, "test-gemini-avatar-key");
    assert.match(sentParts[0]?.text ?? "", /A-pose/);
    assert.match(sentParts[0]?.text ?? "", /vestido rosa/);
    assert.equal(result.model, "gemini-3.1-flash-image");
    assert.equal(result.mimeType, "image/png");
    assert.ok(result.imageBuffer.byteLength > 10);
  });
});

describe("Avatar 2-step pipeline, RBAC enforcement, direct GLB upload, and global library", () => {
  let tmpDir: string;
  let httpServer: Server;
  let baseUrl: string;
  let adminCookie: string;
  let operatorCookie: string;
  let jobManager: AvatarJobManager;
  let stylizeCallCount = 0;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-pmm-avatar-test-"));
    const store = new FileCampaignStore(tmpDir);
    const app = express();
    app.use(express.json({ limit: "8mb" }));
    httpServer = createServer(app);
    const authEnv = { ORACLE_ENABLED: "false" };
    const adminToken = await createSession(
      { idUsuario: 1, login: "ADMIN_AV", nome: "Admin", role: "ADMIN" },
      "127.0.0.1",
      "node-test",
      authEnv
    );
    const opToken = await createSession(
      { idUsuario: 2, login: "OP_AV", nome: "Operador", role: "OPERADOR" },
      "127.0.0.1",
      "node-test",
      authEnv
    );
    adminCookie = `${ORACLE_SESSION_COOKIE}=${adminToken}`;
    operatorCookie = `${ORACLE_SESSION_COOKIE}=${opToken}`;

    const mockStylizer: IAvatarStylizer = {
      isConfigured: () => true,
      hasStyleReference: async () => true,
      stylizePhoto: async () => {
        stylizeCallCount += 1;
        return {
          imageBuffer: Buffer.from(TINY_PNG_BASE64, "base64"),
          mimeType: "image/png",
          model: "gemini-nano-banana-2.1",
        };
      },
    };

    const mockProvider3D: IAvatar3DProvider = {
      isConfigured: () => true,
      generateRiggedAvatar: async (_buf, _mime, onProgress) => {
        await onProgress?.({
          stage: "generating_3d",
          progress: 40,
          stageMessage: "Gerando malha 3D...",
          tripoModelTaskId: "mock-model-1",
        });
        await onProgress?.({
          stage: "rigging",
          progress: 80,
          stageMessage: "Aplicando rig Mixamo...",
          tripoModelTaskId: "mock-model-1",
          tripoRigTaskId: "mock-rig-1",
        });
        return {
          glbBuffer: createValidMixamoGlb(),
          tripoModelTaskId: "mock-model-1",
          tripoRigTaskId: "mock-rig-1",
        };
      },
    };

    jobManager = new AvatarJobManager({
      store,
      stylizer: mockStylizer,
      provider3d: mockProvider3D,
    });

    await registerRoutes(httpServer, app, {
      store,
      avatarJobManager: jobManager,
      enableWebSocket: false,
      authEnv: { ORACLE_ENABLED: "false" },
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

  it("runs full photo -> 2D approval -> regenerate -> 3D/rig -> global library + RBAC guard", async () => {
    const cmpRes = await fetch(`${baseUrl}/api/campaigns`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        name: "SEMAD 2026",
        slug: "semad-2026",
      }),
    });
    assert.equal(cmpRes.status, 201);

    // Reject stylize without session (401) and with OPERADOR (403)
    const noAuthStylize = await fetch(`${baseUrl}/api/campaigns/semad-2026/avatars/stylize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: "Servidor Teste",
        base64Data: TINY_PNG_BASE64,
        mimeType: "image/png",
      }),
    });
    assert.equal(noAuthStylize.status, 401);

    const opStylize = await fetch(`${baseUrl}/api/campaigns/semad-2026/avatars/stylize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: operatorCookie },
      body: JSON.stringify({
        displayName: "Servidor Teste",
        base64Data: TINY_PNG_BASE64,
        mimeType: "image/png",
      }),
    });
    assert.equal(opStylize.status, 403);

    // Step 1: Stylize 2D with ADMIN session
    const stylizeRes = await fetch(`${baseUrl}/api/campaigns/semad-2026/avatars/stylize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        displayName: "Maria SEMAD",
        base64Data: `data:image/png;base64,${TINY_PNG_BASE64}`,
        mimeType: "image/png",
        voiceSlot: "default",
        customVoiceId: "voice-maria",
      }),
    });
    assert.equal(stylizeRes.status, 201);
    const { job: jobStep1 } = await stylizeRes.json();
    assert.equal(jobStep1.status, "ready_for_approval");
    assert.ok(jobStep1.previewImageUrl.startsWith("/uploads/avatars/jobs/"));

    // Verify 2D preview image is served statically
    const previewRes = await fetch(`${baseUrl}${jobStep1.previewImageUrl}`);
    assert.equal(previewRes.status, 200);

    // Regenerate 2D preview
    const regenRes = await fetch(
      `${baseUrl}/api/campaigns/semad-2026/avatars/jobs/${jobStep1.id}/regenerate-2d`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ styleHint: "camisa azul" }),
      }
    );
    assert.equal(regenRes.status, 200);
    assert.equal(stylizeCallCount, 2);

    // Step 2: Approve & trigger async 3D + Rig
    const gen3dRes = await fetch(
      `${baseUrl}/api/campaigns/semad-2026/avatars/jobs/${jobStep1.id}/generate-3d`,
      {
        method: "POST",
        headers: { Cookie: adminCookie },
      }
    );
    assert.equal(gen3dRes.status, 202);

    // Wait for background job completion
    const finished = await jobManager.waitForJob(jobStep1.id);
    assert.ok(finished);
    assert.equal(finished.status, "completed");
    assert.equal(finished.progress, 100);
    assert.ok(finished.avatar);
    assert.equal(finished.avatar.displayName, "Maria SEMAD");
    assert.equal(finished.avatar.hasMixamoRig, true);
    assert.equal(finished.avatar.source, "ai_pipeline");

    // Verify .glb is served with Content-Type: model/gltf-binary
    const glbRes = await fetch(`${baseUrl}${finished.avatar.modelPath}`);
    assert.equal(glbRes.status, 200);
    assert.ok(
      glbRes.headers.get("content-type")?.includes("model/gltf-binary"),
      `unexpected content-type: ${glbRes.headers.get("content-type")}`
    );

    // Verify global library shares the avatar across other campaigns (dsti-2026)
    const dstiListRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/avatars`);
    assert.equal(dstiListRes.status, 200);
    const dstiList = await dstiListRes.json();
    assert.ok(dstiList.avatars.some((a: { id: string }) => a.id === finished.avatar!.id));
  });

  it("supports direct binary .glb upload, rejects invalid GLB, and deletes cleanly", async () => {
    // Reject invalid binary
    const badRes = await fetch(
      `${baseUrl}/api/campaigns/dsti-2026/avatars/upload-glb?displayName=Corrompido`,
      {
        method: "POST",
        headers: { "Content-Type": "model/gltf-binary", Cookie: adminCookie },
        body: Buffer.from("invalid-glb-bytes-here"),
      }
    );
    assert.equal(badRes.status, 400);

    // Accept valid binary .glb
    const validGlb = createValidMixamoGlb();
    const okRes = await fetch(
      `${baseUrl}/api/campaigns/dsti-2026/avatars/upload-glb?displayName=Avatar+MCP&voiceSlot=secret`,
      {
        method: "POST",
        headers: { "Content-Type": "model/gltf-binary", Cookie: adminCookie },
        body: new Uint8Array(validGlb),
      }
    );
    assert.equal(okRes.status, 201);
    const { avatar, inspection } = await okRes.json();
    assert.equal(avatar.displayName, "Avatar MCP");
    assert.equal(avatar.voiceSlot, "secret");
    assert.equal(avatar.source, "glb_upload");
    assert.equal(inspection.hasMixamoRig, true);

    // Assign avatar to dsti-2026 campaign
    const dstiRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026`);
    const { campaign: dsti } = await dstiRes.json();
    const patchRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        activeAvatarId: avatar.id,
        theme: {
          ...dsti.theme,
          stage: {
            ...dsti.theme.stage,
            avatarMode: "custom",
            activeAvatarId: avatar.id,
          },
        },
      }),
    });
    assert.equal(patchRes.status, 200);

    // Delete avatar -> campaign resets avatarMode back to rotating
    const delRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/avatars/${avatar.id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(delRes.status, 200);

    const afterDelRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026`);
    const { campaign: afterDsti } = await afterDelRes.json();
    assert.equal(afterDsti.theme.stage.avatarMode, "rotating");
    assert.equal(afterDsti.activeAvatarId, undefined);
  });

  it("supports direct 2D image -> 3D + Mixamo rig skipping Step 1 stylization", async () => {
    const callsBefore = stylizeCallCount;
    const directRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026/avatars/generate-3d-direct`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        displayName: "Avatar Direto 2D",
        base64Data: `data:image/png;base64,${TINY_PNG_BASE64}`,
        mimeType: "image/png",
        voiceSlot: "default",
      }),
    });

    assert.equal(directRes.status, 202);
    const { job } = await directRes.json();
    assert.equal(job.status, "generating_3d");
    assert.equal(stylizeCallCount, callsBefore, "must skip 2D stylization");

    const finished = await jobManager.waitForJob(job.id);
    assert.equal(finished?.status, "completed");
    assert.equal(finished?.avatar?.displayName, "Avatar Direto 2D");
    assert.equal(finished?.avatar?.hasMixamoRig, true);
  });

  it("supports global /api/avatars/* routes without a campaign slug", async () => {
    const stylizeRes = await fetch(`${baseUrl}/api/avatars/stylize`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        displayName: "Avatar Global Hub",
        base64Data: `data:image/png;base64,${TINY_PNG_BASE64}`,
        mimeType: "image/png",
        voiceSlot: "default",
      }),
    });
    assert.equal(stylizeRes.status, 201);
    const { job: globalJob } = await stylizeRes.json();
    assert.equal(globalJob.campaignSlug, "global");
    assert.equal(globalJob.status, "ready_for_approval");

    const genRes = await fetch(`${baseUrl}/api/avatars/jobs/${globalJob.id}/generate-3d`, {
      method: "POST",
      headers: { Cookie: adminCookie },
    });
    assert.equal(genRes.status, 202);

    const pollRes = await fetch(`${baseUrl}/api/avatars/jobs/${globalJob.id}`);
    assert.equal(pollRes.status, 200);

    const finished = await jobManager.waitForJob(globalJob.id);
    assert.equal(finished?.status, "completed", finished?.error);
    assert.ok(finished?.avatar?.id);

    // Direct GLB upload on global route
    const validGlb = createValidMixamoGlb();
    const uploadRes = await fetch(
      `${baseUrl}/api/avatars/upload-glb?displayName=Global+GLB`,
      {
        method: "POST",
        headers: { "Content-Type": "model/gltf-binary", Cookie: adminCookie },
        body: new Uint8Array(validGlb),
      }
    );
    assert.equal(uploadRes.status, 201);
    const { avatar: glbAvatar } = await uploadRes.json();
    assert.equal(glbAvatar.displayName, "Global GLB");

    // Delete via global route
    const delRes = await fetch(`${baseUrl}/api/avatars/${glbAvatar.id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.deleted, true);
    assert.equal(
      delJson.avatars.some((a: { id: string }) => a.id === glbAvatar.id),
      false
    );
  });

  it("updates and clears voice settings on saved avatars via PATCH /api/avatars/:avatarId", async () => {
    const validGlb = createValidMixamoGlb();
    const uploadRes = await fetch(
      `${baseUrl}/api/avatars/upload-glb?displayName=Avatar+Voz+Editavel`,
      {
        method: "POST",
        headers: { "Content-Type": "model/gltf-binary", Cookie: adminCookie },
        body: new Uint8Array(validGlb),
      }
    );
    assert.equal(uploadRes.status, 201);
    const { avatar } = await uploadRes.json();

    const patchRes = await fetch(`${baseUrl}/api/avatars/${avatar.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        voiceSlot: "secret",
        customVoiceId: "JBFqnCBsd6RMkjVDRZzb",
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.equal(patchJson.avatar.voiceSlot, "secret");
    assert.equal(patchJson.avatar.customVoiceId, "JBFqnCBsd6RMkjVDRZzb");

    const listRes = await fetch(`${baseUrl}/api/avatars`);
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    const persisted = listJson.avatars.find((a: { id: string }) => a.id === avatar.id);
    assert.equal(persisted?.voiceSlot, "secret");
    assert.equal(persisted?.customVoiceId, "JBFqnCBsd6RMkjVDRZzb");

    const clearRes = await fetch(`${baseUrl}/api/avatars/${avatar.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ customVoiceId: null }),
    });
    assert.equal(clearRes.status, 200);
    const clearJson = await clearRes.json();
    assert.equal(clearJson.avatar.customVoiceId, undefined);

    const renatoRes = await fetch(`${baseUrl}/api/avatars/${avatar.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ voiceSlot: "renato" }),
    });
    assert.equal(renatoRes.status, 200);
    const renatoJson = await renatoRes.json();
    assert.equal(renatoJson.avatar.voiceSlot, "renato");

    const invalidRes = await fetch(`${baseUrl}/api/avatars/${avatar.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ customVoiceId: "voz com espaços!" }),
    });
    assert.equal(invalidRes.status, 400);

    const missingRes = await fetch(`${baseUrl}/api/avatars/inexistente-id-123`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ voiceSlot: "default" }),
    });
    assert.equal(missingRes.status, 404);
  });

  it("validates ThemeStageSchema avatarPool/drawsPerAvatar and cleans deleted avatar from campaign pool", async () => {
    const okStage = ThemeStageSchema.parse({
      avatarMode: "rotating",
      avatarPool: ["default", "av-123"],
      drawsPerAvatar: 5,
    });
    assert.deepEqual(okStage.avatarPool, ["default", "av-123"]);
    assert.equal(okStage.drawsPerAvatar, 5);

    assert.equal(ThemeStageSchema.safeParse({ drawsPerAvatar: 0 }).success, false);
    assert.equal(ThemeStageSchema.safeParse({ drawsPerAvatar: 21 }).success, false);

    const validGlb = createValidMixamoGlb();
    const uploadRes = await fetch(
      `${baseUrl}/api/avatars/upload-glb?displayName=Avatar+Pool+Cleanup`,
      {
        method: "POST",
        headers: { "Content-Type": "model/gltf-binary", Cookie: adminCookie },
        body: new Uint8Array(validGlb),
      }
    );
    assert.equal(uploadRes.status, 201);
    const { avatar } = await uploadRes.json();

    const dstiRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026`);
    const { campaign: dsti } = await dstiRes.json();
    const patchRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        theme: {
          ...dsti.theme,
          stage: {
            ...dsti.theme.stage,
            avatarMode: "rotating",
            avatarPool: ["default", avatar.id],
            drawsPerAvatar: 2,
          },
        },
      }),
    });
    assert.equal(patchRes.status, 200);

    const delRes = await fetch(`${baseUrl}/api/avatars/${avatar.id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(delRes.status, 200);

    const afterDelRes = await fetch(`${baseUrl}/api/campaigns/dsti-2026`);
    const { campaign: afterDsti } = await afterDelRes.json();
    assert.deepEqual(afterDsti.theme.stage.avatarPool, ["default"]);
    assert.equal(afterDsti.theme.stage.avatarMode, "botelinho");
    assert.equal(afterDsti.theme.stage.drawsPerAvatar, 2);
  });

  it("validates blender_work/beatriz-animated.glb has 65 Mixamo bones, 14 clips, and 5 facial morph targets when present", async () => {
    const glbPath = path.resolve(process.cwd(), "blender_work/beatriz-animated.glb");
    try {
      await fs.access(glbPath);
    } catch {
      return;
    }

    const buf = await fs.readFile(glbPath);
    const inspection = inspectGlbBuffer(buf);
    assert.equal(inspection.valid, true);
    if (!inspection.valid) return;

    assert.equal(inspection.hasMixamoRig, true);
    assert.equal(inspection.mixamoBoneCount, 65);
    assert.equal(inspection.hasEmbeddedAnimations, true);

    for (const clip of [
      "bater_palmas",
      "bater_palmas_blink",
      "falar",
      "falar_blink",
      "falar_boca",
      "impaciente",
      "impaciente_blink",
      "cocar_cabeca",
      "cocar_cabeca_blink",
      "comemorar",
      "comemorar_blink",
      "acenar",
      "acenar_blink",
      "piscar",
    ]) {
      assert.ok(inspection.animationNames.includes(clip), `missing Beatriz clip: ${clip}`);
    }

    for (const morph of ["Blink", "MouthOpen", "MouthO", "MouthWide", "MouthClose"]) {
      assert.ok(inspection.morphTargets.includes(morph), `missing Beatriz morph: ${morph}`);
    }

    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")) as {
      cameras?: unknown[];
      nodes?: Array<{ name?: string }>;
      animations?: Array<{ name: string; samplers: Array<{ input: number }> }>;
      accessors?: Array<{ count: number }>;
    };
    assert.equal((gltf.cameras ?? []).length, 0);
    const nodeNames = (gltf.nodes ?? []).map((n) => n.name ?? "");
    for (const clutter of ["Camera", "Light", "Icosphere"]) {
      assert.ok(!nodeNames.includes(clutter), `unexpected clutter node: ${clutter}`);
    }
    const mouthAnim = gltf.animations?.find((a) => a.name === "falar_boca");
    const mouthKeyframes = mouthAnim ? (gltf.accessors?.[mouthAnim.samplers[0].input]?.count ?? 0) : 0;
    assert.ok(mouthKeyframes > 10, `falar_boca expected > 10 keyframes, got ${mouthKeyframes}`);
  });
});
