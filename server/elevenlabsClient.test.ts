import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createInstantVoiceClone,
  deleteElevenLabsVoice,
  getElevenLabsSubscription,
  listElevenLabsVoices,
  mapElevenLabsError,
} from "./elevenlabsClient";

describe("elevenlabsClient", () => {
  it("lists and normalizes voices sorting custom voices before premade alphabetically", async () => {
    let capturedHeaders: Record<string, string> | undefined;
    const mockFetch: typeof fetch = async (input, init) => {
      assert.equal(String(input), "https://api.elevenlabs.io/v1/voices");
      capturedHeaders = init?.headers as Record<string, string>;
      return new Response(
        JSON.stringify({
          voices: [
            {
              voice_id: "JBFqnCBsd6RMkjVDRZzb",
              name: "George",
              category: "premade",
              description: "Warm British narrative voice",
              preview_url: "https://cdn.example/george.mp3",
              labels: { accent: "british", language: "en" },
              verified_languages: [{ language: "en" }, { language: "pt" }],
              settings: { stability: 0.5, similarity_boost: 0.75 },
            },
            {
              voice_id: "EXAVITQu4vr4xnSDxMaL",
              name: "Alice",
              category: "premade",
              preview_url: "https://cdn.example/alice.mp3",
              labels: { language: "en" },
            },
            {
              voice_id: "CustomVoice123456",
              name: "Locutor PMM",
              category: "cloned",
              description: "Clonagem institucional",
              preview_url: null,
              labels: { language: "pt" },
              settings: {
                stability: 0.6,
                similarity_boost: 0.85,
                style: 0.2,
                use_speaker_boost: true,
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const res = await listElevenLabsVoices("sk_secret_abc", { fetchImpl: mockFetch });
    assert.equal(res.ok, true);
    assert.equal(capturedHeaders?.["xi-api-key"], "sk_secret_abc");
    if (res.ok) {
      assert.equal(res.data.length, 3);
      assert.equal(res.data[0].voiceId, "CustomVoice123456");
      assert.equal(res.data[0].isCustom, true);
      assert.equal(res.data[0].previewUrl, null);
      assert.deepEqual(res.data[0].languages, ["pt"]);
      assert.equal(res.data[0].settings?.similarityBoost, 0.85);

      assert.equal(res.data[1].name, "Alice");
      assert.equal(res.data[1].isCustom, false);
      assert.equal(res.data[2].name, "George");
      assert.deepEqual(res.data[2].languages, ["en", "pt"]);
    }
  });

  it("normalizes subscription for free vs paid tiers", async () => {
    const freeRes = await getElevenLabsSubscription("sk_free_key", {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            tier: "free",
            status: "active",
            character_count: 2500,
            character_limit: 10000,
            next_character_count_reset_unix: 1767225600,
            voice_limit: 3,
            can_use_instant_voice_cloning: false,
            can_use_professional_voice_cloning: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
    });

    assert.equal(freeRes.ok, true);
    if (freeRes.ok) {
      assert.equal(freeRes.data.tier, "free");
      assert.equal(freeRes.data.isFreeTier, true);
      assert.equal(freeRes.data.remainingCharacters, 7500);
      assert.equal(freeRes.data.usagePercent, 25);
      assert.equal(freeRes.data.canUseInstantVoiceCloning, false);
      assert.equal(freeRes.data.canUseVoiceLibraryApi, false);
      assert.ok(freeRes.data.nextResetAt);
    }

    const paidRes = await getElevenLabsSubscription("sk_paid_key", {
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            tier: "creator",
            status: "active",
            character_count: 10000,
            character_limit: 100000,
            voice_limit: 30,
            can_use_instant_voice_cloning: true,
            can_use_professional_voice_cloning: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
    });

    assert.equal(paidRes.ok, true);
    if (paidRes.ok) {
      assert.equal(paidRes.data.isFreeTier, false);
      assert.equal(paidRes.data.canUseInstantVoiceCloning, true);
      assert.equal(paidRes.data.canUseVoiceLibraryApi, true);
      assert.equal(paidRes.data.remainingCharacters, 90000);
    }
  });

  it("sends multipart FormData with multiple files for instant voice clone without hardcoding Content-Type", async () => {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> | undefined;
    let capturedBody: BodyInit | null | undefined;

    const res = await createInstantVoiceClone(
      "sk_secret_clone",
      {
        name: "Locutor Oficial",
        description: "Amostra de estúdio",
        removeBackgroundNoise: true,
        files: [
          { name: "amostra1.mp3", type: "audio/mpeg", buffer: Buffer.from("mp3-bytes") },
          { name: "amostra2.webm", type: "audio/webm", buffer: Buffer.from("webm-bytes") },
        ],
      },
      {
        fetchImpl: async (input, init) => {
          capturedUrl = String(input);
          capturedHeaders = init?.headers as Record<string, string>;
          capturedBody = init?.body;
          return new Response(
            JSON.stringify({ voice_id: "ClonedVoice9999", requires_verification: false }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      }
    );

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.voiceId, "ClonedVoice9999");
      assert.equal(res.data.requiresVerification, false);
    }
    assert.equal(capturedUrl, "https://api.elevenlabs.io/v1/voices/add");
    assert.equal(capturedHeaders?.["xi-api-key"], "sk_secret_clone");
    assert.equal("Content-Type" in (capturedHeaders ?? {}), false);
    assert.ok(capturedBody instanceof FormData);
    assert.equal(capturedBody.get("name"), "Locutor Oficial");
    assert.equal(capturedBody.get("description"), "Amostra de estúdio");
    assert.equal(capturedBody.get("remove_background_noise"), "true");
    const sentFiles = capturedBody.getAll("files");
    assert.equal(sentFiles.length, 2);
  });

  it("rejects malformed voiceId before calling fetchImpl in deleteElevenLabsVoice", async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response(null, { status: 200 });
    };

    for (const badId of ["../admin", "short", "id/with/slash", "bad id!"]) {
      const res = await deleteElevenLabsVoice("sk_key", badId, { fetchImpl: mockFetch });
      assert.equal(res.ok, false);
      if (!res.ok) {
        assert.equal(res.status, 400);
        assert.equal(res.code, "ELEVENLABS_INVALID_VOICE_ID");
      }
    }
    assert.equal(called, false);

    let deletedUrl = "";
    const okRes = await deleteElevenLabsVoice("sk_key", "CustomVoice123456", {
      fetchImpl: async (input, init) => {
        deletedUrl = String(input);
        assert.equal(init?.method, "DELETE");
        return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
      },
    });
    assert.equal(okRes.ok, true);
    assert.equal(deletedUrl, "https://api.elevenlabs.io/v1/voices/CustomVoice123456");
  });

  it("maps upstream HTTP errors safely without leaking apiKey or raw body", () => {
    const cases: Array<{
      status: number;
      body: unknown;
      expectedStatus: number;
      expectedCode: string;
    }> = [
      { status: 401, body: { detail: { message: "Invalid key sk_secret_leaked" } }, expectedStatus: 401, expectedCode: "ELEVENLABS_UNAUTHORIZED" },
      { status: 402, body: { detail: { status: "paid_plan_required" } }, expectedStatus: 402, expectedCode: "ELEVENLABS_PLAN_REQUIRED" },
      { status: 402, body: { detail: { status: "quota_exceeded" } }, expectedStatus: 402, expectedCode: "ELEVENLABS_PLAN_REQUIRED" },
      { status: 403, body: { detail: { status: "missing_permissions" } }, expectedStatus: 403, expectedCode: "ELEVENLABS_FORBIDDEN" },
      { status: 404, body: { detail: { status: "voice_not_found" } }, expectedStatus: 404, expectedCode: "ELEVENLABS_NOT_FOUND" },
      { status: 422, body: { detail: { status: "invalid_audio" } }, expectedStatus: 422, expectedCode: "ELEVENLABS_INVALID_PARAMS" },
      { status: 429, body: { detail: { status: "too_many_requests" } }, expectedStatus: 429, expectedCode: "ELEVENLABS_RATE_LIMIT" },
      { status: 500, body: "Internal sk_secret_leaked error", expectedStatus: 502, expectedCode: "ELEVENLABS_UPSTREAM_ERROR" },
    ];

    for (const c of cases) {
      const mapped = mapElevenLabsError(c.status, c.body);
      assert.equal(mapped.ok, false);
      assert.equal(mapped.status, c.expectedStatus);
      assert.equal(mapped.code, c.expectedCode);
      assert.equal(mapped.message.includes("sk_secret_leaked"), false);
      assert.equal(JSON.stringify(mapped).includes("sk_secret_leaked"), false);
    }
  });

  it("maps 401 missing_permissions, 400 bad request, and 500 details cleanly", () => {
    const missingPerm = mapElevenLabsError(401, {
      detail: {
        status: "missing_permissions",
        message: "The API key is missing permission user_read.",
      },
    });
    assert.equal(missingPerm.status, 403);
    assert.equal(missingPerm.code, "ELEVENLABS_FORBIDDEN");
    assert.match(missingPerm.message, /user_read/);

    const badReq = mapElevenLabsError(400, {
      detail: {
        message: "Malformed voice_id parameter",
      },
    });
    assert.equal(badReq.status, 400);
    assert.equal(badReq.code, "ELEVENLABS_BAD_REQUEST");
    assert.equal(badReq.message, "Malformed voice_id parameter");

    const upstreamErr = mapElevenLabsError(500, {
      detail: {
        message: "Upstream error with key sk_should_not_leak_123",
      },
    });
    assert.equal(upstreamErr.status, 502);
    assert.equal(upstreamErr.code, "ELEVENLABS_UPSTREAM_ERROR");
    assert.match(upstreamErr.message, /HTTP 500/);
    assert.equal(upstreamErr.message.includes("sk_should_not_leak_123"), false);
  });

  it("sends Authorization Bearer header when using OAuth bearer credentials", async () => {
    let capturedHeaders: Record<string, string> | undefined;
    const res = await listElevenLabsVoices(
      { type: "bearer", value: "oauth_bearer_secret_token" },
      {
        fetchImpl: async (_input, init) => {
          capturedHeaders = init?.headers as Record<string, string>;
          return new Response(JSON.stringify({ voices: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        },
      }
    );
    assert.equal(res.ok, true);
    assert.equal(capturedHeaders?.Authorization, "Bearer oauth_bearer_secret_token");
    assert.equal(capturedHeaders?.["xi-api-key"], undefined);
  });
});
