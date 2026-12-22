import crypto from "node:crypto";
import type { Express, Response } from "express";
import { z } from "zod";
import { TRIPO_API_BASE } from "../avatar/tripoClient";
import {
  decorateElevenLabsPublicStatus,
  resolveEffectiveElevenLabsEnv,
  type IElevenLabsAuthManager,
} from "../elevenlabsAuth";
import { ElevenLabsVoiceSettingsSchema, synthesizeElevenLabsSpeech } from "../elevenlabsTts";
import {
  ELEVENLABS_RECOMMENDED_MODELS,
  GEMINI_IMAGE_RECOMMENDED_MODELS,
  type ISettingsStore,
} from "../storage/settingsStore";
import { registerSettingsAccountRoutes } from "./settingsAccounts";

const TRIPO_TEST_TIMEOUT_MS = 8000;

const UpdateIntegrationsBodySchema = z.object({
  tripoApiKey: z.string().max(256).nullable().optional(),
  elevenlabsApiKey: z.string().max(256).nullable().optional(),
  elevenlabsVoiceId: z.string().max(64).nullable().optional(),
  elevenlabsSecretVoiceId: z.string().max(64).nullable().optional(),
  elevenlabsRenatoVoiceId: z.string().max(64).nullable().optional(),
  elevenlabsBeatrizVoiceId: z.string().max(64).nullable().optional(),
  elevenlabsModelId: z.string().max(64).nullable().optional(),
  elevenlabsVoiceSettings: ElevenLabsVoiceSettingsSchema.nullable().optional(),
  geminiApiKey: z.string().max(256).nullable().optional(),
  photoboothModel: z.string().max(64).nullable().optional(),
  publicBaseUrl: z.string().max(256).nullable().optional(),
});

const TestElevenLabsBodySchema = z.object({
  voiceSlot: z.enum(["default", "secret", "renato", "beatriz"]).optional().default("default"),
  customVoiceId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_.-]{8,64}$/, "Voice ID customizado inválido.")
    .optional(),
});

export interface RegisterSettingsRoutesOptions {
  ttsFetch?: typeof fetch;
  ttsEnv?: Record<string, string | undefined>;
  tripoBaseUrl?: string;
  tripoFetch?: typeof fetch;
  elevenLabsAuth?: IElevenLabsAuthManager;
  uploadsDir?: string;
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

export function registerSettingsRoutes(
  app: Express,
  settingsStore: ISettingsStore,
  options: RegisterSettingsRoutesOptions = {}
): void {
  const tripoFetch = options.tripoFetch ?? fetch;
  const tripoBaseUrl = (options.tripoBaseUrl ?? TRIPO_API_BASE).replace(/\/+$/, "");

  registerSettingsAccountRoutes(app, settingsStore, {
    ttsEnv: options.ttsEnv,
    elevenLabsAuth: options.elevenLabsAuth,
  });

  app.get("/api/settings/integrations", async (_req, res, next) => {
    try {
      await settingsStore.ensureLoaded();
      const baseEnv = options.ttsEnv ?? process.env;
      const status = settingsStore.getPublicStatus(baseEnv);

      return res.json({
        tripo: status.tripo,
        elevenlabs: decorateElevenLabsPublicStatus(status.elevenlabs, options.elevenLabsAuth),
        elevenlabsModels: ELEVENLABS_RECOMMENDED_MODELS,
        photobooth: status.photobooth,
        geminiImageModels: GEMINI_IMAGE_RECOMMENDED_MODELS,
        ...(status.updatedAt ? { updatedAt: status.updatedAt } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  app.patch("/api/settings/integrations", async (req, res, next) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    try {
      const parsed = UpdateIntegrationsBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return sendError(
          res,
          400,
          "INVALID_SETTINGS_PAYLOAD",
          parsed.error.issues[0]?.message ?? "Dados de configuração inválidos.",
          requestId
        );
      }

      try {
        await settingsStore.updateSettings(parsed.data);
      } catch (err) {
        const message =
          err instanceof z.ZodError
            ? err.issues[0]?.message ?? "Valor de configuração inválido."
            : err instanceof Error
              ? err.message
              : "Falha ao validar configurações.";
        return sendError(res, 400, "INVALID_SETTINGS_VALUE", message, requestId);
      }

      const status = settingsStore.getPublicStatus(options.ttsEnv ?? process.env);
      return res.json({
        ok: true,
        tripo: status.tripo,
        elevenlabs: decorateElevenLabsPublicStatus(status.elevenlabs, options.elevenLabsAuth),
        photobooth: status.photobooth,
        ...(status.updatedAt ? { updatedAt: status.updatedAt } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/settings/integrations/test-tripo", async (_req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);

    await settingsStore.ensureLoaded();
    const effectiveEnv = settingsStore.getEffectiveEnv(options.ttsEnv ?? process.env);
    const apiKey = effectiveEnv.TRIPO_API_KEY?.trim();
    if (!apiKey) {
      return sendError(
        res,
        400,
        "TRIPO_NOT_CONFIGURED",
        "TRIPO_API_KEY não configurada. Salve sua chave acima ou no .env.",
        requestId
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TRIPO_TEST_TIMEOUT_MS);
    try {
      const upstream = await tripoFetch(`${tripoBaseUrl}/user/balance`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
        signal: controller.signal,
      });
      const payload = (await upstream.json().catch(() => ({}))) as {
        code?: number;
        message?: string;
        data?: { balance?: number; frozen?: number };
      };

      if (!upstream.ok || (payload.code !== undefined && payload.code !== 0)) {
        const status = upstream.status === 401 ? 401 : 502;
        return sendError(
          res,
          status,
          "TRIPO_TEST_FAILED",
          payload.message || `Tripo retornou HTTP ${upstream.status}. Verifique a chave informada.`,
          requestId
        );
      }

      return res.json({
        ok: true,
        balance: payload.data?.balance,
        message:
          typeof payload.data?.balance === "number"
            ? `Conexão Tripo válida! Saldo disponível: ${payload.data.balance} créditos.`
            : "Conexão Tripo validada com sucesso!",
      });
    } catch (err) {
      return sendError(
        res,
        502,
        "TRIPO_UNREACHABLE",
        err instanceof Error
          ? `Não foi possível conectar à API Tripo: ${err.message}`
          : "Não foi possível conectar à API Tripo.",
        requestId
      );
    } finally {
      clearTimeout(timer);
    }
  });

  app.post("/api/settings/integrations/test-elevenlabs", async (req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);

    const parsed = TestElevenLabsBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return sendError(
        res,
        400,
        "INVALID_TEST_REQUEST",
        "Parâmetro de voz inválido para teste.",
        requestId
      );
    }

    await settingsStore.ensureLoaded();
    const baseEnv = options.ttsEnv ?? process.env;
    const resolved = resolveEffectiveElevenLabsEnv(settingsStore, baseEnv, options.elevenLabsAuth);
    const ttsOpts = {
      mode: "message" as const,
      voice: parsed.data.voiceSlot,
      customVoiceId: parsed.data.customVoiceId,
      voiceSettings: settingsStore.getVoiceSettings(),
      fetchImpl: options.ttsFetch,
    };

    let result = await synthesizeElevenLabsSpeech(
      "Olá! A integração de voz ElevenLabs está funcionando corretamente.",
      { ...ttsOpts, env: resolved.env }
    );

    if (
      !result.ok &&
      resolved.source === "oauth" &&
      result.upstreamStatus === 401 &&
      options.elevenLabsAuth
    ) {
      const refreshed = await options.elevenLabsAuth.refreshOAuthToken();
      if (refreshed) {
        result = await synthesizeElevenLabsSpeech(
          "Olá! A integração de voz ElevenLabs está funcionando corretamente.",
          {
            ...ttsOpts,
            env: { ...resolved.env, ELEVENLABS_OAUTH_TOKEN: refreshed },
          }
        );
      }
    }

    if (!result.ok) {
      return sendError(res, result.status, result.code, result.message, requestId);
    }

    res.setHeader("Content-Type", result.contentType);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(Buffer.from(result.audioBuffer));
  });
}
