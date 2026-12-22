import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { VoiceSlotSchema, type VoiceSlot } from "@shared/campaignSchema";
import { isValidVoiceId } from "../elevenlabsClient";
import type { ICampaignStore } from "../storage/campaignStore";
import type { CampaignWsHub } from "../realtime/wsHub";
import {
  MAX_GLB_BYTES,
  MAX_PHOTO_BYTES,
  type AvatarJobManager,
} from "../avatar/avatarJobManager";
import { requireRole, type EnvResolver } from "../auth/oracleAuth";
import { detectRasterImageMime } from "../http/mediaValidation";

const StylizeBodySchema = z.object({
  displayName: z.string().trim().min(1, "Informe o nome do avatar.").max(80),
  base64Data: z.string().min(10, "Foto obrigatória.").max(7_500_000),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  voiceSlot: VoiceSlotSchema.default("default"),
  customVoiceId: z.string().trim().max(64).optional(),
  styleHint: z.string().trim().max(240).optional(),
});

const Direct3DBodySchema = z.object({
  displayName: z.string().trim().min(1, "Informe o nome do avatar.").max(80),
  base64Data: z.string().min(10, "Imagem 2D obrigatória.").max(7_500_000),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  voiceSlot: VoiceSlotSchema.default("default"),
  customVoiceId: z.string().trim().max(64).optional(),
});

const Regenerate2DBodySchema = z.object({
  styleHint: z.string().trim().max(240).optional(),
});

const UploadGlbJsonBodySchema = z.object({
  displayName: z.string().trim().min(1, "Informe o nome do avatar.").max(80),
  base64Data: z.string().min(20, "Arquivo .glb obrigatório."),
  voiceSlot: VoiceSlotSchema.default("default"),
  customVoiceId: z.string().trim().max(64).optional(),
});

const UpdateAvatarBodySchema = z.object({
  displayName: z.string().trim().min(1, "Informe um nome válido para o avatar.").max(80).optional(),
  voiceSlot: VoiceSlotSchema.optional(),
  customVoiceId: z.string().trim().max(64).nullable().optional(),
});

function decodeBase64Payload(raw: string): Buffer {
  const cleaned = raw.replace(/^data:[^;]+;base64,/, "").trim();
  return Buffer.from(cleaned, "base64");
}

function getQueryString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ error: { code, message } });
}

async function resolveCampaignForRequest(
  req: Request,
  res: Response,
  store: ICampaignStore
): Promise<string | null> {
  const campaign = await store.getCampaignBySlug(req.params.slug);
  if (!campaign) {
    sendError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
    return null;
  }
  return campaign.slug;
}

async function handleStylize(
  req: Request,
  res: Response,
  jobManager: AvatarJobManager,
  campaignSlug: string
) {
  const parsed = StylizeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      "INVALID_STYLIZE_REQUEST",
      parsed.error.issues[0]?.message ?? "Dados inválidos para estilização."
    );
  }

  const photoBuffer = decodeBase64Payload(parsed.data.base64Data);
  if (photoBuffer.length === 0 || photoBuffer.length > MAX_PHOTO_BYTES) {
    return sendError(res, 400, "PHOTO_TOO_LARGE", "Foto inválida ou acima do limite de 5MB.");
  }
  const detectedMime = detectRasterImageMime(photoBuffer);
  if (!detectedMime) {
    return sendError(
      res,
      400,
      "INVALID_IMAGE_FORMAT",
      "Conteúdo da imagem inválido. Envie PNG, JPEG ou WebP válido."
    );
  }

  const capabilities = await jobManager.getCapabilities();
  if (!capabilities.geminiConfigured) {
    return sendError(
      res,
      503,
      "GEMINI_NOT_CONFIGURED",
      capabilities.geminiMessage ??
        "GEMINI_API_KEY não configurada. Configure na aba Configurações ou use o upload direto de arquivo .glb."
    );
  }

  try {
    const job = await jobManager.startStylizeJob({
      campaignSlug,
      displayName: parsed.data.displayName,
      voiceSlot: parsed.data.voiceSlot,
      customVoiceId: parsed.data.customVoiceId,
      photoBuffer,
      mimeType: detectedMime,
      styleHint: parsed.data.styleHint,
    });
    return res.status(201).json({ job });
  } catch (err) {
    return sendError(
      res,
      502,
      "STYLIZE_FAILED",
      err instanceof Error ? err.message : "Falha na estilização 2D."
    );
  }
}

async function handleRegenerate2D(
  req: Request,
  res: Response,
  jobManager: AvatarJobManager,
  expectedCampaignSlug?: string
) {
  const parsed = Regenerate2DBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return sendError(res, 400, "INVALID_BODY", "Parâmetros inválidos.");
  }

  const existing = await jobManager.getJob(req.params.jobId);
  if (!existing || (expectedCampaignSlug && existing.campaignSlug !== expectedCampaignSlug)) {
    return sendError(res, 404, "JOB_NOT_FOUND", "Job de avatar não encontrado.");
  }

  try {
    const job = await jobManager.regenerateStylizeJob(
      req.params.jobId,
      parsed.data.styleHint
    );
    return res.json({ job });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao regenerar prévia 2D.";
    const status = msg.includes("não encontrado") ? 404 : 502;
    return sendError(res, status, "REGENERATE_FAILED", msg);
  }
}

async function handleDirect3D(
  req: Request,
  res: Response,
  jobManager: AvatarJobManager,
  campaignSlug: string
) {
  const parsed = Direct3DBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      "INVALID_DIRECT_3D_REQUEST",
      parsed.error.issues[0]?.message ?? "Dados inválidos para geração 3D direta."
    );
  }

  const photoBuffer = decodeBase64Payload(parsed.data.base64Data);
  if (photoBuffer.length === 0 || photoBuffer.length > MAX_PHOTO_BYTES) {
    return sendError(res, 400, "PHOTO_TOO_LARGE", "Imagem inválida ou acima do limite de 5MB.");
  }
  const detectedMime = detectRasterImageMime(photoBuffer);
  if (!detectedMime) {
    return sendError(
      res,
      400,
      "INVALID_IMAGE_FORMAT",
      "Conteúdo da imagem inválido. Envie PNG, JPEG ou WebP válido."
    );
  }

  const capabilities = await jobManager.getCapabilities();
  if (!capabilities.tripoConfigured) {
    return sendError(
      res,
      503,
      "TRIPO_NOT_CONFIGURED",
      "TRIPO_API_KEY não configurada. Configure na aba Configurações ou faça upload direto de um .glb."
    );
  }

  try {
    const job = await jobManager.startDirect3DFromImage({
      campaignSlug,
      displayName: parsed.data.displayName,
      voiceSlot: parsed.data.voiceSlot,
      customVoiceId: parsed.data.customVoiceId,
      photoBuffer,
      mimeType: detectedMime,
    });
    return res.status(202).json({ job });
  } catch (err) {
    return sendError(
      res,
      400,
      "GENERATE_3D_DIRECT_FAILED",
      err instanceof Error ? err.message : "Falha ao iniciar geração 3D direta."
    );
  }
}

async function handleGenerate3D(
  req: Request,
  res: Response,
  jobManager: AvatarJobManager,
  expectedCampaignSlug?: string
) {
  const existing = await jobManager.getJob(req.params.jobId);
  if (!existing || (expectedCampaignSlug && existing.campaignSlug !== expectedCampaignSlug)) {
    return sendError(res, 404, "JOB_NOT_FOUND", "Job de avatar não encontrado.");
  }

  const capabilities = await jobManager.getCapabilities();
  if (!capabilities.tripoConfigured) {
    return sendError(
      res,
      503,
      "TRIPO_NOT_CONFIGURED",
      "TRIPO_API_KEY não configurada. Configure na aba Configurações ou faça upload direto de um .glb."
    );
  }

  try {
    const job = await jobManager.triggerGenerate3D(req.params.jobId);
    return res.status(202).json({ job });
  } catch (err) {
    return sendError(
      res,
      400,
      "GENERATE_3D_FAILED",
      err instanceof Error ? err.message : "Falha ao iniciar geração 3D."
    );
  }
}

async function handleGetJob(
  req: Request,
  res: Response,
  jobManager: AvatarJobManager,
  expectedCampaignSlug?: string
) {
  const job = await jobManager.getJob(req.params.jobId);
  if (!job || (expectedCampaignSlug && job.campaignSlug !== expectedCampaignSlug)) {
    return sendError(res, 404, "JOB_NOT_FOUND", "Job de avatar não encontrado.");
  }
  return res.json({ job });
}

function decodeHeaderAvatarName(rawHeader: unknown, res: Response): string | null {
  if (typeof rawHeader !== "string") return "";
  try {
    return decodeURIComponent(rawHeader).trim();
  } catch {
    sendError(res, 400, "INVALID_AVATAR_NAME", "Cabeçalho x-avatar-name malformado.");
    return null;
  }
}

function parseGlbUploadInput(
  req: Request,
  res: Response
): {
  displayName: string;
  voiceSlot: VoiceSlot;
  customVoiceId?: string;
  glbBuffer: Buffer;
} | null {
  if (Buffer.isBuffer(req.body)) {
    let displayName = getQueryString(req.query.displayName);
    if (!displayName) {
      const decodedHeader = decodeHeaderAvatarName(req.headers["x-avatar-name"], res);
      if (decodedHeader === null) return null;
      displayName = decodedHeader;
    }
    const rawVoice =
      getQueryString(req.query.voiceSlot) ||
      (typeof req.headers["x-avatar-voice-slot"] === "string"
        ? req.headers["x-avatar-voice-slot"].trim()
        : "");
    const rawCustomVoice =
      getQueryString(req.query.customVoiceId) ||
      (typeof req.headers["x-avatar-custom-voice"] === "string"
        ? req.headers["x-avatar-custom-voice"].trim()
        : "");
    const voiceSlotParsed = VoiceSlotSchema.safeParse(rawVoice);
    return {
      displayName,
      voiceSlot: voiceSlotParsed.success ? voiceSlotParsed.data : "default",
      customVoiceId: rawCustomVoice || undefined,
      glbBuffer: req.body,
    };
  }

  const parsed = UploadGlbJsonBodySchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(
      res,
      400,
      "INVALID_GLB_UPLOAD",
      parsed.error.issues[0]?.message ?? "Payload de upload .glb inválido."
    );
    return null;
  }
  return {
    displayName: parsed.data.displayName,
    voiceSlot: parsed.data.voiceSlot,
    customVoiceId: parsed.data.customVoiceId || undefined,
    glbBuffer: decodeBase64Payload(parsed.data.base64Data),
  };
}

async function handleUploadGlb(
  req: Request,
  res: Response,
  jobManager: AvatarJobManager
) {
  const input = parseGlbUploadInput(req, res);
  if (!input) return;

  if (!input.displayName || input.displayName.length > 80) {
    return sendError(
      res,
      400,
      "INVALID_AVATAR_NAME",
      "Informe um nome válido para o avatar (1 a 80 caracteres)."
    );
  }
  if (input.glbBuffer.length === 0 || input.glbBuffer.length > MAX_GLB_BYTES) {
    return sendError(
      res,
      400,
      "GLB_TOO_LARGE",
      "Arquivo .glb vazio ou acima do limite de 25MB."
    );
  }

  try {
    const { avatar, inspection } = await jobManager.importDirectGlb(input);
    return res.status(201).json({ avatar, inspection });
  } catch (err) {
    return sendError(
      res,
      400,
      "INVALID_GLB_FILE",
      err instanceof Error ? err.message : "Arquivo .glb inválido."
    );
  }
}

async function handleDeleteAvatar(
  req: Request,
  res: Response,
  store: ICampaignStore,
  wsHub?: CampaignWsHub
) {
  const avatarId = req.params.avatarId;
  const deleted = await store.deleteCustomAvatar(avatarId);
  if (!deleted) {
    return sendError(res, 404, "AVATAR_NOT_FOUND", "Avatar customizado não encontrado.");
  }

  const summaries = await store.listCampaigns();
  for (const summary of summaries) {
    const cmp = await store.getCampaignBySlug(summary.slug);
    const inPool = cmp?.theme.stage.avatarPool?.includes(avatarId) ?? false;
    const isActive = cmp && (cmp.activeAvatarId === avatarId || cmp.theme.stage.activeAvatarId === avatarId);
    if (!cmp || (!isActive && !inPool)) continue;

    const updated = await store.updateCampaign(cmp.slug, (current) => {
      const nextPool = current.theme.stage.avatarPool?.filter((id) => id !== avatarId);
      let nextMode = current.theme.stage.avatarMode;
      let nextActiveId = current.theme.stage.activeAvatarId === avatarId ? undefined : current.theme.stage.activeAvatarId;

      if (nextPool && nextPool.length === 0) {
        nextMode = current.theme.stage.avatarMode === "none" ? "none" : "rotating";
        nextActiveId = undefined;
      } else if (nextPool && nextPool.length === 1) {
        const solo = nextPool[0];
        nextMode = solo === "default" ? "botelinho" : solo === "secret" ? "secret" : "custom";
        nextActiveId = solo === "default" || solo === "secret" ? undefined : solo;
      } else if (current.theme.stage.avatarMode === "custom" && current.theme.stage.activeAvatarId === avatarId) {
        nextMode = "rotating";
      }

      return {
        ...current,
        activeAvatarId: current.activeAvatarId === avatarId ? nextActiveId : current.activeAvatarId,
        theme: {
          ...current.theme,
          stage: {
            ...current.theme.stage,
            avatarMode: nextMode,
            activeAvatarId: nextActiveId,
            avatarPool: nextPool && nextPool.length > 0 ? nextPool : undefined,
          },
        },
      };
    });
    if (updated) wsHub?.broadcastCampaignUpdated(updated);
  }

  const avatars = await store.listCustomAvatars();
  wsHub?.broadcastAvatarsUpdated(avatars);
  return res.json({ deleted: true, avatars });
}

async function handleUpdateAvatar(
  req: Request,
  res: Response,
  store: ICampaignStore,
  wsHub?: CampaignWsHub
) {
  const parsed = UpdateAvatarBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return sendError(
      res,
      400,
      "INVALID_AVATAR_UPDATE",
      parsed.error.issues[0]?.message ?? "Dados de atualização inválidos."
    );
  }

  const rawVoiceId = parsed.data.customVoiceId;
  if (typeof rawVoiceId === "string" && rawVoiceId.length > 0 && !isValidVoiceId(rawVoiceId)) {
    return sendError(res, 400, "INVALID_VOICE_ID", "Voice ID ElevenLabs inválido.");
  }

  const existing = await store.getCustomAvatar(req.params.avatarId);
  if (!existing) {
    return sendError(res, 404, "AVATAR_NOT_FOUND", "Avatar customizado não encontrado.");
  }

  const nextCustomVoiceId =
    rawVoiceId === undefined
      ? existing.customVoiceId
      : rawVoiceId === null || rawVoiceId === ""
        ? undefined
        : rawVoiceId;

  const saved = await store.saveCustomAvatar({
    ...existing,
    displayName: parsed.data.displayName ?? existing.displayName,
    voiceSlot: parsed.data.voiceSlot ?? existing.voiceSlot,
    customVoiceId: nextCustomVoiceId,
  });

  const avatars = await store.listCustomAvatars();
  wsHub?.broadcastAvatarsUpdated(avatars);
  return res.json({ avatar: saved, avatars });
}

function wrapAsync(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    void fn(req, res, next).catch(next);
  };
}

export function registerAvatarRoutes(
  app: Express,
  store: ICampaignStore,
  jobManager: AvatarJobManager,
  wsHub?: CampaignWsHub,
  envResolver: EnvResolver = () => process.env
): void {
  const adminAuth = requireRole(["ADMIN"], envResolver);
  const rawGlbMiddleware = express.raw({
    type: ["model/gltf-binary", "application/octet-stream"],
    limit: "26mb",
  });

  // --- Global shared avatar library + creation routes (no event slug required) ---
  app.get(
    "/api/avatars",
    wrapAsync(async (_req, res) => {
      const [avatars, capabilities] = await Promise.all([
        store.listCustomAvatars(),
        jobManager.getCapabilities(),
      ]);
      res.json({ avatars, capabilities });
    })
  );

  app.post(
    "/api/avatars/stylize",
    adminAuth,
    wrapAsync((req, res) => handleStylize(req, res, jobManager, "global"))
  );

  app.post(
    "/api/avatars/jobs/:jobId/regenerate-2d",
    adminAuth,
    wrapAsync((req, res) => handleRegenerate2D(req, res, jobManager))
  );

  app.post(
    "/api/avatars/generate-3d-direct",
    adminAuth,
    wrapAsync((req, res) => handleDirect3D(req, res, jobManager, "global"))
  );

  app.post(
    "/api/avatars/jobs/:jobId/generate-3d",
    adminAuth,
    wrapAsync((req, res) => handleGenerate3D(req, res, jobManager))
  );

  app.get(
    "/api/avatars/jobs/:jobId",
    wrapAsync((req, res) => handleGetJob(req, res, jobManager))
  );

  app.post(
    "/api/avatars/upload-glb",
    adminAuth,
    rawGlbMiddleware,
    wrapAsync((req, res) => handleUploadGlb(req, res, jobManager))
  );

  app.delete(
    "/api/avatars/:avatarId",
    adminAuth,
    wrapAsync((req, res) => handleDeleteAvatar(req, res, store, wsHub))
  );

  app.patch(
    "/api/avatars/:avatarId",
    adminAuth,
    wrapAsync((req, res) => handleUpdateAvatar(req, res, store, wsHub))
  );

  // --- Campaign-scoped aliases (retained for backwards compatibility) ---
  app.get(
    "/api/campaigns/:slug/avatars",
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      const [avatars, capabilities] = await Promise.all([
        store.listCustomAvatars(),
        jobManager.getCapabilities(),
      ]);
      res.json({ avatars, capabilities });
    })
  );

  app.post(
    "/api/campaigns/:slug/avatars/stylize",
    adminAuth,
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      return handleStylize(req, res, jobManager, slug);
    })
  );

  app.post(
    "/api/campaigns/:slug/avatars/jobs/:jobId/regenerate-2d",
    adminAuth,
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      return handleRegenerate2D(req, res, jobManager, slug);
    })
  );

  app.post(
    "/api/campaigns/:slug/avatars/generate-3d-direct",
    adminAuth,
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      return handleDirect3D(req, res, jobManager, slug);
    })
  );

  app.post(
    "/api/campaigns/:slug/avatars/jobs/:jobId/generate-3d",
    adminAuth,
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      return handleGenerate3D(req, res, jobManager, slug);
    })
  );

  app.get(
    "/api/campaigns/:slug/avatars/jobs/:jobId",
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      return handleGetJob(req, res, jobManager, slug);
    })
  );

  app.post(
    "/api/campaigns/:slug/avatars/upload-glb",
    adminAuth,
    rawGlbMiddleware,
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      return handleUploadGlb(req, res, jobManager);
    })
  );

  app.delete(
    "/api/campaigns/:slug/avatars/:avatarId",
    adminAuth,
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      return handleDeleteAvatar(req, res, store, wsHub);
    })
  );

  app.patch(
    "/api/campaigns/:slug/avatars/:avatarId",
    adminAuth,
    wrapAsync(async (req, res) => {
      const slug = await resolveCampaignForRequest(req, res, store);
      if (!slug) return;
      return handleUpdateAvatar(req, res, store, wsHub);
    })
  );
}
