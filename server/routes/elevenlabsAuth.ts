import crypto from "node:crypto";
import type { Express, Response } from "express";
import { z } from "zod";
import {
  decorateElevenLabsPublicStatus,
  ElevenLabsAuthError,
  type IElevenLabsAuthManager,
} from "../elevenlabsAuth";
import type { ISettingsStore } from "../storage/settingsStore";

const SubmitCallbackBodySchema = z.object({
  sessionId: z.string().trim().min(1, "Sessão de login inválida."),
  callbackUrl: z.string().trim().min(1, "Cole a URL de redirecionamento do navegador."),
});

export interface RegisterElevenLabsAuthRoutesOptions {
  ttsEnv?: Record<string, string | undefined>;
}

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  requestId: string
): Response {
  return res.status(status).json({
    ok: false,
    error: { code, message, requestId },
  });
}

function handleAuthError(res: Response, err: unknown, fallbackCode: string, requestId: string) {
  if (err instanceof ElevenLabsAuthError) {
    return sendError(res, err.statusCode, err.code, err.message, requestId);
  }
  const msg = err instanceof Error ? err.message : "Erro na autenticação ElevenLabs.";
  return sendError(res, 502, fallbackCode, msg, requestId);
}

export function registerElevenLabsAuthRoutes(
  app: Express,
  settingsStore: ISettingsStore,
  authManager: IElevenLabsAuthManager,
  options: RegisterElevenLabsAuthRoutesOptions = {}
): void {
  const baseEnv = () => options.ttsEnv ?? process.env;

  app.get("/api/settings/elevenlabs/auth/status", (_req, res) => {
    return res.json(authManager.getStatus());
  });

  app.post("/api/settings/elevenlabs/auth/start", async (_req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    try {
      const started = await authManager.startLogin();
      return res.json({ ok: true, ...started });
    } catch (err) {
      return handleAuthError(res, err, "AUTH_START_FAILED", requestId);
    }
  });

  app.post("/api/settings/elevenlabs/auth/submit", async (req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    const parsed = SubmitCallbackBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return sendError(
        res,
        400,
        "INVALID_AUTH_SUBMIT",
        parsed.error.issues[0]?.message ?? "Parâmetros de confirmação inválidos.",
        requestId
      );
    }

    try {
      await authManager.submitCallbackUrl(parsed.data.sessionId, parsed.data.callbackUrl);
      await settingsStore.ensureLoaded();
      const status = settingsStore.getPublicStatus(baseEnv());
      return res.json({
        ok: true,
        authenticated: true,
        elevenlabs: decorateElevenLabsPublicStatus(status.elevenlabs, authManager),
      });
    } catch (err) {
      return handleAuthError(res, err, "AUTH_SUBMIT_FAILED", requestId);
    }
  });

  app.post("/api/settings/elevenlabs/auth/cancel", async (_req, res) => {
    await authManager.cancelLogin();
    return res.json({ ok: true });
  });

  app.post("/api/settings/elevenlabs/auth/logout", async (_req, res) => {
    await authManager.logout();
    await settingsStore.ensureLoaded();
    const status = settingsStore.getPublicStatus(baseEnv());
    return res.json({
      ok: true,
      elevenlabs: decorateElevenLabsPublicStatus(status.elevenlabs, authManager),
    });
  });
}
