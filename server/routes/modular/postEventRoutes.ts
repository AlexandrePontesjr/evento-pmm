import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import type { Express, Response } from "express";
import { z } from "zod";
import { resolveCampaignModules, type Campaign, type CertificateRecord, type NpsResponse } from "@shared/campaignSchema";
import type { ICampaignStore } from "../../storage/campaignStore";
import type { CampaignWsHub } from "../../realtime/wsHub";
import type { AuditLogger } from "../../audit/auditLogger";
import { requireRole, type EnvResolver } from "../../auth/oracleAuth";
import { createFixedWindowRateLimiter } from "../../http/rateLimit";
import { assertModuleEnabled, logModularAudit } from "./moduleGuard";

type PostDeps = { store: ICampaignStore; wsHub?: CampaignWsHub; auditLogger?: AuditLogger; envResolver: EnvResolver };

const publicRateLimiter = createFixedWindowRateLimiter({ maxRequests: 120, windowMs: 60_000 });
const SubmitNpsSchema = z.object({ score: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional(), participantNumero: z.number().int().positive().optional() });

function buildCertCode(): string {
  const part = crypto.randomBytes(2).toString("hex").toUpperCase();
  const year = new Date().getFullYear();
  return `PMM-CERT-${part}-${year}`;
}

export function computeAttendancePercent(campaign: Campaign, participantNumero: number): number {
  const modules = resolveCampaignModules(campaign);
  const sessions = campaign.sessions ?? [];
  if (modules.programacao.enabled && sessions.length > 0) {
    const attended = sessions.filter((s) => s.attendees.includes(participantNumero)).length;
    return Math.round((attended / sessions.length) * 100);
  }
  const p = campaign.participants.find((x) => x.numero === participantNumero);
  return p?.checkedIn ? 100 : 0;
}

export function computeNpsSummary(list: NpsResponse[]) {
  const dist = [1, 2, 3, 4, 5].map((score) => ({ score, count: list.filter((r) => r.score === score).length }));
  const total = list.length;
  const average = total > 0 ? Number((list.reduce((s, r) => s + r.score, 0) / total).toFixed(2)) : 0;
  const promoters = list.filter((r) => r.score === 5).length;
  const detractors = list.filter((r) => r.score <= 2).length;
  const npsScore = total > 0 ? Math.round(((promoters - detractors) / total) * 100) : 0;
  const recentComments = list.filter((r) => r.comment).slice(-10).reverse().map((r) => ({ score: r.score, comment: r.comment, createdAt: r.createdAt }));
  return { total, average, npsScore, distribution: dist, recentComments };
}

async function streamCertificatePdf(res: Response, campaign: Campaign, cert: CertificateRecord) {
  const qrPng = await QRCode.toBuffer(`/certificado/validar/${cert.code}`, { width: 120, margin: 1 });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="certificado-${cert.code}.pdf"`);
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 56 });
  doc.pipe(res);
  doc.rect(24, 24, doc.page.width - 48, doc.page.height - 48).lineWidth(3).stroke("#C7A46C");
  doc.fontSize(12).font("Helvetica-Bold").fillColor("#7A6E58").text("PREFEITURA DE MANAUS · SECRETARIA MUNICIPAL DE ADMINISTRAÇÃO (SEMAD)", { align: "center" });
  doc.moveDown(1.5).fontSize(30).font("Helvetica-Bold").fillColor("#0F2933").text("CERTIFICADO DE PARTICIPAÇÃO", { align: "center" });
  doc.moveDown(1).fontSize(14).font("Helvetica").fillColor("#334155").text("Certificamos que", { align: "center" });
  doc.moveDown(0.5).fontSize(26).font("Helvetica-Bold").fillColor("#0D6E6E").text(cert.participantNome, { align: "center" });
  doc.moveDown(0.8).fontSize(13).font("Helvetica").fillColor("#334155").text(
    `participou do evento "${campaign.name}", com carga horária de ${cert.workloadHours}h e frequência de ${cert.attendancePercent}%.`,
    { align: "center" }
  );
  doc.moveDown(2).image(qrPng, doc.page.width / 2 - 48, doc.y, { width: 96 });
  doc.moveDown(6).fontSize(10).font("Courier").fillColor("#64748B").text(`Código de autenticidade: ${cert.code}`, { align: "center" });
  doc.end();
}

function registerCertificateAdminRoutes(app: Express, deps: PostDeps) {
  const viewer = requireRole(["ADMIN", "OPERADOR", "AUDITOR"], deps.envResolver);
  const op = requireRole(["ADMIN", "OPERADOR"], deps.envResolver);
  app.get("/api/campaigns/:slug/certificates", viewer, async (req, res, next) => {
    try {
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      if (!c) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(c, "certificados", res)) return;
      const minPct = resolveCampaignModules(c).certificados.minAttendancePercent;
      const eligible = c.participants.filter((p) => computeAttendancePercent(c, p.numero) >= minPct);
      return res.json({ certificates: c.certificates ?? [], eligibleCount: eligible.length, minAttendancePercent: minPct });
    } catch (err) { next(err); }
  });
  app.post("/api/campaigns/:slug/certificates/issue", op, async (req, res, next) => {
    try {
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "certificados", res)) return;
      const cfg = resolveCampaignModules(existing).certificados;
      const created: CertificateRecord[] = [];
      const updated = await deps.store.updateCampaign(existing.slug, (c) => {
        const current = [...(c.certificates ?? [])];
        const issuedSet = new Set(current.map((x) => x.participantNumero));
        for (const p of c.participants) {
          if (issuedSet.has(p.numero)) continue;
          const pct = computeAttendancePercent(c, p.numero);
          if (pct < cfg.minAttendancePercent) continue;
          const rec: CertificateRecord = { id: `crt-${crypto.randomUUID().slice(0, 8)}`, code: buildCertCode(), participantNumero: p.numero, participantNome: p.nome, workloadHours: cfg.workloadHours, attendancePercent: pct, issuedAt: new Date().toISOString() };
          current.push(rec);
          created.push(rec);
        }
        return { ...c, certificates: current };
      });
      await logModularAudit({ auditLogger: deps.auditLogger, campaignSlug: existing.slug, req, action: "CERTIFICATES_ISSUED", entity: "CERTIFICADO", after: { count: created.length } });
      deps.wsHub?.broadcastCampaignUpdated(updated!);
      return res.status(201).json({ issuedCount: created.length, created, campaign: updated });
    } catch (err) { next(err); }
  });
}

function registerCertificatePublicRoutes(app: Express, deps: PostDeps) {
  app.get("/api/campaigns/:slug/certificates/:code/pdf", async (req, res, next) => {
    try {
      if (publicRateLimiter.consume(String(req.ip || "unknown")).limited) return res.status(429).json({ error: { code: "RATE_LIMITED", message: "Aguarde." } });
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      const cert = c?.certificates?.find((x) => x.code.toUpperCase() === req.params.code.toUpperCase());
      if (!c || !cert) return res.status(404).json({ error: { code: "CERT_NOT_FOUND", message: "Certificado não encontrado." } });
      return await streamCertificatePdf(res, c, cert);
    } catch (err) { next(err); }
  });
  app.get("/api/certificates/validate/:code", async (req, res, next) => {
    try {
      if (publicRateLimiter.consume(String(req.ip || "unknown")).limited) return res.status(429).json({ error: { code: "RATE_LIMITED", message: "Aguarde." } });
      const code = req.params.code.trim().toUpperCase();
      const summaries = await deps.store.listCampaigns();
      for (const sum of summaries) {
        const c = await deps.store.getCampaignBySlug(sum.slug);
        const cert = c?.certificates?.find((x) => x.code.toUpperCase() === code);
        if (c && cert) {
          return res.json({ valid: true, code: cert.code, eventName: c.name, participantNome: cert.participantNome, workloadHours: cert.workloadHours, attendancePercent: cert.attendancePercent, issuedAt: cert.issuedAt });
        }
      }
      return res.status(404).json({ valid: false, error: { code: "CERT_NOT_FOUND", message: "Código inválido ou não encontrado." } });
    } catch (err) { next(err); }
  });
}

function registerNpsRoutes(app: Express, deps: PostDeps) {
  app.post("/api/campaigns/:slug/nps", async (req, res, next) => {
    try {
      if (publicRateLimiter.consume(String(req.ip || "unknown")).limited) return res.status(429).json({ error: { code: "RATE_LIMITED", message: "Aguarde." } });
      const parsed = SubmitNpsSchema.safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_NPS", message: "Nota deve ser de 1 a 5." } });
      const existing = await deps.store.getCampaignBySlug(req.params.slug);
      if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(existing, "nps", res)) return;
      const entry: NpsResponse = { id: `nps-${crypto.randomUUID().slice(0, 8)}`, ...parsed.data, createdAt: new Date().toISOString() };
      const updated = await deps.store.updateCampaign(existing.slug, (c) => ({ ...c, npsResponses: [...(c.npsResponses ?? []), entry] }));
      return res.status(201).json({ ok: true, summary: computeNpsSummary(updated!.npsResponses ?? []) });
    } catch (err) { next(err); }
  });
  app.get("/api/campaigns/:slug/nps/summary", requireRole(["ADMIN", "OPERADOR", "AUDITOR"], deps.envResolver), async (req, res, next) => {
    try {
      const c = await deps.store.getCampaignBySlug(req.params.slug);
      if (!c) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      if (!assertModuleEnabled(c, "nps", res)) return;
      return res.json(computeNpsSummary(c.npsResponses ?? []));
    } catch (err) { next(err); }
  });
}

export function registerPostEventRoutes(app: Express, deps: PostDeps): void {
  registerCertificateAdminRoutes(app, deps);
  registerCertificatePublicRoutes(app, deps);
  registerNpsRoutes(app, deps);
}
