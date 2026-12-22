import PDFDocument from "pdfkit";
import type { Express, NextFunction, Request, Response } from "express";
import type { ICampaignStore } from "../storage/campaignStore";
import { requireRole, type AuthenticatedUser } from "../auth/oracleAuth";
import type { AuditLogger } from "../audit/auditLogger";
import {
  buildDynamicExcelBuffer,
  buildDynamicReportSummary,
  renderDynamicReportPdf,
} from "./reportsHelpers";

async function handleExportExcel(req: Request, res: Response, next: NextFunction, store: ICampaignStore, auditLogger: AuditLogger) {
  try {
    const campaign = await store.getCampaignBySlug(req.params.slug);
    if (!campaign) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
    const summary = buildDynamicReportSummary(campaign);
    const buffer = await buildDynamicExcelBuffer(campaign, summary);
    await auditLogger.log({
      eventSlug: campaign.slug,
      user: (req as Request & { authUser?: AuthenticatedUser }).authUser,
      action: "REPORT_EXPORT_EXCEL", entity: "EVENTO", entityId: campaign.slug, req,
    });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="relatorio-${campaign.slug}.xlsx"`);
    return res.send(buffer);
  } catch (err) {
    next(err);
  }
}

async function handleExportPdf(req: Request, res: Response, next: NextFunction, store: ICampaignStore, auditLogger: AuditLogger) {
  try {
    const campaign = await store.getCampaignBySlug(req.params.slug);
    if (!campaign) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
    const summary = buildDynamicReportSummary(campaign);
    await auditLogger.log({
      eventSlug: campaign.slug,
      user: (req as Request & { authUser?: AuthenticatedUser }).authUser,
      action: "REPORT_EXPORT_PDF", entity: "EVENTO", entityId: campaign.slug, req,
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="relatorio-${campaign.slug}.pdf"`);
    const doc = new PDFDocument({ size: "A4", margin: 42 });
    doc.pipe(res);
    renderDynamicReportPdf(doc, campaign, summary);
    doc.end();
  } catch (err) {
    next(err);
  }
}

export function registerReportRoutes(
  app: Express,
  store: ICampaignStore,
  auditLogger: AuditLogger,
  envResolver: () => Record<string, string | undefined> = () => process.env
): void {
  const guard = requireRole(["ADMIN", "OPERADOR", "AUDITOR"], envResolver);
  app.get("/api/campaigns/:slug/reports/summary", guard, async (req, res, next) => {
    try {
      const campaign = await store.getCampaignBySlug(req.params.slug);
      if (!campaign) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
      return res.json(buildDynamicReportSummary(campaign));
    } catch (err) {
      next(err);
    }
  });
  app.get("/api/campaigns/:slug/reports/excel", guard, (req, res, next) => handleExportExcel(req, res, next, store, auditLogger));
  app.get("/api/campaigns/:slug/reports/pdf", guard, (req, res, next) => handleExportPdf(req, res, next, store, auditLogger));
}
