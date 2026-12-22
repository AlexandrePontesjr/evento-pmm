import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getWinnerAnnouncementMode,
  pickFestiveAnnouncement,
  prepareWinnerAnnouncement,
  requestAnnouncementAudio,
} from "./speechService";

describe("requestAnnouncementAudio", () => {
  it("uses ElevenLabs MP3 when /api/tts/announce succeeds", async () => {
    const mp3 = new Uint8Array([1, 2, 3, 4]).buffer;
    let fallbackCalled = false;

    const result = await requestAnnouncementAudio("Parabéns, Carlos!", {
      fetchImpl: async (input, init) => {
        assert.equal(input, "/api/tts/announce");
        assert.equal(init?.method, "POST");
        assert.deepEqual(JSON.parse(String(init?.body)), {
          text: "Parabéns, Carlos!",
          mode: "festive",
          voice: "default",
        });
        return new Response(mp3, {
          status: 200,
          headers: { "Content-Type": "audio/mpeg" },
        });
      },
      fallbackSynthesize: async () => {
        fallbackCalled = true;
        return null;
      },
    });

    assert.equal(fallbackCalled, false);
    assert.ok(result);
    assert.equal(result.source, "elevenlabs");
    assert.equal(result.mimeType, "audio/mpeg");
    assert.equal(result.buffer.byteLength, 4);
  });

  it("falls back to Piper WAV when ElevenLabs returns 503 or fails", async () => {
    const wav = new Uint8Array([82, 73, 70, 70]).buffer;

    const result = await requestAnnouncementAudio("Parabéns, Bia!", {
      fetchImpl: async () => new Response("Not configured", { status: 503 }),
      fallbackSynthesize: async () => wav,
    });

    assert.ok(result);
    assert.equal(result.source, "piper");
    assert.equal(result.mimeType, "audio/wav");
    assert.equal(result.buffer.byteLength, 4);
  });

  it("returns null without invoking fallback when aborted mid-flight", async () => {
    const controller = new AbortController();
    let fallbackCalled = false;

    const result = await requestAnnouncementAudio("Parabéns, Leo!", {
      signal: controller.signal,
      fetchImpl: async () => {
        controller.abort();
        throw new DOMException("Aborted", "AbortError");
      },
      fallbackSynthesize: async () => {
        fallbackCalled = true;
        return new Uint8Array([1, 2]).buffer;
      },
    });

    assert.equal(result, null);
    assert.equal(fallbackCalled, false);
  });

  it("forwards custom mode='message' and voice='secret' to /api/tts/announce", async () => {
    const mp3 = new Uint8Array([9, 8, 7]).buffer;
    let capturedBody: unknown = null;

    const result = await requestAnnouncementAudio("Um abençoado Natal!", {
      mode: "message",
      voice: "secret",
      fetchImpl: async (_input, init) => {
        capturedBody = JSON.parse(String(init?.body));
        return new Response(mp3, { status: 200 });
      },
    });

    assert.ok(result);
    assert.deepEqual(capturedBody, {
      text: "Um abençoado Natal!",
      mode: "message",
      voice: "secret",
    });
  });

  it("uses angry mode and fiery celebratory phrases for secret winner announcements", () => {
    assert.equal(getWinnerAnnouncementMode("default"), "festive");
    assert.equal(getWinnerAnnouncementMode("secret"), "angry");

    const phrase = pickFestiveAnnouncement("Maria", "secret");
    assert.ok(phrase.includes("Maria"), `expected winner name in angry phrase: ${phrase}`);
    assert.ok(phrase.includes("!!"), `expected emphatic angry punctuation in secret phrase: ${phrase}`);
  });

  it("prepareWinnerAnnouncement returns a Promise<boolean>", async () => {
    const ready = await prepareWinnerAnnouncement("");
    assert.equal(ready, false);
  });
});
