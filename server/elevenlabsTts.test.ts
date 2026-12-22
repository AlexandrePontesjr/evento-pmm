import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ELEVENLABS_MODEL_ID,
  DEFAULT_ELEVENLABS_VOICE_IDS,
  MAX_TTS_TEXT_LENGTH,
  buildVoiceSettingsForModel,
  formatAngryText,
  formatNarrationText,
  parseTtsRequestBody,
  synthesizeElevenLabsSpeech,
} from "./elevenlabsTts";

describe("parseTtsRequestBody", () => {
  it("accepts and trims valid Portuguese announcement text and preserves paragraph breaks", () => {
    const res = parseTtsRequestBody({
      text: "  Queridos servidores,\n\n\nUm abençoado   Natal!  ",
      mode: "message",
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.text, "Queridos servidores,\n\nUm abençoado Natal!");
      assert.equal(res.mode, "message");
    }
  });

  it("defaults mode to festive and voice to default, rejecting invalid payloads", () => {
    const okRes = parseTtsRequestBody({ text: "Parabéns!" });
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.mode, "festive");
      assert.equal(okRes.voice, "default");
    }

    const secretRes = parseTtsRequestBody({ text: "Surpresa!", voice: "secret" });
    assert.equal(secretRes.ok, true);
    if (secretRes.ok) assert.equal(secretRes.voice, "secret");

    const renatoRes = parseTtsRequestBody({ text: "Olá Renato!", voice: "renato" });
    assert.equal(renatoRes.ok, true);
    if (renatoRes.ok) assert.equal(renatoRes.voice, "renato");

    const beatrizRes = parseTtsRequestBody({ text: "Olá Beatriz!", voice: "beatriz" });
    assert.equal(beatrizRes.ok, true);
    if (beatrizRes.ok) assert.equal(beatrizRes.voice, "beatriz");

    assert.equal(parseTtsRequestBody({}).ok, false);
    assert.equal(parseTtsRequestBody({ text: "   " }).ok, false);
    assert.equal(parseTtsRequestBody({ text: 123 }).ok, false);
    assert.equal(parseTtsRequestBody({ text: "a".repeat(MAX_TTS_TEXT_LENGTH + 1) }).ok, false);
    assert.equal(parseTtsRequestBody({ text: "Olá", mode: "unknown" }).ok, false);
    assert.equal(parseTtsRequestBody({ text: "Olá", voice: "admin" }).ok, false);

    const angryRes = parseTtsRequestBody({ text: "ERRE Ó ELE A, FAAALTAAAA!!!", mode: "angry", voice: "secret" });
    assert.equal(angryRes.ok, true);
    if (angryRes.ok) {
      assert.equal(angryRes.mode, "angry");
      assert.equal(angryRes.voice, "secret");
    }

    const loveRes = parseTtsRequestBody({ text: "Amo todos vocês!", mode: "affectionate", voice: "secret" });
    assert.equal(loveRes.ok, true);
    if (loveRes.ok) {
      assert.equal(loveRes.mode, "affectionate");
      assert.equal(loveRes.voice, "secret");
    }
  });
});

describe("synthesizeElevenLabsSpeech", () => {
  it("returns 503 when ELEVENLABS_API_KEY or ELEVENLABS_VOICE_ID is missing", async () => {
    const res = await synthesizeElevenLabsSpeech("Parabéns, João!", {
      env: {},
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.status, 503);
      assert.equal(res.code, "TTS_NOT_CONFIGURED");
    }
  });

  it("rejects malformed voiceId to prevent URL path injection", async () => {
    const res = await synthesizeElevenLabsSpeech("Parabéns, João!", {
      env: {
        ELEVENLABS_API_KEY: "sk_test_123",
        ELEVENLABS_VOICE_ID: "../admin/keys",
      },
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.status, 500);
      assert.equal(res.code, "TTS_INVALID_CONFIG");
    }
  });

  it("calls ElevenLabs Portuguese TTS endpoint with proper headers and returns MP3 bytes", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const fakeAudio = new Uint8Array([0x49, 0x44, 0x33, 0x04]).buffer;

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(fakeAudio, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    };

    const res = await synthesizeElevenLabsSpeech("Parabéns, Ana!", {
      env: {
        ELEVENLABS_API_KEY: "sk_secret_value",
        ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
      },
      fetchImpl: mockFetch,
    });

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.contentType, "audio/mpeg");
      assert.equal(res.audioBuffer.byteLength, 4);
    }

    assert.equal(
      capturedUrl,
      "https://api.elevenlabs.io/v1/text-to-speech/pNInz6obpgDQGcFmaJgB"
    );
    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers["xi-api-key"], "sk_secret_value");
    assert.equal(headers["Accept"], "audio/mpeg");

    const parsedBody = JSON.parse(String(capturedInit?.body));
    assert.equal(parsedBody.text, "Parabéns, Ana!");
    assert.equal(parsedBody.model_id, DEFAULT_ELEVENLABS_MODEL_ID);
    assert.equal(parsedBody.language_code, "pt");
    assert.equal(parsedBody.voice_settings.stability, 0.3);
    assert.equal(parsedBody.voice_settings.style, 0.65);
    assert.equal(parsedBody.voice_settings.speed, 1.05);
  });

  it("uses warm, calm narration settings and paragraph break pauses for message mode", async () => {
    let capturedBody = "";
    const fakeAudio = new Uint8Array([0x49, 0x44, 0x33]).buffer;

    const multiParagraph =
      "Queridos servidores,\n\nQue a luz do Natal ilumine.\n\nUm abençoado Natal!";

    const res = await synthesizeElevenLabsSpeech(multiParagraph, {
      mode: "message",
      env: {
        ELEVENLABS_API_KEY: "sk_secret_value",
        ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
      },
      fetchImpl: async (_url, init) => {
        capturedBody = String(init?.body);
        return new Response(fakeAudio, {
          status: 200,
          headers: { "Content-Type": "audio/mpeg" },
        });
      },
    });

    assert.equal(res.ok, true);
    const parsed = JSON.parse(capturedBody);
    assert.equal(parsed.voice_settings.stability, 0.42);
    assert.equal(parsed.voice_settings.style, 0.38);
    assert.equal(parsed.voice_settings.speed, 0.88);
    assert.equal(
      parsed.text,
      'Queridos servidores,\n<break time="0.8s" />\nQue a luz do Natal ilumine.\n<break time="1.2s" />\nUm abençoado Natal!'
    );
    assert.equal(
      formatNarrationText(multiParagraph, "eleven_v3").includes("<break"),
      false
    );
  });

  it("routes voice='secret' to ELEVENLABS_SECRET_VOICE_ID and falls back to default secret voice ID", async () => {
    const capturedUrls: string[] = [];
    const fakeAudio = new Uint8Array([1, 2, 3]).buffer;
    const mockFetch: typeof fetch = async (url) => {
      capturedUrls.push(String(url));
      return new Response(fakeAudio, { status: 200 });
    };

    const defaultRes = await synthesizeElevenLabsSpeech("Oi!", {
      voice: "secret",
      env: { ELEVENLABS_API_KEY: "sk_secret_value" },
      fetchImpl: mockFetch,
    });
    assert.equal(defaultRes.ok, true);
    assert.equal(
      capturedUrls[0],
      `https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_ELEVENLABS_VOICE_IDS.secret}`
    );

    const okRes = await synthesizeElevenLabsSpeech("Surpresa!", {
      voice: "secret",
      env: {
        ELEVENLABS_API_KEY: "sk_secret_value",
        ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
        ELEVENLABS_SECRET_VOICE_ID: "SecretVoiceId987654",
      },
      fetchImpl: mockFetch,
    });
    assert.equal(okRes.ok, true);
    assert.equal(
      capturedUrls[1],
      "https://api.elevenlabs.io/v1/text-to-speech/SecretVoiceId987654"
    );
  });

  it("routes voice='renato' to ELEVENLABS_RENATO_ID and falls back to default RenatoJr voice ID", async () => {
    const capturedUrls: string[] = [];
    const fakeAudio = new Uint8Array([1, 2, 3]).buffer;
    const mockFetch: typeof fetch = async (url) => {
      capturedUrls.push(String(url));
      return new Response(fakeAudio, { status: 200 });
    };

    const defaultRes = await synthesizeElevenLabsSpeech("Oi!", {
      voice: "renato",
      env: { ELEVENLABS_API_KEY: "sk_secret_value" },
      fetchImpl: mockFetch,
    });
    assert.equal(defaultRes.ok, true);
    assert.equal(
      capturedUrls[0],
      `https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_ELEVENLABS_VOICE_IDS.renato}`
    );

    const okRes = await synthesizeElevenLabsSpeech("Fala, pessoal!", {
      voice: "renato",
      env: {
        ELEVENLABS_API_KEY: "sk_secret_value",
        ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
        ELEVENLABS_RENATO_ID: "CustomRenatoVoice99",
      },
      fetchImpl: mockFetch,
    });
    assert.equal(okRes.ok, true);
    assert.equal(
      capturedUrls[1],
      "https://api.elevenlabs.io/v1/text-to-speech/CustomRenatoVoice99"
    );
  });

  it("applies high-intensity angry settings for mode='angry' and warm gentle settings for mode='affectionate'", async () => {
    const captured: Array<{ mode: string; settings: Record<string, number | boolean> }> = [];
    const fakeAudio = new Uint8Array([1, 2, 3]).buffer;

    const env = {
      ELEVENLABS_API_KEY: "sk_secret_value",
      ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
      ELEVENLABS_SECRET_VOICE_ID: "SecretVoiceId987654",
    };

    const mockFetch: typeof fetch = async (_url, init) => {
      const parsed = JSON.parse(String(init?.body));
      captured.push({ mode: parsed.text, settings: parsed.voice_settings });
      return new Response(fakeAudio, { status: 200 });
    };

    const angry = await synthesizeElevenLabsSpeech("Érre!\nÓ!\nÉle!\nÁ!\n\nFALTA!!", {
      mode: "angry",
      voice: "secret",
      env,
      fetchImpl: mockFetch,
    });
    const affectionate = await synthesizeElevenLabsSpeech("Amo todos vocês!", {
      mode: "affectionate",
      voice: "secret",
      env,
      fetchImpl: mockFetch,
    });

    assert.equal(angry.ok, true);
    assert.equal(affectionate.ok, true);
    assert.equal(captured.length, 2);

    assert.equal(
      captured[0].mode,
      'Érre! <break time="0.22s" /> Ó! <break time="0.22s" /> Éle! <break time="0.22s" /> Á! <break time="0.38s" /> FALTA!!'
    );
    assert.equal(
      formatAngryText("Érre!\nÓ!\nÉle!\nÁ!\n\nFALTA!!", "eleven_v3"),
      "Érre! Ó! Éle! Á!... FALTA!!"
    );

    const angrySettings = captured[0].settings;
    const loveSettings = captured[1].settings;
    assert.ok(Number(angrySettings.style) >= 0.9, "angry style should be very intense");
    assert.ok(Number(angrySettings.stability) <= 0.2, "angry stability should be low for raw shouting energy");
    assert.ok(Number(loveSettings.speed) < Number(angrySettings.speed), "affectionate speed should be gentler than angry");
    assert.ok(Number(loveSettings.stability) > Number(angrySettings.stability), "affectionate stability should be warmer/steadier");
  });

  it("uses eleven_multilingual_v2 with clean punctuation pacing and sarcastic previous_text for mode='mocking'", async () => {
    let capturedPayload: Record<string, unknown> = {};
    const fakeAudio = new Uint8Array([1, 2, 3]).buffer;

    const res = await synthesizeElevenLabsSpeech("Érre, ó, éle, á... falta!", {
      mode: "mocking",
      voice: "secret",
      env: {
        ELEVENLABS_API_KEY: "sk_secret_value",
        ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
        ELEVENLABS_SECRET_VOICE_ID: "SecretVoiceId987654",
      },
      fetchImpl: async (_url, init) => {
        capturedPayload = JSON.parse(String(init?.body));
        return new Response(fakeAudio, { status: 200 });
      },
    });

    assert.equal(res.ok, true);
    assert.equal(capturedPayload.text, "Érre, ó, éle, á... falta!");
    assert.equal(capturedPayload.model_id, "eleven_multilingual_v2");
    assert.equal("language_code" in capturedPayload, false);
    assert.equal(typeof capturedPayload.previous_text, "string");
    assert.equal("next_text" in capturedPayload, false);

    const settings = capturedPayload.voice_settings as Record<string, number | boolean>;
    assert.equal(settings.similarity_boost, 0.95);
    assert.equal(settings.stability, 0.38);
    assert.equal(settings.style, 0.4);
    assert.equal(settings.speed, 1.02);
  });

  it("returns 502 without leaking secret details when ElevenLabs responds with error or empty audio", async () => {
    const errorFetch: typeof fetch = async () =>
      new Response("Unauthorized sk_secret_value", { status: 401 });

    const failed = await synthesizeElevenLabsSpeech("Parabéns!", {
      env: {
        ELEVENLABS_API_KEY: "sk_secret_value",
        ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
      },
      fetchImpl: errorFetch,
    });

    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.status, 502);
      assert.equal(failed.code, "TTS_UPSTREAM_ERROR");
      assert.equal(failed.message.includes("sk_secret_value"), false);
    }

    const emptyFetch: typeof fetch = async () => new Response(new Uint8Array(0), { status: 200 });
    const emptyRes = await synthesizeElevenLabsSpeech("Parabéns!", {
      env: {
        ELEVENLABS_API_KEY: "sk_secret_value",
        ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
      },
      fetchImpl: emptyFetch,
    });
    assert.equal(emptyRes.ok, false);
    if (!emptyRes.ok) {
      assert.equal(emptyRes.status, 502);
    }
  });

  it("applies eleven_v4 audio tags, pause tags, acronym expansion, and omits previous_text stage directions", async () => {
    const payloads: Array<Record<string, unknown>> = [];
    const fakeAudio = new Uint8Array([1, 2, 3]).buffer;
    const env = {
      ELEVENLABS_API_KEY: "sk_secret_value",
      ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
      ELEVENLABS_SECRET_VOICE_ID: "SecretVoiceId987654",
      ELEVENLABS_MODEL_ID: "eleven_v4",
    };

    const mockFetch: typeof fetch = async (_url, init) => {
      payloads.push(JSON.parse(String(init?.body)));
      return new Response(fakeAudio, { status: 200 });
    };

    await synthesizeElevenLabsSpeech("Parabéns, Ana!", { mode: "festive", env, fetchImpl: mockFetch });
    await synthesizeElevenLabsSpeech(
      "Queridos servidores do DSTI,\n\nQue a luz ilumine.\n\nFeliz Natal!",
      { mode: "message", env, fetchImpl: mockFetch }
    );
    await synthesizeElevenLabsSpeech("Érre!\nÓ!\n\nFALTA!!", {
      mode: "angry",
      voice: "secret",
      env,
      fetchImpl: mockFetch,
    });
    await synthesizeElevenLabsSpeech("Érre, ó, éle, á... falta!", {
      mode: "mocking",
      voice: "secret",
      env,
      fetchImpl: mockFetch,
    });
    await synthesizeElevenLabsSpeech("Amo todos vocês!", {
      mode: "affectionate",
      voice: "secret",
      env,
      fetchImpl: mockFetch,
    });

    assert.equal(payloads.length, 5);
    for (const p of payloads) {
      assert.equal(p.model_id, "eleven_v4");
      assert.equal(p.language_code, "pt");
      assert.equal("previous_text" in p, false);
    }

    assert.equal(payloads[0].text, "[excited] Parabéns, Ana!");
    assert.equal(
      payloads[1].text,
      "[warm] Queridos servidores do Dê ésse tê í,\n[pause]\nQue a luz ilumine.\n[long pause]\nFeliz Natal!"
    );
    assert.equal(payloads[2].text, "[shouting] [impatient] Érre! [pause] Ó! [long pause] FALTA!!");
    assert.equal(
      payloads[3].text,
      "[rushed] Érre ó éle á! [shouting] FALTA!!"
    );
    assert.equal(payloads[4].text, "[warm] [affectionate] Amo todos vocês!");
  });

  it("never sends style, speed, or use_speaker_boost for eleven_v4 or eleven_v4_turbo even with manual override", async () => {
    const payloads: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fakeAudio = new Uint8Array([1, 2, 3]).buffer;
    const mockFetch: typeof fetch = async (input, init) => {
      payloads.push({
        url: String(input),
        body: JSON.parse(String(init?.body)),
      });
      return new Response(fakeAudio, { status: 200 });
    };

    const override = {
      enabled: true,
      stability: 0.6,
      similarityBoost: 0.8,
      style: 0.5,
      speed: 1.1,
      useSpeakerBoost: true,
    };

    await synthesizeElevenLabsSpeech("Teste v4 auto", {
      mode: "festive",
      env: {
        ELEVENLABS_API_KEY: "sk_test",
        ELEVENLABS_VOICE_ID: "JBFqnCBsd6RMkjVDRZzb",
        ELEVENLABS_MODEL_ID: "eleven_v4",
      },
      fetchImpl: mockFetch,
    });

    await synthesizeElevenLabsSpeech("Teste v4 turbo override", {
      mode: "message",
      voiceSettings: override,
      env: {
        ELEVENLABS_API_KEY: "sk_test",
        ELEVENLABS_VOICE_ID: "JBFqnCBsd6RMkjVDRZzb",
        ELEVENLABS_MODEL_ID: "eleven_v4_turbo",
      },
      fetchImpl: mockFetch,
    });

    await synthesizeElevenLabsSpeech("Teste flash v2.5 override", {
      mode: "festive",
      voiceSettings: override,
      env: {
        ELEVENLABS_API_KEY: "sk_test",
        ELEVENLABS_VOICE_ID: "JBFqnCBsd6RMkjVDRZzb",
        ELEVENLABS_MODEL_ID: "eleven_flash_v2_5",
      },
      fetchImpl: mockFetch,
    });

    assert.equal(payloads.length, 3);
    assert.deepEqual(payloads[0].body.voice_settings, {
      stability: 0.3,
      similarity_boost: 0.78,
    });
    assert.deepEqual(payloads[1].body.voice_settings, {
      stability: 0.6,
      similarity_boost: 0.8,
    });
    assert.deepEqual(payloads[2].body.voice_settings, {
      stability: 0.6,
      similarity_boost: 0.8,
      style: 0.5,
      speed: 1.1,
      use_speaker_boost: true,
    });

    assert.deepEqual(buildVoiceSettingsForModel("eleven_v4", "festive", override), {
      stability: 0.6,
      similarity_boost: 0.8,
    });
    assert.deepEqual(buildVoiceSettingsForModel("eleven_multilingual_v2", "message", { ...override, enabled: false }), {
      stability: 0.42,
      similarity_boost: 0.8,
      style: 0.38,
      speed: 0.88,
      use_speaker_boost: true,
    });
  });

  it("maps 401/402/422/429 upstream TTS errors to friendly messages without leaking apiKey", async () => {
    for (const status of [401, 402, 422, 429]) {
      const res = await synthesizeElevenLabsSpeech("Olá!", {
        env: {
          ELEVENLABS_API_KEY: "sk_secret_do_not_leak",
          ELEVENLABS_VOICE_ID: "JBFqnCBsd6RMkjVDRZzb",
        },
        fetchImpl: async () =>
          new Response(`error with sk_secret_do_not_leak status=${status}`, { status }),
      });
      assert.equal(res.ok, false);
      if (!res.ok) {
        assert.equal(res.status, 502);
        assert.equal(res.code, "TTS_UPSTREAM_ERROR");
        assert.equal(res.upstreamStatus, status);
        assert.equal(res.message.includes("sk_secret_do_not_leak"), false);
      }
    }
  });

  it("uses Authorization Bearer header when ELEVENLABS_OAUTH_TOKEN is provided", async () => {
    let capturedHeaders: Record<string, string> | undefined;
    const res = await synthesizeElevenLabsSpeech("Olá via OAuth!", {
      env: {
        ELEVENLABS_OAUTH_TOKEN: "oauth_tts_token_abc",
        ELEVENLABS_VOICE_ID: "JBFqnCBsd6RMkjVDRZzb",
      },
      fetchImpl: async (_input, init) => {
        capturedHeaders = init?.headers as Record<string, string>;
        return new Response(Uint8Array.from([1, 2, 3, 4]), {
          status: 200,
          headers: { "Content-Type": "audio/mpeg" },
        });
      },
    });
    assert.equal(res.ok, true);
    assert.equal(capturedHeaders?.Authorization, "Bearer oauth_tts_token_abc");
    assert.equal(capturedHeaders?.["xi-api-key"], undefined);
  });

  it("routes voice='beatriz' to ELEVENLABS_BEATRIZ_ID and falls back to default Beatriz voice ID", async () => {
    const capturedUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      capturedUrls.push(String(input));
      return new Response(Uint8Array.from([1, 2, 3, 4]), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    };

    const defaultRes = await synthesizeElevenLabsSpeech("Oi, eu sou a Beatriz!", {
      voice: "beatriz",
      env: { ELEVENLABS_API_KEY: "sk_test_beatriz" },
      fetchImpl: mockFetch,
    });
    assert.equal(defaultRes.ok, true);
    assert.equal(
      capturedUrls[0],
      `https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_ELEVENLABS_VOICE_IDS.beatriz}`
    );

    const envRes = await synthesizeElevenLabsSpeech("Oi, eu sou a Beatriz!", {
      voice: "beatriz",
      env: {
        ELEVENLABS_API_KEY: "sk_test_beatriz",
        ELEVENLABS_BEATRIZ_ID: "CustomBeatrizVoice99",
      },
      fetchImpl: mockFetch,
    });
    assert.equal(envRes.ok, true);
    assert.equal(
      capturedUrls[1],
      "https://api.elevenlabs.io/v1/text-to-speech/CustomBeatrizVoice99"
    );
  });

  it("routes voice='default' to ELEVENLABS_BOTELHINHO_ID (with precedence over legacy ELEVENLABS_VOICE_ID) and falls back to default Botelhinho voice ID", async () => {
    const capturedUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      capturedUrls.push(String(input));
      return new Response(Uint8Array.from([1, 2, 3, 4]), {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    };

    const defaultRes = await synthesizeElevenLabsSpeech("Oi, eu sou o Botelhinho!", {
      voice: "default",
      env: { ELEVENLABS_API_KEY: "sk_test_botelhinho" },
      fetchImpl: mockFetch,
    });
    assert.equal(defaultRes.ok, true);
    assert.equal(
      capturedUrls[0],
      `https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_ELEVENLABS_VOICE_IDS.default}`
    );

    const envRes = await synthesizeElevenLabsSpeech("Oi, eu sou o Botelhinho!", {
      voice: "default",
      env: {
        ELEVENLABS_API_KEY: "sk_test_botelhinho",
        ELEVENLABS_BOTELHINHO_ID: "CustomBotelhinho99",
        ELEVENLABS_VOICE_ID: "LegacyVoiceShouldNotWin",
      },
      fetchImpl: mockFetch,
    });
    assert.equal(envRes.ok, true);
    assert.equal(
      capturedUrls[1],
      "https://api.elevenlabs.io/v1/text-to-speech/CustomBotelhinho99"
    );
  });
});
