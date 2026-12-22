import crypto from "node:crypto";
import path from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import {
  resolveEffectiveElevenLabsEnv,
  type IElevenLabsAuthManager,
  type ResolvedElevenLabsAuth,
} from "../elevenlabsAuth";
import {
  createInstantVoiceClone,
  deleteElevenLabsVoice,
  getElevenLabsSubscription,
  isValidVoiceId,
  listElevenLabsVoices,
  type CloneAudioFile,
  type ElevenLabsCredential,
  type ElevenLabsResult,
} from "../elevenlabsClient";
import type { ISettingsStore } from "../storage/settingsStore";

const MAX_CLONE_TOTAL_BYTES = 25 * 1024 * 1024;
const MAX_CLONE_FILE_BYTES = 10 * 1024 * 1024;
const MAX_CLONE_FILES = 10;

const ALLOWED_AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".m4a", ".webm", ".ogg"]);
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/webm",
  "audio/ogg",
  "video/webm",
]);

export interface RegisterElevenLabsVoiceRoutesOptions {
  fetchImpl?: typeof fetch;
  ttsEnv?: Record<string, string | undefined>;
  elevenLabsAuth?: IElevenLabsAuthManager;
}

interface ParsedClonePayload {
  name: string;
  description?: string;
  removeBackgroundNoise: boolean;
  files: CloneAudioFile[];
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

async function requireElevenLabsCredential(
  settingsStore: ISettingsStore,
  baseEnv: Record<string, string | undefined>,
  res: Response,
  requestId: string,
  oauthAuth?: IElevenLabsAuthManager
): Promise<ResolvedElevenLabsAuth | null> {
  await settingsStore.ensureLoaded();
  const resolved = resolveEffectiveElevenLabsEnv(settingsStore, baseEnv, oauthAuth);
  if (!resolved.credential) {
    sendError(
      res,
      400,
      "ELEVENLABS_NOT_CONFIGURED",
      "Conecte sua conta ElevenLabs pelo navegador ou salve uma API Key antes de gerenciar vozes.",
      requestId
    );
    return null;
  }
  return resolved;
}

async function withOAuthRefreshRetry<T>(
  resolved: ResolvedElevenLabsAuth,
  oauthAuth: IElevenLabsAuthManager | undefined,
  action: (credential: ElevenLabsCredential) => Promise<ElevenLabsResult<T>>
): Promise<ElevenLabsResult<T>> {
  const credential = resolved.credential!;
  const first = await action(credential);
  if (
    !first.ok &&
    resolved.source === "oauth" &&
    first.upstreamStatus === 401 &&
    oauthAuth
  ) {
    const refreshed = await oauthAuth.refreshOAuthToken();
    if (refreshed) {
      return action({ type: "bearer", value: refreshed });
    }
  }
  return first;
}

function normalizeBaseMime(rawMime: string): string {
  return rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
}

function isAllowedAudioFile(filename: string, rawMime: string): boolean {
  const ext = path.extname(filename).toLowerCase();
  if (ext && !ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
    return false;
  }
  const baseMime = normalizeBaseMime(rawMime);
  if (baseMime && baseMime !== "application/octet-stream" && !ALLOWED_AUDIO_MIMES.has(baseMime)) {
    return false;
  }
  return Boolean(ext || (baseMime && ALLOWED_AUDIO_MIMES.has(baseMime)));
}

function parseBooleanField(raw: FormDataEntryValue | null, defaultValue: boolean): boolean {
  if (typeof raw !== "string") return defaultValue;
  const clean = raw.trim().toLowerCase();
  if (clean === "false" || clean === "0" || clean === "no") return false;
  if (clean === "true" || clean === "1" || clean === "yes") return true;
  return defaultValue;
}

async function parseMultipartCloneRequest(
  req: Request
): Promise<{ ok: true; data: ParsedClonePayload } | { ok: false; status: number; code: string; message: string }> {
  const contentType = req.headers["content-type"];
  if (!contentType || !contentType.toLowerCase().startsWith("multipart/form-data")) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CONTENT_TYPE",
      message: "Envie os áudios usando multipart/form-data.",
    };
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "EMPTY_MULTIPART_BODY",
      message: "Nenhum dado de clonagem foi enviado.",
    };
  }

  let formData: FormData;
  try {
    formData = await new Response(new Uint8Array(req.body), {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    return {
      ok: false,
      status: 400,
      code: "INVALID_MULTIPART_BODY",
      message: "Não foi possível ler o formulário multipart enviado.",
    };
  }

  const rawName = formData.get("name");
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (name.length < 2 || name.length > 80) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_VOICE_NAME",
      message: "Informe um nome para a voz entre 2 e 80 caracteres.",
    };
  }

  const rawDesc = formData.get("description");
  const description = typeof rawDesc === "string" ? rawDesc.trim() : "";
  if (description.length > 500) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_VOICE_DESCRIPTION",
      message: "A descrição da voz deve ter no máximo 500 caracteres.",
    };
  }

  const removeBackgroundNoise = parseBooleanField(formData.get("removeBackgroundNoise"), true);
  const rawEntries = formData.getAll("files");
  const fileEntries = rawEntries.filter(
    (entry): entry is File => typeof entry === "object" && entry !== null && typeof entry.arrayBuffer === "function"
  );

  if (fileEntries.length === 0 || fileEntries.length > MAX_CLONE_FILES) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_AUDIO_FILES_COUNT",
      message: `Envie entre 1 e ${MAX_CLONE_FILES} arquivos de áudio.`,
    };
  }

  let totalBytes = 0;
  const files: CloneAudioFile[] = [];

  for (let i = 0; i < fileEntries.length; i++) {
    const entry = fileEntries[i];
    const fileName = entry.name?.trim() || `amostra-${i + 1}.webm`;
    const fileMime = entry.type || "application/octet-stream";

    if (entry.size <= 0) {
      return {
        ok: false,
        status: 400,
        code: "EMPTY_AUDIO_FILE",
        message: `O arquivo "${fileName}" está vazio.`,
      };
    }
    if (entry.size > MAX_CLONE_FILE_BYTES) {
      return {
        ok: false,
        status: 400,
        code: "AUDIO_FILE_TOO_LARGE",
        message: `O arquivo "${fileName}" excede o limite de 10 MB por amostra.`,
      };
    }
    if (!isAllowedAudioFile(fileName, fileMime)) {
      return {
        ok: false,
        status: 400,
        code: "UNSUPPORTED_AUDIO_FORMAT",
        message: `Formato não suportado para "${fileName}". Use .mp3, .wav, .m4a, .webm ou .ogg.`,
      };
    }

    totalBytes += entry.size;
    if (totalBytes > MAX_CLONE_TOTAL_BYTES) {
      return {
        ok: false,
        status: 413,
        code: "PAYLOAD_TOO_LARGE",
        message: "Os arquivos excedem o limite total de 25 MB.",
      };
    }

    const buffer = Buffer.from(await entry.arrayBuffer());
    files.push({
      name: path.basename(fileName),
      type: normalizeBaseMime(fileMime) || "audio/webm",
      buffer,
    });
  }

  return {
    ok: true,
    data: {
      name,
      ...(description ? { description } : {}),
      removeBackgroundNoise,
      files,
    },
  };
}

function createCloneMultipartMiddleware() {
  const rawParser = express.raw({ type: "multipart/form-data", limit: "25mb" });
  return (req: Request, res: Response, next: NextFunction) => {
    rawParser(req, res, (err: unknown) => {
      if (!err) return next();
      const requestId = crypto.randomUUID();
      res.setHeader("X-Request-Id", requestId);
      const errObj = err as { type?: string; status?: number } | null;
      if (errObj?.type === "entity.too.large" || errObj?.status === 413) {
        return sendError(
          res,
          413,
          "PAYLOAD_TOO_LARGE",
          "Os arquivos excedem o limite máximo de 25 MB.",
          requestId
        );
      }
      return sendError(
        res,
        400,
        "INVALID_MULTIPART_BODY",
        "Erro ao processar upload multipart de áudio.",
        requestId
      );
    });
  };
}

export function registerElevenLabsVoiceRoutes(
  app: Express,
  settingsStore: ISettingsStore,
  options: RegisterElevenLabsVoiceRoutesOptions = {}
): void {
  const baseEnv = options.ttsEnv ?? process.env;
  const cloneMultipart = createCloneMultipartMiddleware();

  app.get("/api/settings/elevenlabs/voices", async (_req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);

    const resolved = await requireElevenLabsCredential(
      settingsStore,
      baseEnv,
      res,
      requestId,
      options.elevenLabsAuth
    );
    if (!resolved) return;

    const result = await withOAuthRefreshRetry(resolved, options.elevenLabsAuth, (cred) =>
      listElevenLabsVoices(cred, { fetchImpl: options.fetchImpl })
    );
    if (!result.ok) {
      return sendError(res, result.status, result.code, result.message, requestId);
    }

    return res.json({
      ok: true,
      voices: result.data,
      fetchedAt: new Date().toISOString(),
    });
  });

  app.get("/api/settings/elevenlabs/subscription", async (_req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);

    const resolved = await requireElevenLabsCredential(
      settingsStore,
      baseEnv,
      res,
      requestId,
      options.elevenLabsAuth
    );
    if (!resolved) return;

    const result = await withOAuthRefreshRetry(resolved, options.elevenLabsAuth, (cred) =>
      getElevenLabsSubscription(cred, { fetchImpl: options.fetchImpl })
    );
    if (!result.ok) {
      return sendError(res, result.status, result.code, result.message, requestId);
    }

    return res.json({
      ok: true,
      subscription: result.data,
    });
  });

  app.post("/api/settings/elevenlabs/voices/clone", cloneMultipart, async (req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);

    const resolved = await requireElevenLabsCredential(
      settingsStore,
      baseEnv,
      res,
      requestId,
      options.elevenLabsAuth
    );
    if (!resolved) return;

    const parsed = await parseMultipartCloneRequest(req);
    if (!parsed.ok) {
      return sendError(res, parsed.status, parsed.code, parsed.message, requestId);
    }

    const result = await withOAuthRefreshRetry(resolved, options.elevenLabsAuth, (cred) =>
      createInstantVoiceClone(cred, parsed.data, {
        fetchImpl: options.fetchImpl,
      })
    );
    if (!result.ok) {
      return sendError(res, result.status, result.code, result.message, requestId);
    }

    return res.status(201).json({
      ok: true,
      voiceId: result.data.voiceId,
      requiresVerification: result.data.requiresVerification,
    });
  });

  app.delete("/api/settings/elevenlabs/voices/:voiceId", async (req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);

    const voiceId = req.params.voiceId?.trim() ?? "";
    if (!isValidVoiceId(voiceId)) {
      return sendError(
        res,
        400,
        "ELEVENLABS_INVALID_VOICE_ID",
        "Voice ID inválido para exclusão.",
        requestId
      );
    }

    const resolved = await requireElevenLabsCredential(
      settingsStore,
      baseEnv,
      res,
      requestId,
      options.elevenLabsAuth
    );
    if (!resolved) return;

    const result = await withOAuthRefreshRetry(resolved, options.elevenLabsAuth, (cred) =>
      deleteElevenLabsVoice(cred, voiceId, {
        fetchImpl: options.fetchImpl,
      })
    );
    if (!result.ok) {
      return sendError(res, result.status, result.code, result.message, requestId);
    }

    const status = settingsStore.getPublicStatus(baseEnv);
    const clearedSlots: Array<"default" | "secret" | "renato" | "beatriz"> = [];
    const patch: {
      elevenlabsVoiceId?: null;
      elevenlabsSecretVoiceId?: null;
      elevenlabsRenatoVoiceId?: null;
      elevenlabsBeatrizVoiceId?: null;
    } = {};

    if (status.elevenlabs.voiceIdSource === "saved" && status.elevenlabs.voiceId === voiceId) {
      patch.elevenlabsVoiceId = null;
      clearedSlots.push("default");
    }
    if (
      status.elevenlabs.secretVoiceIdSource === "saved" &&
      status.elevenlabs.secretVoiceId === voiceId
    ) {
      patch.elevenlabsSecretVoiceId = null;
      clearedSlots.push("secret");
    }
    if (
      status.elevenlabs.renatoVoiceIdSource === "saved" &&
      status.elevenlabs.renatoVoiceId === voiceId
    ) {
      patch.elevenlabsRenatoVoiceId = null;
      clearedSlots.push("renato");
    }
    if (
      status.elevenlabs.beatrizVoiceIdSource === "saved" &&
      status.elevenlabs.beatrizVoiceId === voiceId
    ) {
      patch.elevenlabsBeatrizVoiceId = null;
      clearedSlots.push("beatriz");
    }

    if (clearedSlots.length > 0) {
      await settingsStore.updateSettings(patch);
    }

    return res.json({
      ok: true,
      deleted: true,
      voiceId,
      clearedSlots,
    });
  });
}
