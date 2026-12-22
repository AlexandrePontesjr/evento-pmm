import crypto from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import type { z } from "zod";
import {
  CampaignSchema,
  DEFAULT_DSTI_THEME,
  buildCampaignSummary,
  enforceReadablePalette,
  slugifyCampaignName,
  sortPrizesByGroups,
  type Campaign,
  type Prize,
  type PrizeGroup,
} from "@shared/campaignSchema";
import { requireAuth, requireRole } from "../../auth/oracleAuth";
import {
  CreateCampaignBodySchema,
  PatchCampaignBodySchema,
  PromoteTemplateBodySchema,
  UploadAssetBodySchema,
  requireCampaign,
  sanitizeCampaignForPublic,
  sendCampaignError,
  type CampaignRouteDeps,
} from "./helpers";

async function resolveUniqueSlug(deps: CampaignRouteDeps, rawSeed: string): Promise<string> {
  const baseSlug = slugifyCampaignName(rawSeed);
  let finalSlug = baseSlug;
  let suffix = 2;
  while (await deps.store.getCampaignBySlug(finalSlug)) {
    finalSlug = `${baseSlug.slice(0, 56)}-${suffix}`;
    suffix += 1;
  }
  return finalSlug;
}

async function resolveTemplateDefaults(
  deps: CampaignRouteDeps,
  data: z.infer<typeof CreateCampaignBodySchema>
): Promise<{ theme: typeof DEFAULT_DSTI_THEME; prizeGroups: PrizeGroup[]; prizes: Prize[] }> {
  let theme = data.theme ?? DEFAULT_DSTI_THEME;
  let prizeGroups: PrizeGroup[] = data.prizeGroups ?? [];
  let prizes = data.prizes ?? [];

  if (!data.templateId || data.theme) {
    return { theme, prizeGroups, prizes: sortPrizesByGroups(prizes, prizeGroups) };
  }

  const found = (await deps.store.listTemplates()).find((t) => t.id === data.templateId);
  if (!found) {
    return { theme, prizeGroups, prizes: sortPrizesByGroups(prizes, prizeGroups) };
  }

  theme = found.theme;
  const groupIdMap = new Map<string, string>();
  if (prizeGroups.length === 0 && found.samplePrizeGroups.length > 0) {
    prizeGroups = found.samplePrizeGroups.map((g, idx) => {
      const nextId = `pg-${crypto.randomUUID().slice(0, 8)}`;
      groupIdMap.set(g.id, nextId);
      return { ...g, id: nextId, order: idx };
    });
  }
  if (prizes.length === 0) {
    prizes = found.samplePrizes.map((p, idx) => ({
      ...p,
      id: `prize-${crypto.randomUUID().slice(0, 8)}`,
      groupId: p.groupId ? groupIdMap.get(p.groupId) : undefined,
      order: idx,
    }));
  }
  return { theme, prizeGroups, prizes: sortPrizesByGroups(prizes, prizeGroups) };
}

function applyCampaignPatch(
  current: Campaign,
  patch: z.infer<typeof PatchCampaignBodySchema>
): Campaign {
  return {
    ...current,
    name: patch.name ?? current.name,
    description: patch.description !== undefined ? patch.description : current.description,
    status: patch.status ?? current.status,
    checkinMode: patch.checkinMode ?? current.checkinMode,
    requireCheckinForDraw: patch.requireCheckinForDraw ?? current.requireCheckinForDraw,
    allowRepeatWinners: patch.allowRepeatWinners ?? current.allowRepeatWinners,
    showPrizeDisplay: patch.showPrizeDisplay ?? current.showPrizeDisplay,
    showStageControls: patch.showStageControls ?? current.showStageControls,
    activePrizeId:
      patch.activePrizeId === null
        ? undefined
        : patch.activePrizeId !== undefined
          ? patch.activePrizeId
          : current.activePrizeId,
    activeAvatarId:
      patch.activeAvatarId === null
        ? undefined
        : patch.activeAvatarId !== undefined
          ? patch.activeAvatarId
          : patch.theme?.stage.activeAvatarId ?? current.activeAvatarId,
    theme: patch.theme
      ? { ...patch.theme, palette: enforceReadablePalette(patch.theme.palette) }
      : current.theme,
  };
}

function handleCreateCampaign(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = CreateCampaignBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_CAMPAIGN",
          parsed.error.issues[0]?.message ?? "Dados inválidos"
        );
      }
      const data = parsed.data;
      const finalSlug = await resolveUniqueSlug(deps, data.slug || data.name);
      const { theme, prizeGroups, prizes } = await resolveTemplateDefaults(deps, data);
      const now = new Date().toISOString();
      const campaign = CampaignSchema.parse({
        id: `cmp-${crypto.randomUUID().slice(0, 8)}`,
        slug: finalSlug,
        name: data.name,
        description: data.description,
        status: "live",
        checkinMode: data.checkinMode,
        requireCheckinForDraw: data.requireCheckinForDraw,
        allowRepeatWinners: data.allowRepeatWinners,
        showPrizeDisplay: data.showPrizeDisplay,
        showStageControls: data.showStageControls,
        activePrizeId: prizes[0]?.id,
        theme: { ...theme, palette: enforceReadablePalette(theme.palette) },
        prizeGroups,
        prizes,
        participants: [],
        draws: [],
        createdAt: now,
        updatedAt: now,
      });
      const saved = await deps.store.saveCampaign(campaign);
      return res.status(201).json({
        campaign: sanitizeCampaignForPublic(saved),
        summary: buildCampaignSummary(saved),
      });
    } catch (err) {
      next(err);
    }
  };
}

function handlePatchCampaign(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = PatchCampaignBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_PATCH",
          parsed.error.issues[0]?.message ?? "Dados inválidos"
        );
      }
      const updated = await deps.store.updateCampaign(existing.slug, (current) =>
        applyCampaignPatch(current, parsed.data)
      );
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleUploadAsset(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = UploadAssetBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_ASSET",
          parsed.error.issues[0]?.message ?? "Arquivo inválido"
        );
      }
      const asset = await deps.store.saveUploadedAsset(
        existing.slug,
        parsed.data.base64Data,
        parsed.data.mimeType
      );
      return res.status(201).json({ asset });
    } catch (err) {
      next(err);
    }
  };
}

function handlePromoteTemplate(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = PromoteTemplateBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_TEMPLATE",
          parsed.error.issues[0]?.message ?? "Dados inválidos"
        );
      }
      const template = await deps.store.saveTemplate({
        id: `tpl-${slugifyCampaignName(parsed.data.name)}-${crypto.randomUUID().slice(0, 5)}`,
        name: parsed.data.name,
        description: parsed.data.description,
        tags: parsed.data.tags,
        theme: existing.theme,
        samplePrizeGroups: existing.prizeGroups,
        samplePrizes: existing.prizes,
        sourceCampaignSlug: existing.slug,
        createdAt: new Date().toISOString(),
      });
      return res.status(201).json({ template });
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Registers campaign CRUD, template, and asset upload routes.
 */
export function registerCampaignCrudRoutes(app: Express, deps: CampaignRouteDeps): void {
  const authOnly = requireAuth(deps.envResolver);
  const adminOnly = requireRole(["ADMIN"], deps.envResolver);
  const operatorOrAdmin = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);

  app.get("/api/campaigns", authOnly, async (_req, res, next) => {
    try {
      res.json({ campaigns: await deps.store.listCampaigns() });
    } catch (err) {
      next(err);
    }
  });
  app.get("/api/templates", authOnly, async (_req, res, next) => {
    try {
      res.json({ templates: await deps.store.listTemplates() });
    } catch (err) {
      next(err);
    }
  });
  app.post("/api/campaigns", adminOnly, handleCreateCampaign(deps));
  app.get("/api/campaigns/:slug", async (req, res, next) => {
    try {
      const campaign = await requireCampaign(req, res, deps);
      if (!campaign) return;
      res.json({ campaign: sanitizeCampaignForPublic(campaign) });
    } catch (err) {
      next(err);
    }
  });
  app.patch("/api/campaigns/:slug", operatorOrAdmin, handlePatchCampaign(deps));
  app.delete("/api/campaigns/:slug", adminOnly, async (req, res, next) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      await deps.store.deleteCampaign(existing.slug);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });
  app.post("/api/campaigns/:slug/assets", operatorOrAdmin, handleUploadAsset(deps));
  app.post("/api/campaigns/:slug/promote-template", adminOnly, handlePromoteTemplate(deps));
}
