import type { Express } from "express";
import { z } from "zod";
import { LuckyNumberStatusSchema, type LuckyNumberRecord } from "@shared/campaignSchema";
import type { ICampaignStore } from "../../storage/campaignStore";
import type { CampaignWsHub } from "../../realtime/wsHub";
import type { AuditLogger } from "../../audit/auditLogger";
import { requireRole, type EnvResolver } from "../../auth/oracleAuth";
import { assertModuleEnabled, logModularAudit } from "./moduleGuard";
import { createLuckyRecord } from "./luckyNumberGenerator";

type LuckyDeps = { store: ICampaignStore; wsHub?: CampaignWsHub; auditLogger?: AuditLogger; envResolver: EnvResolver };

const GenerateSchema = z.object({
  participantNumero: z.number().int().positive().optional(),
  mode: z.enum(["single", "batch_checked_in"]).default("single"),
});

const PatchStatusSchema = z.object({
  status: LuckyNumberStatusSchema,
  invalidatedReason: z.string().trim().max(200).optional(),
});

function summarizeLuckyNumbers(list: LuckyNumberRecord[]) {
  return {
    total: list.length,
    gerado: list.filter((l) => l.status === "gerado").length,
    impresso: list.filter((l) => l.status === "impresso").length,
    reimpresso: list.filter((l) => l.status === "reimpresso").length,
    invalidado: list.filter((l) => l.status === "invalidado").length,
  };
}

function registerGenerateLucky(app: Express, deps: LuckyDeps) {
  app.post("/api/campaigns/:slug/lucky-numbers/generate", requireRole(["ADMIN", "OPERADOR"], deps.envResolver), async (req, res, next) => {
    try {
      const parsed = GenerateSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_LUCKY", message: "Dados inválidos." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "sorteio", res)) return;
      const created: LuckyNumberRecord[] = [];
      const updated = await deps.store.updateCampaign(existing.slug, (c) => {
        const currentList = [...(c.luckyNumbers ?? [])];
        const usedCodes = new Set(currentList.filter((l) => l.status !== "invalidado").map((l) => l.code.toUpperCase()));
        const targets = parsed.data.mode === "batch_checked_in"
          ? c.participants.filter((p) => p.checkedIn && !currentList.some((l) => l.participantNumero === p.numero && l.status !== "invalidado"))
          : c.participants.filter((p) => p.numero === parsed.data.participantNumero);
        let nextParticipants = c.participants.slice();
        for (const p of targets) {
          const rec = createLuckyRecord({ ...c, luckyNumbers: currentList }, p, usedCodes);
          usedCodes.add(rec.code.toUpperCase());
          currentList.push(rec);
          created.push(rec);
          nextParticipants = nextParticipants.map((item) => (item.numero === p.numero ? { ...item, numeroSorte: rec.code } : item));
        }
        return { ...c, luckyNumbers: currentList, participants: nextParticipants };
      });
      await logModularAudit({ auditLogger: deps.auditLogger, campaignSlug: existing.slug, req, action: "LUCKY_NUMBERS_GENERATED", entity: "NUMERO_SORTE", after: { count: created.length } });
      deps.wsHub?.broadcastCampaignUpdated(updated!);
      return res.status(201).json({ created, stats: summarizeLuckyNumbers(updated!.luckyNumbers ?? []), campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerLuckyStatusRoute(app: Express, deps: LuckyDeps) {
  app.patch("/api/campaigns/:slug/lucky-numbers/:id/status", requireRole(["ADMIN", "OPERADOR"], deps.envResolver), async (req, res, next) => {
    try {
      const parsed = PatchStatusSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_STATUS", message: "Status inválido." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "sorteio", res)) return;
      let target: LuckyNumberRecord | null = null;
      const updated = await deps.store.updateCampaign(existing.slug, (c) => {
        const list = (c.luckyNumbers ?? []).map((l) => {
          if (l.id !== req.params.id) return l;
          const isPrint = parsed.data.status === "impresso" || parsed.data.status === "reimpresso";
          target = {
            ...l, status: parsed.data.status,
            printCount: isPrint ? l.printCount + 1 : l.printCount,
            lastPrintedAt: isPrint ? new Date().toISOString() : l.lastPrintedAt,
            invalidatedReason: parsed.data.status === "invalidado" ? parsed.data.invalidatedReason : l.invalidatedReason,
          };
          return target;
        });
        const clearedNum = target && (target as LuckyNumberRecord).status === "invalidado" ? (target as LuckyNumberRecord).participantNumero : null;
        return {
          ...c, luckyNumbers: list,
          participants: clearedNum ? c.participants.map((p) => (p.numero === clearedNum ? { ...p, numeroSorte: undefined } : p)) : c.participants,
        };
      });
      if (!target || !updated) return res.status(404).json({ error: { code: "LUCKY_NOT_FOUND", message: "Número da sorte não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ luckyNumber: target, stats: summarizeLuckyNumbers(updated.luckyNumbers ?? []), campaign: updated });
    } catch (err) { next(err); }
  });
}

export function registerLuckyNumberRoutes(app: Express, deps: LuckyDeps): void {
  app.get("/api/campaigns/:slug/lucky-numbers", requireRole(["ADMIN", "OPERADOR", "AUDITOR"], deps.envResolver), async (req, res, next) => {
    try {
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      if (!c) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(c, "sorteio", res)) return;
      const list = c.luckyNumbers ?? [];
      return res.json({ luckyNumbers: list, stats: summarizeLuckyNumbers(list) });
    } catch (err) { next(err); }
  });
  registerGenerateLucky(app, deps);
  registerLuckyStatusRoute(app, deps);
}
