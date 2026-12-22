import crypto from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  PRIZE_GROUP_DEFAULT_COLORS,
  getPrizeAwardedCount,
  normalizePrizeGroupName,
  sortPrizesByGroups,
  type Campaign,
  type Prize,
  type PrizeGroup,
} from "@shared/campaignSchema";
import { requireRole } from "../../auth/oracleAuth";
import {
  BulkImportPrizesBodySchema,
  CreatePrizeBodySchema,
  CreatePrizeGroupBodySchema,
  PatchPrizeBodySchema,
  PatchPrizeGroupBodySchema,
  requireCampaign,
  sanitizeCampaignForPublic,
  sendCampaignError,
  type CampaignRouteDeps,
} from "./helpers";

function reorderByIds<T extends { id: string; order: number }>(
  items: T[],
  orderedIds: string[]
): T[] {
  const map = new Map(items.map((item) => [item.id, item]));
  const reordered = orderedIds
    .map((id) => map.get(id))
    .filter((item): item is T => Boolean(item));
  const remaining = items.filter((item) => !orderedIds.includes(item.id));
  return [...reordered, ...remaining].map((item, idx) => ({ ...item, order: idx }));
}

function buildUpdatedPrizeGroup(
  group: PrizeGroup,
  patch: z.infer<typeof PatchPrizeGroupBodySchema>
): PrizeGroup {
  return {
    ...group,
    name: patch.name ?? group.name,
    color:
      patch.color === null ? undefined : patch.color !== undefined ? patch.color : group.color,
    defaultTier: patch.defaultTier ?? group.defaultTier,
    order: patch.order ?? group.order,
  };
}

function resolveImportedPrizeGroup(
  item: z.infer<typeof BulkImportPrizesBodySchema>["prizes"][number],
  defaultTier: z.infer<typeof BulkImportPrizesBodySchema>["defaultTier"],
  ctx: {
    nextGroups: PrizeGroup[];
    groupById: Map<string, PrizeGroup>;
    groupByNormName: Map<string, PrizeGroup>;
    defaultGroup?: PrizeGroup;
    onCreated: () => void;
  }
): PrizeGroup | undefined {
  if (item.groupId && ctx.groupById.has(item.groupId)) {
    return ctx.groupById.get(item.groupId);
  }
  if (!item.groupName?.trim()) return ctx.defaultGroup;

  const norm = normalizePrizeGroupName(item.groupName);
  const existing = ctx.groupByNormName.get(norm);
  if (existing) return existing;

  const created: PrizeGroup = {
    id: `pg-${crypto.randomUUID().slice(0, 8)}`,
    name: item.groupName.trim(),
    order: ctx.nextGroups.length,
    color: PRIZE_GROUP_DEFAULT_COLORS[ctx.nextGroups.length % PRIZE_GROUP_DEFAULT_COLORS.length],
    defaultTier: item.tier ?? defaultTier,
  };
  ctx.nextGroups.push(created);
  ctx.groupById.set(created.id, created);
  ctx.groupByNormName.set(norm, created);
  ctx.onCreated();
  return created;
}

function resolveNextActivePrizeId(current: Campaign, sortedPrizes: Prize[]): string | undefined {
  if (current.activePrizeId && sortedPrizes.some((p) => p.id === current.activePrizeId)) {
    return current.activePrizeId;
  }
  return (
    sortedPrizes.find((p) => getPrizeAwardedCount(p.id, current.draws) < p.quantity)?.id ??
    sortedPrizes[0]?.id
  );
}

function applyBulkPrizesImport(
  current: Campaign,
  data: z.infer<typeof BulkImportPrizesBodySchema>
): { campaign: Campaign; importedCount: number; createdGroupCount: number } {
  const nextGroups = [...current.prizeGroups];
  const groupById = new Map(nextGroups.map((g) => [g.id, g]));
  const groupByNormName = new Map(nextGroups.map((g) => [normalizePrizeGroupName(g.name), g]));
  const defaultGroup = data.defaultGroupId ? groupById.get(data.defaultGroupId) : undefined;
  let createdGroupCount = 0;
  const baseOrder = data.mode === "replace" ? 0 : current.prizes.length;

  const createdPrizes: Prize[] = data.prizes.map((item, idx) => {
    const resolvedGroup = resolveImportedPrizeGroup(item, data.defaultTier, {
      nextGroups,
      groupById,
      groupByNormName,
      defaultGroup,
      onCreated: () => {
        createdGroupCount += 1;
      },
    });
    return {
      id: item.id || `prize-${crypto.randomUUID().slice(0, 8)}`,
      order: baseOrder + idx,
      title: item.title,
      description: item.description,
      tier: item.tier ?? resolvedGroup?.defaultTier ?? data.defaultTier,
      groupId: resolvedGroup?.id,
      quantity: item.quantity,
      sponsorName: item.sponsorName,
      eligibilityFilter: item.eligibilityFilter,
    };
  });

  const normalizedGroups = nextGroups.map((g, idx) => ({ ...g, order: idx }));
  const combined = data.mode === "replace" ? createdPrizes : [...current.prizes, ...createdPrizes];
  const sortedPrizes = sortPrizesByGroups(combined, normalizedGroups);

  return {
    importedCount: createdPrizes.length,
    createdGroupCount,
    campaign: {
      ...current,
      prizeGroups: normalizedGroups,
      prizes: sortedPrizes,
      activePrizeId: resolveNextActivePrizeId(current, sortedPrizes),
    },
  };
}

function insertPrizeGroup(
  current: Campaign,
  data: z.infer<typeof CreatePrizeGroupBodySchema>
): { campaign: Campaign; group?: PrizeGroup; conflictError?: string } {
  const targetNorm = normalizePrizeGroupName(data.name);
  if (current.prizeGroups.some((g) => normalizePrizeGroupName(g.name) === targetNorm)) {
    return { campaign: current, conflictError: `Já existe um grupo chamado "${data.name}".` };
  }
  const group: PrizeGroup = {
    id: `pg-${crypto.randomUUID().slice(0, 8)}`,
    name: data.name,
    order: data.order ?? current.prizeGroups.length,
    color:
      data.color ??
      PRIZE_GROUP_DEFAULT_COLORS[current.prizeGroups.length % PRIZE_GROUP_DEFAULT_COLORS.length],
    defaultTier: data.defaultTier,
  };
  const nextGroups = [...current.prizeGroups, group]
    .sort((a, b) => a.order - b.order)
    .map((g, idx) => ({ ...g, order: idx }));
  return {
    group,
    campaign: {
      ...current,
      prizeGroups: nextGroups,
      prizes: sortPrizesByGroups(current.prizes, nextGroups),
    },
  };
}

function handleCreatePrizeGroup(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = CreatePrizeGroupBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_PRIZE_GROUP",
          parsed.error.issues[0]?.message ?? "Grupo inválido"
        );
      }
      let conflictError: string | undefined;
      let createdGroup: PrizeGroup | undefined;
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const resGroup = insertPrizeGroup(current, parsed.data);
        conflictError = resGroup.conflictError;
        createdGroup = resGroup.group;
        return resGroup.campaign;
      });
      if (conflictError) return sendCampaignError(res, 409, "DUPLICATE_GROUP", conflictError);
      if (!updated || !createdGroup) {
        return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      }
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.status(201).json({ group: createdGroup, campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleReorderPrizeGroups(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = z.object({ orderedIds: z.array(z.string()).min(1) }).safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(res, 400, "INVALID_ORDER", "Lista de IDs inválida.");
      }
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const nextGroups = reorderByIds(current.prizeGroups, parsed.data.orderedIds);
        return {
          ...current,
          prizeGroups: nextGroups,
          prizes: sortPrizesByGroups(current.prizes, nextGroups),
        };
      });
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handlePatchPrizeGroup(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = PatchPrizeGroupBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_PRIZE_GROUP",
          parsed.error.issues[0]?.message ?? "Dados inválidos"
        );
      }
      let notFound = false;
      let conflictError: string | null = null;
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const target = current.prizeGroups.find((g) => g.id === req.params.groupId);
        if (!target) {
          notFound = true;
          return current;
        }
        const norm = parsed.data.name ? normalizePrizeGroupName(parsed.data.name) : "";
        if (norm && current.prizeGroups.some((g) => g.id !== target.id && normalizePrizeGroupName(g.name) === norm)) {
          conflictError = `Já existe um grupo chamado "${parsed.data.name}".`;
          return current;
        }
        const nextGroups = current.prizeGroups
          .map((g) => (g.id === target.id ? buildUpdatedPrizeGroup(g, parsed.data) : g))
          .sort((a, b) => a.order - b.order)
          .map((g, idx) => ({ ...g, order: idx }));
        return { ...current, prizeGroups: nextGroups, prizes: sortPrizesByGroups(current.prizes, nextGroups) };
      });
      if (notFound) return sendCampaignError(res, 404, "GROUP_NOT_FOUND", "Grupo não encontrado.");
      if (conflictError) return sendCampaignError(res, 409, "DUPLICATE_GROUP", conflictError);
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleDeletePrizeGroup(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const nextGroups = current.prizeGroups
          .filter((g) => g.id !== req.params.groupId)
          .map((g, idx) => ({ ...g, order: idx }));
        const ungroupedPrizes = current.prizes.map((p) =>
          p.groupId === req.params.groupId ? { ...p, groupId: undefined } : p
        );
        return {
          ...current,
          prizeGroups: nextGroups,
          prizes: sortPrizesByGroups(ungroupedPrizes, nextGroups),
        };
      });
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleBulkImportPrizes(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = BulkImportPrizesBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_PRIZES",
          parsed.error.issues[0]?.message ?? "Lista de prêmios inválida"
        );
      }
      let importedCount = 0;
      let createdGroupCount = 0;
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const result = applyBulkPrizesImport(current, parsed.data);
        importedCount = result.importedCount;
        createdGroupCount = result.createdGroupCount;
        return result.campaign;
      });
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ importedCount, createdGroupCount, campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleAddPrize(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = CreatePrizeBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_PRIZE",
          parsed.error.issues[0]?.message ?? "Prêmio inválido"
        );
      }
      const { setAsActive, ...prizeInput } = parsed.data;
      const newPrize: Prize = {
        ...prizeInput,
        id: prizeInput.id || `prize-${crypto.randomUUID().slice(0, 8)}`,
        order: prizeInput.order ?? existing.prizes.length,
      };
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const validGroupId =
          newPrize.groupId && current.prizeGroups.some((g) => g.id === newPrize.groupId)
            ? newPrize.groupId
            : undefined;
        const prizes = sortPrizesByGroups(
          [...current.prizes, { ...newPrize, groupId: validGroupId }],
          current.prizeGroups
        );
        return {
          ...current,
          prizes,
          activePrizeId: setAsActive ? newPrize.id : current.activePrizeId ?? newPrize.id,
        };
      });
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.status(201).json({ prize: newPrize, campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handlePatchPrize(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = PatchPrizeBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_PRIZE",
          parsed.error.issues[0]?.message ?? "Dados inválidos"
        );
      }
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const nextPrizes = current.prizes.map((p) => {
          if (p.id !== req.params.prizeId) return p;
          const nextGroupId =
            parsed.data.groupId === null
              ? undefined
              : parsed.data.groupId !== undefined
                ? current.prizeGroups.some((g) => g.id === parsed.data.groupId)
                  ? parsed.data.groupId
                  : undefined
                : p.groupId;
          return { ...p, ...parsed.data, groupId: nextGroupId };
        });
        return { ...current, prizes: sortPrizesByGroups(nextPrizes, current.prizeGroups) };
      });
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleReorderPrizes(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = z.object({ orderedIds: z.array(z.string()).min(1) }).safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(res, 400, "INVALID_ORDER", "Lista de IDs inválida.");
      }
      const updated = await deps.store.updateCampaign(existing.slug, (current) => ({
        ...current,
        prizes: sortPrizesByGroups(
          reorderByIds(current.prizes, parsed.data.orderedIds),
          current.prizeGroups
        ),
      }));
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleDeletePrize(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const nextPrizes = current.prizes
          .filter((p) => p.id !== req.params.prizeId)
          .map((p, idx) => ({ ...p, order: idx }));
        return {
          ...current,
          prizes: nextPrizes,
          activePrizeId:
            current.activePrizeId === req.params.prizeId ? nextPrizes[0]?.id : current.activePrizeId,
        };
      });
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Registers prize-group and prize management routes.
 */
export function registerCampaignPrizeRoutes(app: Express, deps: CampaignRouteDeps): void {
  const operatorOrAdmin = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  app.post("/api/campaigns/:slug/prize-groups", operatorOrAdmin, handleCreatePrizeGroup(deps));
  app.put("/api/campaigns/:slug/prize-groups/reorder", operatorOrAdmin, handleReorderPrizeGroups(deps));
  app.patch("/api/campaigns/:slug/prize-groups/:groupId", operatorOrAdmin, handlePatchPrizeGroup(deps));
  app.delete("/api/campaigns/:slug/prize-groups/:groupId", operatorOrAdmin, handleDeletePrizeGroup(deps));
  app.put("/api/campaigns/:slug/prizes", operatorOrAdmin, handleBulkImportPrizes(deps));
  app.post("/api/campaigns/:slug/prizes", operatorOrAdmin, handleAddPrize(deps));
  app.patch("/api/campaigns/:slug/prizes/:prizeId", operatorOrAdmin, handlePatchPrize(deps));
  app.put("/api/campaigns/:slug/prizes/reorder", operatorOrAdmin, handleReorderPrizes(deps));
  app.delete("/api/campaigns/:slug/prizes/:prizeId", operatorOrAdmin, handleDeletePrize(deps));
}
