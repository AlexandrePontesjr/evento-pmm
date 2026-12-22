import crypto from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import {
  getEligibleParticipants,
  getPrizeAwardedCount,
  type Campaign,
  type DrawRecord,
} from "@shared/campaignSchema";
import type { ICampaignStore } from "../../storage/campaignStore";
import { requireRole } from "../../auth/oracleAuth";
import {
  ExecuteDrawBodySchema,
  pickWeightedCryptoParticipant,
  requireCampaign,
  sanitizeCampaignForPublic,
  sendCampaignError,
  type CampaignRouteDeps,
} from "./helpers";

function buildDrawRecord(
  current: Campaign,
  activePrize: Campaign["prizes"][number] | null,
  eligible: Campaign["participants"],
  chosen: Campaign["participants"][number],
  announcementScript?: string
): DrawRecord {
  const drawnAt = new Date().toISOString();
  const auditSeed = JSON.stringify({
    slug: current.slug,
    drawnAt,
    prizeId: activePrize?.id ?? null,
    poolNumbers: eligible.map((p) => p.numero),
    chosenNumero: chosen.numero,
    nonce: crypto.randomBytes(12).toString("hex"),
  });
  const auditHash = crypto.createHash("sha256").update(auditSeed).digest("hex").slice(0, 20);
  const activeGroup = activePrize?.groupId
    ? current.prizeGroups.find((g) => g.id === activePrize.groupId)
    : undefined;

  return {
    id: `draw-${crypto.randomUUID().slice(0, 10)}`,
    prizeId: activePrize?.id,
    prizeTitle: activePrize?.title,
    prizeTier: activePrize?.tier,
    prizeGroupId: activeGroup?.id,
    prizeGroupName: activeGroup?.name,
    sponsorName: activePrize?.sponsorName,
    participantNumero: chosen.numero,
    participantNome: chosen.nome,
    participantSetor: chosen.setor,
    status: "confirmed",
    drawnAt,
    auditHash,
    announcementScript,
    participantLuckyNumber: chosen.numeroSorte,
  };
}

function computeNextDraw(
  current: Campaign,
  opts: { prizeId?: string; announcementScript?: string }
):
  | { ok: true; nextCampaign: Campaign; createdDraw: DrawRecord }
  | { ok: false; status: number; code: string; message: string } {
  const requestedPrizeId = opts.prizeId ?? current.activePrizeId;
  const activePrize = requestedPrizeId
    ? current.prizes.find((p) => p.id === requestedPrizeId) ?? null
    : current.prizes.find((p) => getPrizeAwardedCount(p.id, current.draws) < p.quantity) ?? null;

  if (activePrize && getPrizeAwardedCount(activePrize.id, current.draws) >= activePrize.quantity) {
    return {
      ok: false,
      status: 409,
      code: "PRIZE_EXHAUSTED",
      message: `O prêmio "${activePrize.title}" já teve todas as unidades sorteadas.`,
    };
  }

  const eligible = getEligibleParticipants(current, activePrize);
  if (eligible.length === 0) {
    return {
      ok: false,
      status: 409,
      code: "NO_ELIGIBLE_PARTICIPANTS",
      message: "Não há participantes elegíveis disponíveis para este sorteio.",
    };
  }

  const chosen = pickWeightedCryptoParticipant(eligible);
  const createdDraw = buildDrawRecord(current, activePrize, eligible, chosen, opts.announcementScript);
  const nextDraws = [...current.draws, createdDraw];
  let nextActivePrizeId = activePrize?.id ?? current.activePrizeId;
  if (activePrize && getPrizeAwardedCount(activePrize.id, nextDraws) >= activePrize.quantity) {
    nextActivePrizeId = current.prizes.find(
      (p) => getPrizeAwardedCount(p.id, nextDraws) < p.quantity
    )?.id;
  }

  return {
    ok: true,
    createdDraw,
    nextCampaign: { ...current, draws: nextDraws, activePrizeId: nextActivePrizeId },
  };
}

export type ExecuteCampaignDrawOutcome =
  | { ok: true; campaign: Campaign; draw: DrawRecord }
  | { ok: false; status: number; code: string; message: string };

/**
 * Atomically executes a single campaign draw against the store.
 */
export async function executeCampaignDraw(
  store: ICampaignStore,
  slug: string,
  opts: { prizeId?: string; announcementScript?: string }
): Promise<ExecuteCampaignDrawOutcome> {
  let drawError: { status: number; code: string; message: string } | null = null;
  let createdDraw: DrawRecord | null = null;

  const updated = await store.updateCampaign(slug, (current) => {
    const outcome = computeNextDraw(current, opts);
    if (!outcome.ok) {
      drawError = outcome;
      return current;
    }
    createdDraw = outcome.createdDraw;
    return outcome.nextCampaign;
  });

  if (drawError) {
    const err = drawError as { status: number; code: string; message: string };
    return { ok: false, status: err.status, code: err.code, message: err.message };
  }
  if (!updated || !createdDraw) {
    return { ok: false, status: 404, code: "NOT_FOUND", message: "Campanha não encontrada." };
  }
  return { ok: true, campaign: updated, draw: createdDraw };
}

function handleExecuteDraw(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = ExecuteDrawBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return sendCampaignError(res, 400, "INVALID_DRAW", "Requisição de sorteio inválida.");
      }

      const outcome = await executeCampaignDraw(deps.store, existing.slug, parsed.data);
      if (!outcome.ok) {
        return sendCampaignError(res, outcome.status, outcome.code, outcome.message);
      }
      deps.wsHub?.broadcastDrawExecuted(outcome.campaign, outcome.draw);
      return res.status(201).json({
        draw: outcome.draw,
        campaign: sanitizeCampaignForPublic(outcome.campaign),
      });
    } catch (err) {
      next(err);
    }
  };
}

function handleMarkAbsent(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;

      let foundDraw: DrawRecord | null = null;
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const nextDraws = current.draws.map((d) => {
          if (d.id !== req.params.drawId) return d;
          foundDraw = {
            ...d,
            status: "absent",
            absentAt: d.status === "absent" && d.absentAt ? d.absentAt : new Date().toISOString(),
          };
          return foundDraw;
        });
        return {
          ...current,
          draws: nextDraws,
          activePrizeId: (foundDraw as DrawRecord | null)?.prizeId ?? current.activePrizeId,
        };
      });

      if (!foundDraw || !updated) {
        return sendCampaignError(res, 404, "DRAW_NOT_FOUND", "Registro de sorteio não encontrado.");
      }
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ draw: foundDraw, campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleResetCampaign(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;

      const clearParticipants = Boolean(req.body?.clearParticipants);
      const updated = await deps.store.updateCampaign(existing.slug, (current) => ({
        ...current,
        status: "live",
        draws: [],
        participants: clearParticipants
          ? []
          : current.participants.map((p) => ({ ...p, checkedIn: false, checkedInAt: undefined })),
        activePrizeId: current.prizes[0]?.id,
      }));
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Registers draw execution, absent marking, and campaign reset routes.
 */
export function registerCampaignDrawRoutes(app: Express, deps: CampaignRouteDeps): void {
  const operatorOrAdmin = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  app.post("/api/campaigns/:slug/draws", operatorOrAdmin, handleExecuteDraw(deps));
  app.post("/api/campaigns/:slug/draws/:drawId/absent", operatorOrAdmin, handleMarkAbsent(deps));
  app.post("/api/campaigns/:slug/reset", operatorOrAdmin, handleResetCampaign(deps));
}
