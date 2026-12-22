import crypto from "node:crypto";
import type { Express, Response } from "express";
import { z } from "zod";
import {
  decorateElevenLabsPublicStatus,
  type IElevenLabsAuthManager,
} from "../elevenlabsAuth";
import {
  AccountIdSchema,
  SAFE_ID_PATTERN,
  SAFE_MODEL_ID_PATTERN,
  type ISettingsStore,
} from "../storage/settingsStore";

const CreateTripoAccountBodySchema = z.object({
  label: z.string().trim().min(1, "Informe um nome para a conta.").max(60),
  apiKey: z.string().trim().min(4, "Chave API Tripo inválida.").max(256),
  activate: z.boolean().optional().default(true),
});

const CreateElevenLabsAccountBodySchema = z.object({
  label: z.string().trim().min(1, "Informe um nome para a conta.").max(60),
  apiKey: z.string().trim().min(4, "Chave API ElevenLabs inválida.").max(256),
  voiceId: z.string().trim().regex(SAFE_ID_PATTERN).optional(),
  secretVoiceId: z.string().trim().regex(SAFE_ID_PATTERN).optional(),
  renatoVoiceId: z.string().trim().regex(SAFE_ID_PATTERN).optional(),
  beatrizVoiceId: z.string().trim().regex(SAFE_ID_PATTERN).optional(),
  modelId: z.string().trim().regex(SAFE_MODEL_ID_PATTERN).optional(),
  activate: z.boolean().optional().default(true),
});

export interface RegisterSettingsAccountRoutesOptions {
  ttsEnv?: Record<string, string | undefined>;
  elevenLabsAuth?: IElevenLabsAuthManager;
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

function parseValidationMessage(err: unknown, fallback: string): string {
  if (err instanceof z.ZodError) {
    return err.issues[0]?.message ?? fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function registerSettingsAccountRoutes(
  app: Express,
  settingsStore: ISettingsStore,
  options: RegisterSettingsAccountRoutesOptions = {}
): void {
  const baseEnv = () => options.ttsEnv ?? process.env;

  app.post("/api/settings/accounts/tripo", async (req, res, next) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    try {
      const parsed = CreateTripoAccountBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return sendError(
          res,
          400,
          "INVALID_ACCOUNT_PAYLOAD",
          parsed.error.issues[0]?.message ?? "Dados da conta Tripo inválidos.",
          requestId
        );
      }
      const account = await settingsStore.addTripoAccount(parsed.data);
      const status = settingsStore.getPublicStatus(baseEnv());
      return res.status(201).json({ ok: true, account, tripo: status.tripo });
    } catch (err) {
      const msg = parseValidationMessage(err, "Erro ao adicionar conta Tripo.");
      if (err instanceof z.ZodError || (err instanceof Error && msg.includes("Limite"))) {
        return sendError(res, 400, "INVALID_ACCOUNT_PAYLOAD", msg, requestId);
      }
      next(err);
    }
  });

  app.post("/api/settings/accounts/tripo/:id/activate", async (req, res, next) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    try {
      const rawId = req.params.id?.trim() ?? "";
      if (rawId === "env") {
        await settingsStore.activateTripoAccount(null);
      } else {
        const idParsed = AccountIdSchema.safeParse(rawId);
        if (!idParsed.success) {
          return sendError(res, 400, "INVALID_ACCOUNT_ID", "ID de conta inválido.", requestId);
        }
        try {
          await settingsStore.activateTripoAccount(idParsed.data);
        } catch (err) {
          return sendError(
            res,
            404,
            "ACCOUNT_NOT_FOUND",
            err instanceof Error ? err.message : "Conta Tripo não encontrada.",
            requestId
          );
        }
      }
      const status = settingsStore.getPublicStatus(baseEnv());
      return res.json({ ok: true, tripo: status.tripo });
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/settings/accounts/tripo/:id", async (req, res, next) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    try {
      const idParsed = AccountIdSchema.safeParse(req.params.id?.trim() ?? "");
      if (!idParsed.success) {
        return sendError(res, 400, "INVALID_ACCOUNT_ID", "ID de conta inválido.", requestId);
      }
      const deleted = await settingsStore.deleteTripoAccount(idParsed.data);
      if (!deleted) {
        return sendError(res, 404, "ACCOUNT_NOT_FOUND", "Conta Tripo não encontrada.", requestId);
      }
      const status = settingsStore.getPublicStatus(baseEnv());
      return res.json({ ok: true, tripo: status.tripo });
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/settings/accounts/elevenlabs", async (req, res, next) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    try {
      const parsed = CreateElevenLabsAccountBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return sendError(
          res,
          400,
          "INVALID_ACCOUNT_PAYLOAD",
          parsed.error.issues[0]?.message ?? "Dados da conta ElevenLabs inválidos.",
          requestId
        );
      }
      const account = await settingsStore.addElevenLabsAccount(parsed.data);
      const status = settingsStore.getPublicStatus(baseEnv());
      return res.status(201).json({
        ok: true,
        account,
        elevenlabs: decorateElevenLabsPublicStatus(status.elevenlabs, options.elevenLabsAuth),
      });
    } catch (err) {
      const msg = parseValidationMessage(err, "Erro ao adicionar conta ElevenLabs.");
      if (err instanceof z.ZodError || (err instanceof Error && msg.includes("Limite"))) {
        return sendError(res, 400, "INVALID_ACCOUNT_PAYLOAD", msg, requestId);
      }
      next(err);
    }
  });

  app.post("/api/settings/accounts/elevenlabs/:id/activate", async (req, res, next) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    try {
      const rawId = req.params.id?.trim() ?? "";
      if (rawId === "env") {
        await settingsStore.activateElevenLabsAccount(null);
      } else {
        const idParsed = AccountIdSchema.safeParse(rawId);
        if (!idParsed.success) {
          return sendError(res, 400, "INVALID_ACCOUNT_ID", "ID de conta inválido.", requestId);
        }
        try {
          await settingsStore.activateElevenLabsAccount(idParsed.data);
        } catch (err) {
          return sendError(
            res,
            404,
            "ACCOUNT_NOT_FOUND",
            err instanceof Error ? err.message : "Conta ElevenLabs não encontrada.",
            requestId
          );
        }
      }
      const status = settingsStore.getPublicStatus(baseEnv());
      return res.json({
        ok: true,
        elevenlabs: decorateElevenLabsPublicStatus(status.elevenlabs, options.elevenLabsAuth),
      });
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/settings/accounts/elevenlabs/:id", async (req, res, next) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    try {
      const idParsed = AccountIdSchema.safeParse(req.params.id?.trim() ?? "");
      if (!idParsed.success) {
        return sendError(res, 400, "INVALID_ACCOUNT_ID", "ID de conta inválido.", requestId);
      }
      const deleted = await settingsStore.deleteElevenLabsAccount(idParsed.data);
      if (!deleted) {
        return sendError(
          res,
          404,
          "ACCOUNT_NOT_FOUND",
          "Conta ElevenLabs não encontrada.",
          requestId
        );
      }
      const status = settingsStore.getPublicStatus(baseEnv());
      return res.json({
        ok: true,
        elevenlabs: decorateElevenLabsPublicStatus(status.elevenlabs, options.elevenLabsAuth),
      });
    } catch (err) {
      next(err);
    }
  });
}
