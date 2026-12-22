import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  AvatarJobSchema,
  CustomAvatarSchema,
  type AvatarJob,
  type CustomAvatar,
  type VoiceSlot,
} from "@shared/campaignSchema";
import type { ICampaignStore } from "../storage/campaignStore";
import type { CampaignWsHub } from "../realtime/wsHub";
import {
  GeminiDirectAvatarStylizer,
  type IAvatarStylizer,
  type SupportedPhotoMimeType,
} from "./avatarStylizer";
import { TripoPlatformProvider, type IAvatar3DProvider } from "./tripoClient";
import { inspectGlbBuffer, type GlbInspectionValid } from "./glbInspect";

export interface AvatarCapabilities {
  geminiConfigured: boolean;
  geminiMessage?: string;
  tripoConfigured: boolean;
  directGlbUpload: boolean;
  styleReferenceAvailable: boolean;
}

export interface StartStylizeJobParams {
  campaignSlug?: string;
  displayName: string;
  voiceSlot?: VoiceSlot;
  customVoiceId?: string;
  photoBuffer: Buffer;
  mimeType: SupportedPhotoMimeType;
  styleHint?: string;
}

export interface StartDirect3DParams {
  campaignSlug?: string;
  displayName: string;
  voiceSlot?: VoiceSlot;
  customVoiceId?: string;
  photoBuffer: Buffer;
  mimeType: SupportedPhotoMimeType;
}

export interface ImportDirectGlbParams {
  displayName: string;
  voiceSlot?: VoiceSlot;
  customVoiceId?: string;
  glbBuffer: Buffer;
  previewImageBuffer?: Buffer;
  previewMimeType?: SupportedPhotoMimeType;
}

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_GLB_BYTES = 25 * 1024 * 1024;

function mimeToExt(mime: SupportedPhotoMimeType): string {
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/webp") return ".webp";
  return ".png";
}

function extToMime(filePath: string): SupportedPhotoMimeType {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
}

function sanitizeId(raw: string): string {
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safe || safe !== raw) {
    throw new Error("Identificador inválido.");
  }
  return safe;
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await fs.rename(tmpPath, filePath);
      return;
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if ((code === "EPERM" || code === "EBUSY") && attempt < 4) {
        await new Promise((r) => setTimeout(r, 15 * (attempt + 1)));
        continue;
      }
      await fs.unlink(tmpPath).catch(() => undefined);
      throw err;
    }
  }
}

export class AvatarJobManager {
  private readonly store: ICampaignStore;
  private readonly jobsDir: string;
  private readonly avatarsUploadDir: string;
  private readonly jobFilesDir: string;
  private readonly stylizer: IAvatarStylizer;
  private readonly provider3d: IAvatar3DProvider;
  private readonly wsHub?: CampaignWsHub;
  private readonly activePromises = new Map<string, Promise<AvatarJob>>();

  constructor(options: {
    store: ICampaignStore;
    stylizer?: IAvatarStylizer;
    provider3d?: IAvatar3DProvider;
    tripoApiKeyResolver?: () => string | undefined;
    geminiApiKeyResolver?: () => string | undefined;
    geminiModelResolver?: () => string | undefined;
    wsHub?: CampaignWsHub;
    geminiFetch?: typeof fetch;
  }) {
    this.store = options.store;
    this.jobsDir = path.join(options.store.getBaseDir(), "avatar-jobs");
    this.avatarsUploadDir = path.join(options.store.getUploadsDir(), "avatars");
    this.jobFilesDir = path.join(this.avatarsUploadDir, "jobs");
    this.stylizer =
      options.stylizer ??
      new GeminiDirectAvatarStylizer({
        apiKeyResolver: options.geminiApiKeyResolver,
        modelResolver: options.geminiModelResolver,
        fetchImpl: options.geminiFetch,
      });
    this.provider3d =
      options.provider3d ??
      new TripoPlatformProvider({
        apiKeyResolver: options.tripoApiKeyResolver,
      });
    this.wsHub = options.wsHub;
  }

  private async ensureDirs(): Promise<void> {
    await fs.mkdir(this.jobsDir, { recursive: true });
    await fs.mkdir(this.avatarsUploadDir, { recursive: true });
    await fs.mkdir(this.jobFilesDir, { recursive: true });
  }

  private jobFilePath(jobId: string): string {
    return path.join(this.jobsDir, `${sanitizeId(jobId)}.json`);
  }

  private uploadUrlToDiskPath(url: string): string {
    const rel = url.replace(/^\/uploads\//, "");
    const resolved = path.resolve(this.store.getUploadsDir(), rel);
    const expectedRoot = path.resolve(this.avatarsUploadDir) + path.sep;
    if (!resolved.startsWith(expectedRoot)) {
      throw new Error("Caminho de arquivo de avatar inválido.");
    }
    return resolved;
  }

  async getCapabilities(): Promise<AvatarCapabilities> {
    const [styleReferenceAvailable, health] = await Promise.all([
      this.stylizer.hasStyleReference(),
      this.stylizer.checkHealth
        ? this.stylizer.checkHealth()
        : Promise.resolve<{ ready: boolean; message?: string }>({
            ready: this.stylizer.isConfigured(),
          }),
    ]);
    return {
      geminiConfigured: health.ready,
      ...(health.message ? { geminiMessage: health.message } : {}),
      tripoConfigured: this.provider3d.isConfigured(),
      directGlbUpload: true,
      styleReferenceAvailable,
    };
  }

  async getJob(jobId: string): Promise<AvatarJob | null> {
    await this.ensureDirs();
    let filePath: string;
    try {
      filePath = this.jobFilePath(jobId);
    } catch {
      return null;
    }

    try {
      const raw = await fs.readFile(filePath, "utf8");
      return AvatarJobSchema.parse(JSON.parse(raw));
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
        return null;
      }
      throw err;
    }
  }

  private async saveJob(job: AvatarJob): Promise<AvatarJob> {
    await this.ensureDirs();
    const validated = AvatarJobSchema.parse({
      ...job,
      updatedAt: new Date().toISOString(),
    });
    await atomicWriteJson(this.jobFilePath(validated.id), validated);
    this.wsHub?.broadcastAvatarJobUpdated(validated.campaignSlug, validated);
    return validated;
  }

  async startStylizeJob(params: StartStylizeJobParams): Promise<AvatarJob> {
    await this.ensureDirs();
    if (params.photoBuffer.length === 0 || params.photoBuffer.length > MAX_PHOTO_BYTES) {
      throw new Error("Foto inválida ou acima do limite de 5MB.");
    }

    const jobId = `avjob-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
    const now = new Date().toISOString();
    const srcFilename = `${jobId}-source${mimeToExt(params.mimeType)}`;
    await fs.writeFile(path.join(this.jobFilesDir, srcFilename), params.photoBuffer);
    const sourceImageUrl = `/uploads/avatars/jobs/${srcFilename}`;

    let job = await this.saveJob({
      id: jobId,
      campaignSlug: params.campaignSlug ?? "global",
      displayName: params.displayName.trim(),
      voiceSlot: params.voiceSlot ?? "default",
      customVoiceId: params.customVoiceId?.trim() || undefined,
      status: "awaiting_2d",
      progress: 15,
      stageMessage: "Gerando prévia 2D estilizada via Google Gemini...",
      sourceImageUrl,
      createdAt: now,
      updatedAt: now,
    });

    try {
      const styled = await this.stylizer.stylizePhoto({
        photoBuffer: params.photoBuffer,
        mimeType: params.mimeType,
        styleHint: params.styleHint,
      });

      const previewFilename = `${jobId}-2d-${Date.now().toString(36)}${mimeToExt(styled.mimeType)}`;
      await fs.writeFile(path.join(this.jobFilesDir, previewFilename), styled.imageBuffer);

      job = await this.saveJob({
        ...job,
        status: "ready_for_approval",
        progress: 35,
        stageMessage: "Prévia 2D pronta! Aprove ou regenere antes de criar o modelo 3D.",
        previewImageUrl: `/uploads/avatars/jobs/${previewFilename}`,
        error: undefined,
      });
      return job;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao estilizar imagem 2D.";
      await this.saveJob({
        ...job,
        status: "failed",
        stageMessage: "Falha na estilização 2D.",
        error: message,
      });
      throw err;
    }
  }

  async regenerateStylizeJob(jobId: string, styleHint?: string): Promise<AvatarJob> {
    const existing = await this.getJob(jobId);
    if (!existing) {
      throw new Error("Job de avatar não encontrado.");
    }
    if (!existing.sourceImageUrl) {
      throw new Error("Foto original deste job não está mais disponível.");
    }

    const srcPath = this.uploadUrlToDiskPath(existing.sourceImageUrl);
    const photoBuffer = await fs.readFile(srcPath);
    const mimeType = extToMime(srcPath);

    let job = await this.saveJob({
      ...existing,
      status: "awaiting_2d",
      progress: 15,
      stageMessage: "Regenerando prévia 2D estilizada...",
      error: undefined,
    });

    try {
      const styled = await this.stylizer.stylizePhoto({
        photoBuffer,
        mimeType,
        styleHint,
      });

      const previewFilename = `${jobId}-2d-${Date.now().toString(36)}${mimeToExt(styled.mimeType)}`;
      await fs.writeFile(path.join(this.jobFilesDir, previewFilename), styled.imageBuffer);

      job = await this.saveJob({
        ...job,
        status: "ready_for_approval",
        progress: 35,
        stageMessage: "Nova prévia 2D pronta para aprovação!",
        previewImageUrl: `/uploads/avatars/jobs/${previewFilename}`,
        error: undefined,
      });
      return job;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao regenerar imagem 2D.";
      await this.saveJob({
        ...job,
        status: "failed",
        stageMessage: "Falha ao regenerar prévia 2D.",
        error: message,
      });
      throw err;
    }
  }

  async triggerGenerate3D(jobId: string): Promise<AvatarJob> {
    const existing = await this.getJob(jobId);
    if (!existing) {
      throw new Error("Job de avatar não encontrado.");
    }
    if (!existing.previewImageUrl) {
      throw new Error("Prévia 2D não encontrada para gerar o avatar 3D.");
    }
    if (!this.provider3d.isConfigured()) {
      throw new Error(
        "TRIPO_API_KEY não configurada. Configure ou troque a conta em /configuracoes (ou no .env) ou faça upload direto de um .glb."
      );
    }

    if (
      existing.status === "generating_3d" ||
      existing.status === "rigging" ||
      existing.status === "downloading"
    ) {
      return existing;
    }

    const previewPath = this.uploadUrlToDiskPath(existing.previewImageUrl);
    const previewBuffer = await fs.readFile(previewPath);
    const previewMime = extToMime(previewPath);

    const startedJob = await this.saveJob({
      ...existing,
      status: "generating_3d",
      progress: 10,
      stageMessage: "Iniciando reconstrução 3D + Rig Mixamo na Tripo...",
      error: undefined,
    });

    const runner = this.runGenerate3DBackground(startedJob, previewBuffer, previewMime);
    this.activePromises.set(jobId, runner);
    runner.finally(() => {
      if (this.activePromises.get(jobId) === runner) {
        this.activePromises.delete(jobId);
      }
    });

    return startedJob;
  }

  async startDirect3DFromImage(params: StartDirect3DParams): Promise<AvatarJob> {
    await this.ensureDirs();
    if (params.photoBuffer.length === 0 || params.photoBuffer.length > MAX_PHOTO_BYTES) {
      throw new Error("Imagem inválida ou acima do limite de 5MB.");
    }
    if (!this.provider3d.isConfigured()) {
      throw new Error(
        "TRIPO_API_KEY não configurada. Configure ou troque a conta em /configuracoes (ou no .env) ou faça upload direto de um .glb."
      );
    }

    const jobId = `avjob-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
    const now = new Date().toISOString();
    const imgFilename = `${jobId}-direct2d${mimeToExt(params.mimeType)}`;
    await fs.writeFile(path.join(this.jobFilesDir, imgFilename), params.photoBuffer);
    const imgUrl = `/uploads/avatars/jobs/${imgFilename}`;

    const startedJob = await this.saveJob({
      id: jobId,
      campaignSlug: params.campaignSlug ?? "global",
      displayName: params.displayName.trim(),
      voiceSlot: params.voiceSlot ?? "default",
      customVoiceId: params.customVoiceId?.trim() || undefined,
      status: "generating_3d",
      progress: 10,
      stageMessage: "Iniciando reconstrução 3D + Rig Mixamo direto da imagem 2D...",
      sourceImageUrl: imgUrl,
      previewImageUrl: imgUrl,
      createdAt: now,
      updatedAt: now,
    });

    const runner = this.runGenerate3DBackground(startedJob, params.photoBuffer, params.mimeType);
    this.activePromises.set(jobId, runner);
    runner.finally(() => {
      if (this.activePromises.get(jobId) === runner) {
        this.activePromises.delete(jobId);
      }
    });

    return startedJob;
  }

  async waitForJob(jobId: string): Promise<AvatarJob | null> {
    const pending = this.activePromises.get(jobId);
    if (pending) {
      return await pending;
    }
    return this.getJob(jobId);
  }

  private async runGenerate3DBackground(
    initialJob: AvatarJob,
    previewBuffer: Buffer,
    previewMime: SupportedPhotoMimeType
  ): Promise<AvatarJob> {
    let current = initialJob;

    try {
      const result = await this.provider3d.generateRiggedAvatar(
        previewBuffer,
        previewMime,
        async (ev) => {
          current = await this.saveJob({
            ...current,
            status: ev.stage,
            progress: ev.progress,
            stageMessage: ev.stageMessage,
            tripoModelTaskId: ev.tripoModelTaskId ?? current.tripoModelTaskId,
            tripoRigTaskId: ev.tripoRigTaskId ?? current.tripoRigTaskId,
          });
        }
      );

      const inspection = inspectGlbBuffer(result.glbBuffer);
      if (!inspection.valid) {
        throw new Error(inspection.reason);
      }

      const avatarId = `av-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
      const glbFilename = `${avatarId}.glb`;
      const previewExt = mimeToExt(previewMime);
      const finalPreviewFilename = `${avatarId}-preview${previewExt}`;

      await fs.writeFile(path.join(this.avatarsUploadDir, glbFilename), result.glbBuffer);
      await fs.writeFile(path.join(this.avatarsUploadDir, finalPreviewFilename), previewBuffer);

      const avatar: CustomAvatar = CustomAvatarSchema.parse({
        id: avatarId,
        displayName: current.displayName,
        modelPath: `/uploads/avatars/${glbFilename}`,
        previewImageUrl: `/uploads/avatars/${finalPreviewFilename}`,
        voiceSlot: current.voiceSlot,
        customVoiceId: current.customVoiceId,
        hasEmbeddedAnimations: inspection.hasEmbeddedAnimations,
        hasMixamoRig: inspection.hasMixamoRig,
        source: "ai_pipeline",
        createdAt: new Date().toISOString(),
      });

      const savedAvatar = await this.store.saveCustomAvatar(avatar);
      const allAvatars = await this.store.listCustomAvatars();
      this.wsHub?.broadcastAvatarsUpdated(allAvatars);

      current = await this.saveJob({
        ...current,
        status: "completed",
        progress: 100,
        stageMessage: "Avatar 3D pronto e salvo na biblioteca global!",
        tripoModelTaskId: result.tripoModelTaskId,
        tripoRigTaskId: result.tripoRigTaskId,
        avatar: savedAvatar,
        error: undefined,
      });

      return current;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erro ao gerar avatar 3D com rig Mixamo.";
      current = await this.saveJob({
        ...current,
        status: "failed",
        stageMessage: "Falha ao gerar avatar 3D.",
        error: message,
      });
      return current;
    }
  }

  async importDirectGlb(
    params: ImportDirectGlbParams
  ): Promise<{ avatar: CustomAvatar; inspection: GlbInspectionValid }> {
    await this.ensureDirs();
    if (params.glbBuffer.length === 0 || params.glbBuffer.length > MAX_GLB_BYTES) {
      throw new Error("Arquivo .glb vazio ou acima do limite de 25MB.");
    }

    const inspection = inspectGlbBuffer(params.glbBuffer);
    if (!inspection.valid) {
      throw new Error(inspection.reason);
    }

    const avatarId = `av-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
    const glbFilename = `${avatarId}.glb`;
    await fs.writeFile(path.join(this.avatarsUploadDir, glbFilename), params.glbBuffer);

    let previewImageUrl: string | undefined;
    if (params.previewImageBuffer && params.previewImageBuffer.length > 0) {
      const previewMime = params.previewMimeType ?? "image/png";
      const previewName = `${avatarId}-preview${mimeToExt(previewMime)}`;
      await fs.writeFile(path.join(this.avatarsUploadDir, previewName), params.previewImageBuffer);
      previewImageUrl = `/uploads/avatars/${previewName}`;
    }

    const avatar = CustomAvatarSchema.parse({
      id: avatarId,
      displayName: params.displayName.trim(),
      modelPath: `/uploads/avatars/${glbFilename}`,
      previewImageUrl,
      voiceSlot: params.voiceSlot ?? "default",
      customVoiceId: params.customVoiceId?.trim() || undefined,
      hasEmbeddedAnimations: inspection.hasEmbeddedAnimations,
      hasMixamoRig: inspection.hasMixamoRig,
      source: "glb_upload",
      createdAt: new Date().toISOString(),
    });

    const saved = await this.store.saveCustomAvatar(avatar);
    const allAvatars = await this.store.listCustomAvatars();
    this.wsHub?.broadcastAvatarsUpdated(allAvatars);

    return { avatar: saved, inspection };
  }
}
