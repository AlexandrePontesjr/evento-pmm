import { describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { registerRoutes } from "./routes";

describe("POST /api/tts/announce route", () => {
  it("does not abort the upstream ElevenLabs fetch after express.json reads the body", async () => {
    const app = express();
    app.use(express.json());
    const httpServer = createServer(app);

    const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]).buffer;
    let signalWasAborted = true;

    await registerRoutes(httpServer, app, {
      ttsEnv: {
        ELEVENLABS_API_KEY: "sk_test_key",
        ELEVENLABS_VOICE_ID: "pNInz6obpgDQGcFmaJgB",
      },
      ttsFetch: async (_input, init) => {
        // Yield to event loop so any premature req 'close' event would fire first
        await new Promise((r) => setTimeout(r, 30));
        signalWasAborted = Boolean(init?.signal?.aborted);
        if (signalWasAborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        return new Response(fakeMp3, {
          status: 200,
          headers: { "Content-Type": "audio/mpeg" },
        });
      },
    });

    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = httpServer.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/api/tts/announce`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Parabéns, Maria!" }),
      });

      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "audio/mpeg");
      assert.equal(signalWasAborted, false);
      const buf = await res.arrayBuffer();
      assert.equal(buf.byteLength, 5);
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });
});
