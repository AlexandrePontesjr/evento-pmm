import type { Express, NextFunction, Request, Response } from "express";
import type { CampaignParticipant } from "@shared/campaignSchema";
import { requireRole } from "../../auth/oracleAuth";
import { ensureAutoLuckyNumber } from "../modular/luckyNumberGenerator";
import {
  AddParticipantBodySchema,
  PatchParticipantBodySchema,
  PutParticipantsBodySchema,
  requireCampaign,
  sanitizeCampaignForPublic,
  sendCampaignError,
  type CampaignRouteDeps,
} from "./helpers";

function applyParticipantPatch(
  target: CampaignParticipant,
  patch: {
    nome?: string;
    setor?: string;
    cargo?: string;
    peso?: number;
    pronuncia?: string;
    checkedIn?: boolean;
  }
): { next: CampaignParticipant; becamePresent: boolean } {
  const next: CampaignParticipant = { ...target };
  if (patch.nome !== undefined) next.nome = patch.nome;
  if (patch.setor !== undefined) next.setor = patch.setor || undefined;
  if (patch.cargo !== undefined) next.cargo = patch.cargo || undefined;
  if (patch.peso !== undefined) next.peso = patch.peso;
  if (patch.pronuncia !== undefined) next.pronuncia = patch.pronuncia || undefined;

  let becamePresent = false;
  if (patch.checkedIn === true) {
    if (!target.checkedIn) {
      next.checkedIn = true;
      next.checkedInAt = new Date().toISOString();
      becamePresent = true;
    }
  } else if (patch.checkedIn === false) {
    next.checkedIn = false;
    next.checkedInAt = undefined;
  }
  return { next, becamePresent };
}

function handleReplaceParticipants(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = PutParticipantsBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(
          res,
          400,
          "INVALID_PARTICIPANTS",
          parsed.error.issues[0]?.message ?? "Lista inválida"
        );
      }
      const updated = await deps.store.updateCampaign(existing.slug, (current) => ({
        ...current,
        participants: parsed.data.participants,
        draws: parsed.data.resetDraws ? [] : current.draws,
      }));
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function broadcastIfCheckedIn(
  deps: CampaignRouteDeps,
  slug: string,
  participant: CampaignParticipant | null,
  participants: CampaignParticipant[]
): void {
  if (!participant?.checkedIn) return;
  deps.wsHub?.broadcastCheckinAdded(slug, {
    participantNumero: participant.numero,
    participantNome: participant.nome,
    checkedInCount: participants.filter((p) => p.checkedIn).length,
    participantCount: participants.length,
  });
}

function handleAddParticipant(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const parsed = AddParticipantBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(res, 400, "INVALID_PARTICIPANT", parsed.error.issues[0]?.message ?? "Participante inválido");
      }
      let conflictError: string | null = null;
      let created: CampaignParticipant | null = null;
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const assignedNumero =
          parsed.data.numero ??
          (current.participants.length === 0 ? 1 : Math.max(...current.participants.map((p) => p.numero)) + 1);
        if (current.participants.some((p) => p.numero === assignedNumero)) {
          conflictError = `O número #${assignedNumero} já está na lista.`;
          return current;
        }
        created = {
          ...parsed.data,
          numero: assignedNumero,
          checkedInAt: parsed.data.checkedIn ? parsed.data.checkedInAt ?? new Date().toISOString() : undefined,
        };
        return { ...current, participants: [...current.participants, created] };
      });
      if (conflictError) return sendCampaignError(res, 409, "DUPLICATE_NUMBER", conflictError);
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      broadcastIfCheckedIn(deps, updated.slug, created, updated.participants);
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.status(201).json({ campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handlePatchParticipant(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const numero = Number(req.params.numero);
      if (!Number.isInteger(numero) || numero <= 0) return sendCampaignError(res, 400, "INVALID_NUMBER", "Número inválido.");
      const parsed = PatchParticipantBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendCampaignError(res, 400, "INVALID_PARTICIPANT", parsed.error.issues[0]?.message ?? "Dados inválidos");
      }
      let result: { next: CampaignParticipant; becamePresent: boolean } | null = null;
      const updated = await deps.store.updateCampaign(existing.slug, (current) => {
        const idx = current.participants.findIndex((p) => p.numero === numero);
        if (idx < 0) return current;
        result = applyParticipantPatch(current.participants[idx], parsed.data);
        const participants = current.participants.slice();
        participants[idx] = result.next;
        const base = { ...current, participants };
        return result.becamePresent ? ensureAutoLuckyNumber(base, numero) : base;
      });
      if (!updated) return sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
      if (!result) return sendCampaignError(res, 404, "PARTICIPANT_NOT_FOUND", "Participante não encontrado.");
      const applied = result as { next: CampaignParticipant; becamePresent: boolean };
      if (applied.becamePresent) broadcastIfCheckedIn(deps, updated.slug, applied.next, updated.participants);
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ participant: applied.next, campaign: sanitizeCampaignForPublic(updated) });
    } catch (err) {
      next(err);
    }
  };
}

function handleDeleteParticipant(deps: CampaignRouteDeps) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await requireCampaign(req, res, deps);
      if (!existing) return;
      const numero = Number(req.params.numero);
      if (!Number.isInteger(numero) || numero <= 0) {
        return sendCampaignError(res, 400, "INVALID_NUMBER", "Número inválido.");
      }
      const updated = await deps.store.updateCampaign(existing.slug, (current) => ({
        ...current,
        participants: current.participants.filter((p) => p.numero !== numero),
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
 * Registers campaign participant list CRUD routes.
 */
export function registerCampaignParticipantRoutes(app: Express, deps: CampaignRouteDeps): void {
  const operatorOrAdmin = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  app.put("/api/campaigns/:slug/participants", operatorOrAdmin, handleReplaceParticipants(deps));
  app.post("/api/campaigns/:slug/participants", operatorOrAdmin, handleAddParticipant(deps));
  app.patch("/api/campaigns/:slug/participants/:numero", operatorOrAdmin, handlePatchParticipant(deps));
  app.delete("/api/campaigns/:slug/participants/:numero", operatorOrAdmin, handleDeleteParticipant(deps));
}
