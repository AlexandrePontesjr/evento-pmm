import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { atomicWriteJson } from "./atomicWrite";
import {
  CampaignSchema,
  CampaignTemplateSchema,
  CustomAvatarSchema,
  SLUG_PATTERN,
  buildCampaignSummary,
  createSeedDstiCampaign,
  createSeedTemplates,
  type Campaign,
  type CampaignSummary,
  type CampaignTemplate,
  type CustomAvatar,
} from "@shared/campaignSchema";
import { validateUploadedImageBuffer } from "../http/mediaValidation";

export interface UploadedAssetResult {
  url: string;
  filename: string;
  mimeType: string;
  bytes: number;
}

export interface ICampaignStore {
  ensureInitialized(): Promise<void>;
  listCampaigns(): Promise<CampaignSummary[]>;
  getCampaignBySlug(slug: string): Promise<Campaign | null>;
  saveCampaign(campaign: Campaign): Promise<Campaign>;
  updateCampaign(
    slug: string,
    updater: (current: Campaign) => Campaign | Promise<Campaign>
  ): Promise<Campaign | null>;
  deleteCampaign(slug: string): Promise<boolean>;
  listTemplates(): Promise<CampaignTemplate[]>;
  saveTemplate(template: CampaignTemplate): Promise<CampaignTemplate>;
  saveUploadedAsset(
    slug: string,
    base64Data: string,
    mimeType: string
  ): Promise<UploadedAssetResult>;
  listCustomAvatars(): Promise<CustomAvatar[]>;
  getCustomAvatar(id: string): Promise<CustomAvatar | null>;
  saveCustomAvatar(avatar: CustomAvatar): Promise<CustomAvatar>;
  deleteCustomAvatar(id: string): Promise<boolean>;
  getUploadsDir(): string;
  getBaseDir(): string;
}

const ALLOWED_ASSET_MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
};

const MAX_ASSET_BYTES = 5 * 1024 * 1024;

function assertSafeSlug(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  if (!SLUG_PATTERN.test(normalized)) {
    throw new Error(`Invalid campaign slug: ${slug}`);
  }
  return normalized;
}

/**
 * File-backed JSON store designed behind ICampaignStore so swapping to
 * PostgreSQL + Drizzle later requires zero changes to API routes or UI.
 */
export class FileCampaignStore implements ICampaignStore {
  private readonly baseDir: string;
  private readonly campaignsDir: string;
  private readonly templatesDir: string;
  private readonly avatarsDir: string;
  private readonly uploadsDir: string;
  private initPromise: Promise<void> | null = null;
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(baseDir = path.resolve(process.cwd(), "data")) {
    this.baseDir = baseDir;
    this.campaignsDir = path.join(baseDir, "campaigns");
    this.templatesDir = path.join(baseDir, "templates");
    this.avatarsDir = path.join(baseDir, "avatars");
    this.uploadsDir = path.join(baseDir, "uploads");
  }

  getBaseDir(): string {
    return this.baseDir;
  }

  getUploadsDir(): string {
    return this.uploadsDir;
  }

  private withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(fn);
    this.locks.set(key, next);
    const release = () => {
      if (this.locks.get(key) === next) {
        this.locks.delete(key);
      }
    };
    next.then(release, release);
    return next;
  }

  async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initializeDirsAndSeed().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  private async initializeDirsAndSeed(): Promise<void> {
    await fs.mkdir(this.campaignsDir, { recursive: true });
    await fs.mkdir(this.templatesDir, { recursive: true });
    await fs.mkdir(this.avatarsDir, { recursive: true });
    await fs.mkdir(this.uploadsDir, { recursive: true });
    await fs.mkdir(path.join(this.uploadsDir, "avatars"), { recursive: true });

    const existingCampaigns = (await fs.readdir(this.campaignsDir)).filter((f) =>
      f.endsWith(".json")
    );
    if (existingCampaigns.length === 0) {
      const seed = createSeedDstiCampaign();
      await atomicWriteJson(this.campaignFilePath(seed.slug), seed);
    }

    const existingTemplateFiles = new Set(
      (await fs.readdir(this.templatesDir)).filter((f) => f.endsWith(".json"))
    );
    for (const tpl of createSeedTemplates()) {
      const targetPath = this.templateFilePath(tpl.id);
      if (!existingTemplateFiles.has(path.basename(targetPath))) {
        await atomicWriteJson(targetPath, tpl);
      }
    }
  }

  private campaignFilePath(slug: string): string {
    const safe = assertSafeSlug(slug);
    return path.join(this.campaignsDir, `${safe}.json`);
  }

  private templateFilePath(id: string): string {
    const safe = id.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!safe) throw new Error("Invalid template ID");
    return path.join(this.templatesDir, `${safe}.json`);
  }

  private avatarFilePath(id: string): string {
    const safe = id.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!safe || safe !== id) throw new Error("Invalid avatar ID");
    return path.join(this.avatarsDir, `${safe}.json`);
  }

  async listCampaigns(): Promise<CampaignSummary[]> {
    await this.ensureInitialized();
    const files = (await fs.readdir(this.campaignsDir)).filter((f) => f.endsWith(".json"));
    const summaries: CampaignSummary[] = [];

    for (const file of files) {
      try {
        const raw = await fs.readFile(path.join(this.campaignsDir, file), "utf8");
        const parsed = CampaignSchema.parse(JSON.parse(raw));
        summaries.push(buildCampaignSummary(parsed));
      } catch {
        // Skip corrupted files rather than crashing the hub
      }
    }

    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getCampaignBySlug(slug: string): Promise<Campaign | null> {
    await this.ensureInitialized();
    let filePath: string;
    try {
      filePath = this.campaignFilePath(slug);
    } catch {
      return null;
    }

    try {
      const raw = await fs.readFile(filePath, "utf8");
      return CampaignSchema.parse(JSON.parse(raw));
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
        return null;
      }
      throw err;
    }
  }

  async saveCampaign(campaign: Campaign): Promise<Campaign> {
    await this.ensureInitialized();
    const safeSlug = assertSafeSlug(campaign.slug);
    return this.withLock(`campaign:${safeSlug}`, async () => {
      const validated = CampaignSchema.parse({
        ...campaign,
        slug: safeSlug,
        updatedAt: new Date().toISOString(),
      });
      await atomicWriteJson(this.campaignFilePath(safeSlug), validated);
      return validated;
    });
  }

  async updateCampaign(
    slug: string,
    updater: (current: Campaign) => Campaign | Promise<Campaign>
  ): Promise<Campaign | null> {
    await this.ensureInitialized();
    let safeSlug: string;
    try {
      safeSlug = assertSafeSlug(slug);
    } catch {
      return null;
    }

    return this.withLock(`campaign:${safeSlug}`, async () => {
      const current = await this.getCampaignBySlug(safeSlug);
      if (!current) return null;
      const updated = await updater(current);
      const validated = CampaignSchema.parse({
        ...updated,
        slug: safeSlug,
        updatedAt: new Date().toISOString(),
      });
      await atomicWriteJson(this.campaignFilePath(safeSlug), validated);
      return validated;
    });
  }

  async deleteCampaign(slug: string): Promise<boolean> {
    await this.ensureInitialized();
    let safeSlug: string;
    try {
      safeSlug = assertSafeSlug(slug);
    } catch {
      return false;
    }

    return this.withLock(`campaign:${safeSlug}`, async () => {
      try {
        await fs.unlink(this.campaignFilePath(safeSlug));
        return true;
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
          return false;
        }
        throw err;
      }
    });
  }

  async listTemplates(): Promise<CampaignTemplate[]> {
    await this.ensureInitialized();
    const files = (await fs.readdir(this.templatesDir)).filter((f) => f.endsWith(".json"));
    const templates: CampaignTemplate[] = [];

    for (const file of files) {
      try {
        const raw = await fs.readFile(path.join(this.templatesDir, file), "utf8");
        templates.push(CampaignTemplateSchema.parse(JSON.parse(raw)));
      } catch {
        // Ignore invalid template JSON
      }
    }

    return templates.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveTemplate(template: CampaignTemplate): Promise<CampaignTemplate> {
    await this.ensureInitialized();
    const validated = CampaignTemplateSchema.parse(template);
    await atomicWriteJson(this.templateFilePath(validated.id), validated);
    return validated;
  }

  async saveUploadedAsset(
    slug: string,
    base64Data: string,
    mimeType: string
  ): Promise<UploadedAssetResult> {
    await this.ensureInitialized();
    const safeSlug = assertSafeSlug(slug);
    if (!ALLOWED_ASSET_MIME_EXT[mimeType]) {
      throw Object.assign(new Error(`Tipo de arquivo não suportado: ${mimeType}`), {
        status: 400,
        code: "INVALID_ASSET",
      });
    }

    const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, "").trim();
    const buffer = Buffer.from(cleanBase64, "base64");
    if (buffer.length === 0 || buffer.length > MAX_ASSET_BYTES) {
      throw Object.assign(new Error("Arquivo inválido ou acima do limite de 5MB."), {
        status: 400,
        code: "INVALID_ASSET",
      });
    }

    const validation = validateUploadedImageBuffer(buffer, mimeType);
    if (!validation.ok) {
      throw Object.assign(new Error(validation.message), {
        status: 400,
        code: "INVALID_ASSET",
      });
    }

    const ext = ALLOWED_ASSET_MIME_EXT[validation.mimeType];
    const dir = path.join(this.uploadsDir, safeSlug);
    await fs.mkdir(dir, { recursive: true });

    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const fullPath = path.join(dir, filename);
    await fs.writeFile(fullPath, buffer);

    return {
      url: `/uploads/${safeSlug}/${filename}`,
      filename,
      mimeType: validation.mimeType,
      bytes: buffer.length,
    };
  }

  async listCustomAvatars(): Promise<CustomAvatar[]> {
    await this.ensureInitialized();
    const files = (await fs.readdir(this.avatarsDir)).filter((f) => f.endsWith(".json"));
    const avatars: CustomAvatar[] = [];

    for (const file of files) {
      try {
        const raw = await fs.readFile(path.join(this.avatarsDir, file), "utf8");
        avatars.push(CustomAvatarSchema.parse(JSON.parse(raw)));
      } catch {
        // Ignore corrupted avatar metadata files
      }
    }

    return avatars.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getCustomAvatar(id: string): Promise<CustomAvatar | null> {
    await this.ensureInitialized();
    let filePath: string;
    try {
      filePath = this.avatarFilePath(id);
    } catch {
      return null;
    }

    try {
      const raw = await fs.readFile(filePath, "utf8");
      return CustomAvatarSchema.parse(JSON.parse(raw));
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
        return null;
      }
      throw err;
    }
  }

  async saveCustomAvatar(avatar: CustomAvatar): Promise<CustomAvatar> {
    await this.ensureInitialized();
    const validated = CustomAvatarSchema.parse(avatar);
    return this.withLock(`avatar:${validated.id}`, async () => {
      await atomicWriteJson(this.avatarFilePath(validated.id), validated);
      return validated;
    });
  }

  async deleteCustomAvatar(id: string): Promise<boolean> {
    await this.ensureInitialized();
    let filePath: string;
    try {
      filePath = this.avatarFilePath(id);
    } catch {
      return false;
    }

    return this.withLock(`avatar:${id}`, async () => {
      const existing = await this.getCustomAvatar(id);
      if (!existing) return false;

      await fs.unlink(filePath).catch(() => undefined);

      // Clean up owned files under uploads/avatars/ if present
      const cleanupUploadUrl = async (url?: string) => {
        if (!url || !url.startsWith("/uploads/avatars/")) return;
        const rel = url.replace(/^\/uploads\//, "");
        const resolved = path.resolve(this.uploadsDir, rel);
        if (resolved.startsWith(path.resolve(this.uploadsDir, "avatars") + path.sep)) {
          await fs.unlink(resolved).catch(() => undefined);
        }
      };

      await cleanupUploadUrl(existing.modelPath);
      await cleanupUploadUrl(existing.previewImageUrl);
      return true;
    });
  }
}

export const campaignStore: ICampaignStore = new FileCampaignStore();
