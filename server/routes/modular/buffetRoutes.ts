import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import type { Express, Response } from "express";
import { z } from "zod";
import { BuffetShiftTypeSchema, type BuffetShift, type BuffetVoucher, type Campaign } from "@shared/campaignSchema";
import type { ICampaignStore } from "../../storage/campaignStore";
import type { CampaignWsHub } from "../../realtime/wsHub";
import type { AuditLogger } from "../../audit/auditLogger";
import { requireRole, type EnvResolver } from "../../auth/oracleAuth";
import { assertModuleEnabled, getAuthUser, logModularAudit } from "./moduleGuard";

type BuffetDeps = { store: ICampaignStore; wsHub?: CampaignWsHub; auditLogger?: AuditLogger; envResolver: EnvResolver };

const CreateShiftSchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: BuffetShiftTypeSchema.default("coquetel"),
  timeLabel: z.string().trim().max(40).default("19h00"),
  capacity: z.number().int().min(1).max(50000).optional(),
  active: z.boolean().default(true),
});

const PatchShiftSchema = CreateShiftSchema.partial();

const RedeemVoucherSchema = z.object({
  code: z.string().trim().min(4).max(40).optional(),
  participantNumero: z.number().int().positive().optional(),
  shiftId: z.string().trim().min(1).max(64).optional(),
});

export function buildVoucherCode(slug: string, shiftId: string, numero: number): string {
  const s = slug.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 4) || "PMM";
  const t = shiftId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 4) || "BUF";
  return `VCH-${s}-${t}-${String(numero).padStart(4, "0")}`;
}

export function computeBuffetOverview(campaign: Campaign) {
  const titulares = campaign.participants.length;
  const acompanhantes = campaign.participants.reduce(
    (sum, p) => sum + (p.acompanhantes?.length ?? (p.possuiAcompanhante ? 1 : 0)),
    0
  );
  const vouchers = campaign.buffetVouchers ?? [];
  const shifts = (campaign.buffetShifts ?? []).map((shift) => {
    const forShift = vouchers.filter((v) => v.shiftId === shift.id);
    const redeemed = forShift.filter((v) => v.used).length;
    return { ...shift, issuedCount: forShift.length, redeemedCount: redeemed, totalExpected: titulares + acompanhantes };
  });
  const criticalAllergies = campaign.participants
    .filter((p) => p.possuiAlergia || p.restricaoAlimentar?.trim())
    .map((p) => ({
      numero: p.numero, nome: p.nome, mesa: p.mesa, setor: p.setor,
      possuiAlergia: Boolean(p.possuiAlergia), alergia: p.alergiaIntolerancia, restricao: p.restricaoAlimentar,
    }));
  return { titulares, acompanhantes, totalHeads: titulares + acompanhantes, shifts, criticalAllergies };
}

function renderKitchenMapPdf(res: Response, campaign: Campaign) {
  const ov = computeBuffetOverview(campaign);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="mapa-cozinha-${campaign.slug}.pdf"`);
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  doc.pipe(res);
  doc.fontSize(17).font("Helvetica-Bold").text(`Mapa do Buffet & Cozinha — ${campaign.name}`);
  doc.fontSize(10).font("Helvetica").fillColor("#555555").text(`Gerado em ${new Date().toLocaleString("pt-BR")} | Total cabeças: ${ov.totalHeads} (${ov.titulares} titulares + ${ov.acompanhantes} acompanhantes)`);
  doc.moveDown(1).fillColor("#111111").fontSize(12).font("Helvetica-Bold").text("Turnos");
  doc.fontSize(10).font("Helvetica");
  for (const s of ov.shifts) doc.text(`• ${s.name} (${s.timeLabel}) — ${s.redeemedCount}/${s.issuedCount || s.totalExpected} atendidos`);
  doc.moveDown(1).fontSize(12).font("Helvetica-Bold").text(`Alertas Críticos de Alergia & Restrição (${ov.criticalAllergies.length})`);
  doc.fontSize(9.5).font("Helvetica");
  if (ov.criticalAllergies.length === 0) doc.text("Nenhuma alergia ou restrição registrada.");
  for (const a of ov.criticalAllergies) {
    const desc = [a.alergia ? `ALERGIA: ${a.alergia}` : "", a.restricao ? `Restrição: ${a.restricao}` : ""].filter(Boolean).join(" | ");
    doc.text(`#${a.numero} ${a.nome} [${a.mesa ? `Mesa ${a.mesa}` : a.setor || "-"}] — ${desc}`);
  }
  doc.end();
}

function registerShiftCrud(app: Express, deps: BuffetDeps) {
  const operator = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  app.post("/api/campaigns/:slug/buffet/shifts", operator, async (req, res, next) => {
    try {
      const parsed = CreateShiftSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_SHIFT", message: parsed.error.issues[0]?.message ?? "Dados inválidos." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "buffet", res)) return;
      const shift: BuffetShift = { id: `buf-${crypto.randomUUID().slice(0, 8)}`, ...parsed.data };
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({ ...c, buffetShifts: [...(c.buffetShifts ?? []), shift] }));
      deps.wsHub?.broadcastCampaignUpdated(updated!);
      return res.status(201).json({ shift, campaign: updated });
    } catch (err) { next(err); }
  });
  app.patch("/api/campaigns/:slug/buffet/shifts/:shiftId", operator, async (req, res, next) => {
    try {
      const parsed = PatchShiftSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_SHIFT", message: "Dados inválidos." } });
      let found = false;
      const updated = await deps.store.updateCampaign(req.params.slug, (c) => ({
        ...c,
        buffetShifts: (c.buffetShifts ?? []).map((s) => {
          if (s.id !== req.params.shiftId) return s;
          found = true;
          return { ...s, ...parsed.data };
        }),
      }));
      if (!updated || !found) return res.status(404).json({ error: { code: "SHIFT_NOT_FOUND", message: "Turno não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
  app.delete("/api/campaigns/:slug/buffet/shifts/:shiftId", operator, async (req, res, next) => {
    try {
      const updated = await deps.store.updateCampaign(req.params.slug, (c) => ({
        ...c,
        buffetShifts: (c.buffetShifts ?? []).filter((s) => s.id !== req.params.shiftId),
        buffetVouchers: (c.buffetVouchers ?? []).filter((v) => v.shiftId !== req.params.shiftId),
      }));
      if (!updated) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      deps.wsHub?.broadcastCampaignUpdated(updated);
      return res.json({ campaign: updated });
    } catch (err) { next(err); }
  });
}

function issueMissingVouchers(campaign: Campaign): { next: BuffetVoucher[]; created: number } {
  const existing = [...(campaign.buffetVouchers ?? [])];
  const keys = new Set(existing.map((v) => `${v.shiftId}:${v.participantNumero}`));
  const activeShifts = (campaign.buffetShifts ?? []).filter((s) => s.active);
  let created = 0;
  for (const shift of activeShifts) {
    for (const p of campaign.participants) {
      const key = `${shift.id}:${p.numero}`;
      if (keys.has(key)) continue;
      keys.add(key);
      existing.push({ id: `vch-${crypto.randomUUID().slice(0, 8)}`, code: buildVoucherCode(campaign.slug, shift.id, p.numero), shiftId: shift.id, participantNumero: p.numero, used: false });
      created += 1;
    }
  }
  return { next: existing, created };
}

function registerIssueVouchers(app: Express, deps: BuffetDeps) {
  app.post("/api/campaigns/:slug/buffet/vouchers/issue", requireRole(["ADMIN", "OPERADOR"], deps.envResolver), async (req, res, next) => {
    try {
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "buffet", res)) return;
      let createdCount = 0;
      const updated = await deps.store.updateCampaign(existing.slug, (c) => {
        const resIssue = issueMissingVouchers(c);
        createdCount = resIssue.created;
        return { ...c, buffetVouchers: resIssue.next };
      });
      deps.wsHub?.broadcastCampaignUpdated(updated!);
      return res.json({ createdCount, campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerRedeemVoucher(app: Express, deps: BuffetDeps) {
  app.post("/api/campaigns/:slug/buffet/vouchers/redeem", requireRole(["ADMIN", "OPERADOR"], deps.envResolver), async (req, res, next) => {
    try {
      const parsed = RedeemVoucherSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_VOUCHER", message: "Dados inválidos." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "buffet", res)) return;
      const actor = getAuthUser(req)?.login ?? "operador";
      let outcome: { status: number; body: Record<string, unknown> } = { status: 404, body: { error: { code: "VOUCHER_NOT_FOUND", message: "Voucher não encontrado." } } };
      const updated = await deps.store.updateCampaign(existing.slug, (c) => {
        const list = (c.buffetVouchers ?? []).slice();
        const idx = list.findIndex((v) => parsed.data.code ? v.code.toUpperCase() === parsed.data.code.toUpperCase() : v.participantNumero === parsed.data.participantNumero && v.shiftId === parsed.data.shiftId);
        if (idx < 0) return c;
        if (list[idx].used) { outcome = { status: 409, body: { alreadyRedeemed: true, voucher: list[idx], error: { code: "VOUCHER_ALREADY_REDEEMED", message: "Voucher já utilizado." } } }; return c; }
        list[idx] = { ...list[idx], used: true, usedAt: new Date().toISOString(), usedBy: actor };
        outcome = { status: 200, body: { ok: true, voucher: list[idx] } };
        return { ...c, buffetVouchers: list };
      });
      if (outcome.status === 200 && updated) {
        await logModularAudit({ auditLogger: deps.auditLogger, campaignSlug: updated.slug, req, action: "BUFFET_VOUCHER_REDEEMED", entity: "VOUCHER", entityId: String((outcome.body.voucher as BuffetVoucher).code) });
        deps.wsHub?.broadcastCampaignUpdated(updated);
      }
      return res.status(outcome.status).json(outcome.body);
    } catch (err) { next(err); }
  });
}

function registerVoucherRoutes(app: Express, deps: BuffetDeps) {
  registerIssueVouchers(app, deps);
  registerRedeemVoucher(app, deps);
}

export function registerBuffetRoutes(app: Express, deps: BuffetDeps): void {
  const viewer = requireRole(["ADMIN", "OPERADOR", "AUDITOR"], deps.envResolver);
  app.get("/api/campaigns/:slug/buffet/overview", viewer, async (req, res, next) => {
    try {
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      if (!c) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(c, "buffet", res)) return;
      return res.json(computeBuffetOverview(c));
    } catch (err) { next(err); }
  });
  app.get("/api/campaigns/:slug/buffet/kitchen-map.pdf", viewer, async (req, res, next) => {
    try {
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      if (!c) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(c, "buffet", res)) return;
      await logModularAudit({ auditLogger: deps.auditLogger, campaignSlug: c.slug, req, action: "BUFFET_MAP_EXPORTED", entity: "BUFFET", entityId: c.slug });
      return renderKitchenMapPdf(res, c);
    } catch (err) { next(err); }
  });
  registerShiftCrud(app, deps);
  registerVoucherRoutes(app, deps);
}
