import crypto from "node:crypto";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import {
  AccessibilityNeedsSchema,
  ParticipantCategorySchema,
  resolveCampaignModules,
  type Campaign,
  type CampaignParticipant,
} from "@shared/campaignSchema";
import type { ICampaignStore } from "../../storage/campaignStore";
import type { CampaignWsHub } from "../../realtime/wsHub";
import type { AuditLogger } from "../../audit/auditLogger";
import { requireRole, type EnvResolver } from "../../auth/oracleAuth";
import { createFixedWindowRateLimiter } from "../../http/rateLimit";
import { assertModuleEnabled, logModularAudit } from "./moduleGuard";

type CredDeps = { store: ICampaignStore; wsHub?: CampaignWsHub; auditLogger?: AuditLogger; envResolver: EnvResolver };

const credentialRateLimiter = createFixedWindowRateLimiter({ maxRequests: 180, windowMs: 60_000 });
const UpdateCredentialSchema = z.object({ categoria: ParticipantCategorySchema.optional(), mesa: z.string().trim().max(40).nullable().optional(), badgePrinted: z.boolean().optional() });
const PrintBatchSchema = z.object({ participantNumbers: z.array(z.number().int().positive()).max(500).optional() });
const AddCompanionSchema = z.object({ nome: z.string().trim().min(2).max(160), categoria: z.enum(["CONVIDADO", "VIP", "AUTORIDADE", "IMPRENSA"]).default("CONVIDADO") });
const PatchCompanionSchema = z.object({ nome: z.string().trim().min(2).max(160).optional(), categoria: z.enum(["CONVIDADO", "VIP", "AUTORIDADE", "IMPRENSA"]).optional(), checkedIn: z.boolean().optional() });

export function buildBadgeCode(slug: string, numero: number): string {
  return `PMM-CRED-${slug.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6) || "PMM"}-${String(numero).padStart(4, "0")}`;
}

function buildPublicCredential(campaign: Campaign, p: CampaignParticipant) {
  const modules = resolveCampaignModules(campaign);
  const vouchers = modules.buffet.enabled
    ? (campaign.buffetVouchers ?? []).filter((v) => v.participantNumero === p.numero).map((v) => ({ id: v.id, code: v.code, shiftId: v.shiftId, shiftName: campaign.buffetShifts?.find((s) => s.id === v.shiftId)?.name ?? v.shiftId, used: v.used, usedAt: v.usedAt }))
    : undefined;
  const lucky = modules.sorteio.enabled ? (campaign.luckyNumbers ?? []).find((l) => l.participantNumero === p.numero && l.status !== "invalidado") : undefined;
  const cert = modules.certificados.enabled ? (campaign.certificates ?? []).find((c) => c.participantNumero === p.numero) : undefined;
  return {
    campaign: { slug: campaign.slug, name: campaign.name, eventDate: campaign.eventDate, eventLocation: campaign.eventLocation, primaryColor: campaign.theme.palette.primary, modules },
    participant: {
      numero: p.numero, nome: p.nome, setor: p.setor, cargo: p.cargo, categoria: p.categoria ?? "SERVIDOR", mesa: p.mesa,
      badgeCode: p.badgeCode || buildBadgeCode(campaign.slug, p.numero), checkedIn: p.checkedIn, checkedInAt: p.checkedInAt,
      numeroSorte: modules.sorteio.enabled ? (lucky?.code ?? p.numeroSorte) : undefined, luckyStatus: modules.sorteio.enabled ? lucky?.status : undefined,
      kit: modules.kits.enabled ? { tamanhoBlusa: p.tamanhoBlusa, modelagemBlusa: p.modelagemBlusa, retirado: Boolean(p.kitRetirado) } : undefined,
      vouchers, acompanhantes: modules.convidados.enabled ? (p.acompanhantes ?? []) : undefined,
      certificado: cert ? { code: cert.code, workloadHours: cert.workloadHours } : undefined,
    },
  };
}

function findParticipantForCredential(campaign: Campaign, q: { numero?: string; code?: string; cpf?: string }): CampaignParticipant | undefined {
  if (q.numero) return campaign.participants.find((p) => p.numero === Number.parseInt(q.numero!, 10));
  if (q.code) return campaign.participants.find((p) => (p.badgeCode || buildBadgeCode(campaign.slug, p.numero)).toUpperCase() === q.code!.trim().toUpperCase());
  const digits = q.cpf?.replace(/\D/g, "") ?? "";
  return digits.length === 11 ? campaign.participants.find((p) => p.cpf?.replace(/\D/g, "") === digits) : undefined;
}

function checkRate(req: Request, res: Response): boolean {
  const hit = credentialRateLimiter.consume(String(req.ip || req.socket.remoteAddress || "unknown"));
  if (!hit.limited) return true;
  res.setHeader("Retry-After", String(hit.retryAfterSec));
  res.status(429).json({ error: { code: "RATE_LIMITED", message: "Muitas consultas. Aguarde." } });
  return false;
}

function registerGetCredential(app: Express, deps: CredDeps) {
  app.get("/api/campaigns/:slug/credential", async (req, res, next) => {
    try {
      if (!checkRate(req, res)) return;
      const campaign = await deps.store.getCampaignBySlug(req.params.slug);
      if (!campaign) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      const modules = resolveCampaignModules(campaign);
      if (!modules.cracha.enabled && !modules.inscricao.enabled) return res.status(403).json({ error: { code: "MODULE_DISABLED", message: "Credencial desativada neste evento." } });
      const p = findParticipantForCredential(campaign, { numero: String(req.query.numero ?? "") || undefined, code: String(req.query.code ?? "") || undefined, cpf: String(req.query.cpf ?? "") || undefined });
      if (!p) return res.status(404).json({ error: { code: "PARTICIPANT_NOT_FOUND", message: "Credencial não encontrada." } });
      return res.json(buildPublicCredential(campaign, p));
    } catch (err) { next(err); }
  });
}

function registerBadgeMutations(app: Express, deps: CredDeps) {
  const guard = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  app.patch("/api/campaigns/:slug/participants/:numero/credential", guard, async (req, res, next) => {
    try {
      const parsed = UpdateCredentialSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_CREDENTIAL", message: parsed.error.issues[0]?.message ?? "Dados inválidos." } });
      const numero = Number(req.params.numero);
      let found = false;
      const updated = await deps.store.updateCampaign(req.params.slug, (c) => ({
        ...c,
        participants: c.participants.map((p) => {
          if (p.numero !== numero) return p;
          found = true;
          return { ...p, categoria: parsed.data.categoria ?? p.categoria, mesa: parsed.data.mesa === null ? undefined : (parsed.data.mesa ?? p.mesa), badgeCode: p.badgeCode || buildBadgeCode(c.slug, p.numero), badgePrinted: parsed.data.badgePrinted ?? p.badgePrinted, badgePrintedAt: parsed.data.badgePrinted ? new Date().toISOString() : p.badgePrintedAt };
        }),
      }));
      if (!updated || !found) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Participante não encontrado." } });
      await logModularAudit({ auditLogger: deps.auditLogger, campaignSlug: updated.slug, req, action: "BADGE_UPDATED", entity: "PARTICIPANTE", entityId: String(numero), after: parsed.data });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
  app.post("/api/campaigns/:slug/badges/print-batch", guard, async (req, res, next) => {
    try {
      const parsed = PrintBatchSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_BATCH", message: "Seleção inválida." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "cracha", res)) return;
      const targetSet = parsed.data.participantNumbers ? new Set(parsed.data.participantNumbers) : null;
      const now = new Date().toISOString();
      const printedNumbers: number[] = [];
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({
        ...c,
        participants: c.participants.map((p) => {
          if (targetSet ? !targetSet.has(p.numero) : Boolean(p.badgePrinted)) return p;
          printedNumbers.push(p.numero);
          return { ...p, badgeCode: p.badgeCode || buildBadgeCode(c.slug, p.numero), badgePrinted: true, badgePrintedAt: now };
        }),
      }));
      if (!updated) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      await logModularAudit({ auditLogger: deps.auditLogger, campaignSlug: updated.slug, req, action: "BADGES_PRINTED_BATCH", entity: "CRACHA", after: { count: printedNumbers.length } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ printedCount: printedNumbers.length, printedNumbers, campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerAddCompanion(app: Express, deps: CredDeps) {
  app.post("/api/campaigns/:slug/participants/:numero/companions", requireRole(["ADMIN", "OPERADOR"], deps.envResolver), async (req, res, next) => {
    try {
      const parsed = AddCompanionSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_COMPANION", message: "Dados inválidos." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "convidados", res)) return;
      const limit = resolveCampaignModules(existing).convidados.maxCompanions;
      let errState: { status: number; code: string; message: string } | null = null;
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({
        ...c,
        participants: c.participants.map((p) => {
          if (p.numero !== Number(req.params.numero)) return p;
          const list = p.acompanhantes ?? [];
          if (list.length >= limit) { errState = { status: 400, code: "TOO_MANY_COMPANIONS", message: `Limite de ${limit} acompanhante(s).` }; return p; }
          const nextList = [...list, { id: `comp-${crypto.randomUUID().slice(0, 8)}`, nome: parsed.data.nome, categoria: parsed.data.categoria, checkedIn: false }];
          return { ...p, acompanhantes: nextList, possuiAcompanhante: true, nomeAcompanhante: nextList[0].nome };
        }),
      }));
      if (errState) return res.status((errState as { status: number }).status).json({ error: errState });
      if (!updated) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.status(201).json({ campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerUpdateDeleteCompanion(app: Express, deps: CredDeps) {
  const guard = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  app.patch("/api/campaigns/:slug/participants/:numero/companions/:companionId", guard, async (req, res, next) => {
    try {
      const parsed = PatchCompanionSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_COMPANION", message: "Dados inválidos." } });
      let found = false;
      const updated = await deps.store.updateCampaign(req.params.slug, (c) => ({
        ...c,
        participants: c.participants.map((p) => {
          if (p.numero !== Number(req.params.numero)) return p;
          return { ...p, acompanhantes: (p.acompanhantes ?? []).map((comp) => { if (comp.id !== req.params.companionId) return comp; found = true; const checkedIn = parsed.data.checkedIn ?? comp.checkedIn; return { ...comp, nome: parsed.data.nome ?? comp.nome, categoria: parsed.data.categoria ?? comp.categoria, checkedIn, checkedInAt: checkedIn ? (comp.checkedInAt ?? new Date().toISOString()) : undefined }; }) };
        }),
      }));
      if (!updated || !found) return res.status(404).json({ error: { code: "COMPANION_NOT_FOUND", message: "Acompanhante não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
  app.delete("/api/campaigns/:slug/participants/:numero/companions/:companionId", guard, async (req, res, next) => {
    try {
      const updated = await deps.store.updateCampaign(req.params.slug, (c) => ({
        ...c,
        participants: c.participants.map((p) => {
          if (p.numero !== Number(req.params.numero)) return p;
          const nextList = (p.acompanhantes ?? []).filter((comp) => comp.id !== req.params.companionId);
          return { ...p, acompanhantes: nextList, possuiAcompanhante: nextList.length > 0, nomeAcompanhante: nextList[0]?.nome };
        }),
      }));
      if (!updated) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerLbiRoutes(app: Express, deps: CredDeps) {
  app.patch("/api/campaigns/:slug/participants/:numero/accessibility", requireRole(["ADMIN", "OPERADOR"], deps.envResolver), async (req, res, next) => {
    try {
      const parsed = AccessibilityNeedsSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_LBI", message: "Dados de acessibilidade inválidos." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "acessibilidade", res)) return;
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({ ...c, participants: c.participants.map((p) => (p.numero === Number(req.params.numero) ? { ...p, acessibilidade: parsed.data } : p)) }));
      if (!updated) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
  app.get("/api/campaigns/:slug/operational/lbi-summary", requireRole(["ADMIN", "OPERADOR", "AUDITOR"], deps.envResolver), async (req, res, next) => {
    try {
      const campaign = await deps.store.getCampaignBySlug(req.params.slug);
      if (!campaign) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(campaign, "acessibilidade", res)) return;
      const counts = new Map<string, number>();
      const people = campaign.participants.filter((p) => (p.acessibilidade?.items?.length ?? 0) > 0).map((p) => {
        for (const item of p.acessibilidade!.items) counts.set(item, (counts.get(item) ?? 0) + 1);
        return { numero: p.numero, nome: p.nome, setor: p.setor, items: p.acessibilidade!.items, observacoes: p.acessibilidade!.observacoes };
      });
      return res.json({ totalWithNeeds: people.length, byType: Array.from(counts.entries()).map(([type, count]) => ({ type, count })), people });
    } catch (err) { next(err); }
  });
}

export function registerCredentialAndGuestRoutes(app: Express, deps: CredDeps): void {
  registerGetCredential(app, deps);
  registerBadgeMutations(app, deps);
  registerAddCompanion(app, deps);
  registerUpdateDeleteCompanion(app, deps);
  registerLbiRoutes(app, deps);
}
