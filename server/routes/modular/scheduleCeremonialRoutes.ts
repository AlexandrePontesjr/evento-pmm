import crypto from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import { resolveCampaignModules, type CeremonialAuthority, type CeremonialScriptItem, type EventSession } from "@shared/campaignSchema";
import type { ICampaignStore } from "../../storage/campaignStore";
import type { CampaignWsHub } from "../../realtime/wsHub";
import type { AuditLogger } from "../../audit/auditLogger";
import { requireRole, type EnvResolver } from "../../auth/oracleAuth";
import { assertModuleEnabled, logModularAudit } from "./moduleGuard";

type ModDeps = { store: ICampaignStore; wsHub?: CampaignWsHub; auditLogger?: AuditLogger; envResolver: EnvResolver };

const CreateSessionSchema = z.object({
  title: z.string().trim().min(2).max(140),
  track: z.string().trim().max(80).optional(),
  room: z.string().trim().max(80).default("Principal"),
  timeLabel: z.string().trim().max(40).default("09:00"),
  capacity: z.number().int().min(1).max(50000).default(100),
  librasActive: z.boolean().default(false),
});

const SessionCheckinSchema = z.object({ participantNumero: z.number().int().positive() });

const CreateAuthoritySchema = z.object({
  order: z.number().int().min(1).max(200),
  name: z.string().trim().min(2).max(140),
  roleTitle: z.string().trim().min(2).max(120),
  agency: z.string().trim().max(100).default(""),
  seatPosition: z.string().trim().max(60).default(""),
  speechMinutes: z.number().int().min(0).max(120).default(0),
  confirmed: z.boolean().default(false),
});

const CreateScriptSchema = z.object({
  timeLabel: z.string().trim().min(1).max(20),
  durationMinutes: z.number().int().min(1).max(300).default(5),
  title: z.string().trim().min(2).max(160),
  responsible: z.string().trim().max(100).default(""),
  done: z.boolean().default(false),
});

function registerSessionRoutes(app: Express, deps: ModDeps) {
  const operator = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  app.get("/api/campaigns/:slug/sessions", async (req, res, next) => {
    try {
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      if (!c) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(c, "programacao", res)) return;
      return res.json({ sessions: c.sessions ?? [] });
    } catch (err) { next(err); }
  });
  app.post("/api/campaigns/:slug/sessions", operator, async (req, res, next) => {
    try {
      const parsed = CreateSessionSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_SESSION", message: "Dados inválidos." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "programacao", res)) return;
      const session: EventSession = { id: `ses-${crypto.randomUUID().slice(0, 8)}`, ...parsed.data, attendees: [], waitlist: [] };
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({ ...c, sessions: [...(c.sessions ?? []), session] }));
      deps.wsHub?.broadcastCampaignUpdated(updated!);
      return res.status(201).json({ session, campaign: updated });
    } catch (err) { next(err); }
  });
  app.delete("/api/campaigns/:slug/sessions/:sessionId", operator, async (req, res, next) => {
    try {
      const updated = await deps.store.updateCampaign(req.params.slug, (c) => ({ ...c, sessions: (c.sessions ?? []).filter((s) => s.id !== req.params.sessionId) }));
      if (!updated) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerSessionCheckin(app: Express, deps: ModDeps) {
  app.post("/api/campaigns/:slug/sessions/:sessionId/checkin", requireRole(["ADMIN", "OPERADOR"], deps.envResolver), async (req, res, next) => {
    try {
      const parsed = SessionCheckinSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_CHECKIN", message: "Número inválido." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "programacao", res)) return;
      const waitEnabled = resolveCampaignModules(existing).programacao.waitlistEnabled;
      let status: "presente" | "espera" | "not_found" = "not_found";
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({
        ...c,
        sessions: (c.sessions ?? []).map((s) => {
          if (s.id !== req.params.sessionId) return s;
          if (s.attendees.includes(parsed.data.participantNumero)) { status = "presente"; return s; }
          if (s.attendees.length >= s.capacity && waitEnabled) {
            status = "espera";
            return s.waitlist.includes(parsed.data.participantNumero) ? s : { ...s, waitlist: [...s.waitlist, parsed.data.participantNumero] };
          }
          status = "presente";
          return { ...s, attendees: [...s.attendees, parsed.data.participantNumero], waitlist: s.waitlist.filter((n) => n !== parsed.data.participantNumero) };
        }),
      }));
      if (status === "not_found" || !updated) return res.status(404).json({ error: { code: "SESSION_NOT_FOUND", message: "Sessão não encontrada." } });
      await logModularAudit({ auditLogger: deps.auditLogger, campaignSlug: updated.slug, req, action: "SESSION_CHECKIN", entity: "SESSAO", entityId: req.params.sessionId, after: { status, participantNumero: parsed.data.participantNumero } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ status, campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerAuthorityRoutes(app: Express, deps: ModDeps) {
  const op = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  const viewer = requireRole(["ADMIN", "OPERADOR", "AUDITOR"], deps.envResolver);
  app.get("/api/campaigns/:slug/ceremonial/authorities", viewer, async (req, res, next) => {
    try {
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      if (!c) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(c, "cerimonial", res)) return;
      return res.json({ authorities: [...(c.ceremonialAuthorities ?? [])].sort((a, b) => a.order - b.order) });
    } catch (err) { next(err); }
  });
  app.post("/api/campaigns/:slug/ceremonial/authorities", op, async (req, res, next) => {
    try {
      const parsed = CreateAuthoritySchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_AUTHORITY", message: "Dados inválidos." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "cerimonial", res)) return;
      const item: CeremonialAuthority = { id: `aut-${crypto.randomUUID().slice(0, 8)}`, ...parsed.data };
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({ ...c, ceremonialAuthorities: [...(c.ceremonialAuthorities ?? []), item].sort((a, b) => a.order - b.order) }));
      deps.wsHub?.broadcastCampaignUpdated(updated!);
      return res.status(201).json({ authority: item, campaign: updated });
    } catch (err) { next(err); }
  });
  app.delete("/api/campaigns/:slug/ceremonial/authorities/:id", op, async (req, res, next) => {
    try {
      const updated = await deps.store.updateCampaign(req.params.slug, (c) => ({ ...c, ceremonialAuthorities: (c.ceremonialAuthorities ?? []).filter((a) => a.id !== req.params.id) }));
      if (!updated) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerScriptRoutes(app: Express, deps: ModDeps) {
  const op = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  const viewer = requireRole(["ADMIN", "OPERADOR", "AUDITOR"], deps.envResolver);
  app.get("/api/campaigns/:slug/ceremonial/script", viewer, async (req, res, next) => {
    try {
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      if (!c) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(c, "cerimonial", res)) return;
      return res.json({ script: c.ceremonialScript ?? [] });
    } catch (err) { next(err); }
  });
  app.post("/api/campaigns/:slug/ceremonial/script", op, async (req, res, next) => {
    try {
      const parsed = CreateScriptSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_SCRIPT", message: "Dados inválidos." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "cerimonial", res)) return;
      const item: CeremonialScriptItem = { id: `scr-${crypto.randomUUID().slice(0, 8)}`, ...parsed.data };
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({ ...c, ceremonialScript: [...(c.ceremonialScript ?? []), item] }));
      deps.wsHub?.broadcastCampaignUpdated(updated!);
      return res.status(201).json({ item, campaign: updated });
    } catch (err) { next(err); }
  });
  app.delete("/api/campaigns/:slug/ceremonial/script/:id", op, async (req, res, next) => {
    try {
      const updated = await deps.store.updateCampaign(req.params.slug, (c) => ({ ...c, ceremonialScript: (c.ceremonialScript ?? []).filter((s) => s.id !== req.params.id) }));
      if (!updated) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
}

export function registerScheduleAndCeremonialRoutes(app: Express, deps: ModDeps): void {
  registerSessionRoutes(app, deps);
  registerSessionCheckin(app, deps);
  registerAuthorityRoutes(app, deps);
  registerScriptRoutes(app, deps);
}
