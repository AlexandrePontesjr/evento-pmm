import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { Express, NextFunction, Request, Response } from "express";
import type { Campaign, CampaignParticipant } from "@shared/campaignSchema";
import type { ICampaignStore } from "../storage/campaignStore";
import { requireRole, type AuthenticatedUser } from "../auth/oracleAuth";
import type { AuditLogger } from "../audit/auditLogger";

export interface EventReportSummary {
  slug: string;
  name: string;
  totalParticipants: number;
  preRegistered: number;
  checkedIn: number;
  pendingCheckin: number;
  withAllergy: number;
  withDietaryRestriction: number;
  withCompanion: number;
  totalDraws: number;
  shirtSizes: Array<{ size: string; count: number }>;
  shirtFits: Array<{ fit: string; count: number }>;
}

function buildSummary(campaign: Campaign): EventReportSummary {
  const sizeCounts = new Map<string, number>();
  const fitCounts = new Map<string, number>();
  let preRegistered = 0;
  let checkedIn = 0;
  let withAllergy = 0;
  let withDietaryRestriction = 0;
  let withCompanion = 0;

  for (const p of campaign.participants) {
    if (p.preFormularioEm || p.origemCadastro === "pre_formulario") preRegistered += 1;
    if (p.checkedIn) checkedIn += 1;
    if (p.possuiAlergia) withAllergy += 1;
    if (p.restricaoAlimentar?.trim()) withDietaryRestriction += 1;
    if (p.possuiAcompanhante) withCompanion += 1;
    const sizeKey = p.tamanhoBlusa ?? "NAO_INFORMADO";
    sizeCounts.set(sizeKey, (sizeCounts.get(sizeKey) ?? 0) + 1);
    const fitKey = p.modelagemBlusa ?? "NAO_INFORMADO";
    fitCounts.set(fitKey, (fitCounts.get(fitKey) ?? 0) + 1);
  }

  return {
    slug: campaign.slug, name: campaign.name,
    totalParticipants: campaign.participants.length, preRegistered, checkedIn,
    pendingCheckin: Math.max(0, campaign.participants.length - checkedIn),
    withAllergy, withDietaryRestriction, withCompanion, totalDraws: campaign.draws.length,
    shirtSizes: Array.from(sizeCounts.entries()).map(([size, count]) => ({ size, count })),
    shirtFits: Array.from(fitCounts.entries()).map(([fit, count]) => ({ fit, count })),
  };
}

function mapParticipantRow(p: CampaignParticipant) {
  return {
    numero: p.numero, nome: p.nome, cpf: p.cpf ?? "", matricula: p.matricula ?? "",
    setor: p.setor ?? "", cargo: p.cargo ?? "", telefone: p.telefone ?? "", email: p.email ?? "",
    tamanhoBlusa: p.tamanhoBlusa ?? "NAO_INFORMADO", modelagemBlusa: p.modelagemBlusa ?? "NAO_INFORMADO",
    possuiAlergia: p.possuiAlergia ? "SIM" : "NÃO", alergiaIntolerancia: p.alergiaIntolerancia ?? "",
    restricaoAlimentar: p.restricaoAlimentar ?? "", possuiAcompanhante: p.possuiAcompanhante ? "SIM" : "NÃO",
    nomeAcompanhante: p.nomeAcompanhante ?? "", observacoes: p.observacoes ?? "",
    origem: p.origemCadastro, checkin: p.checkedIn ? "SIM" : "NÃO", checkedInAt: p.checkedInAt ?? "",
  };
}

function addSummaryAndShirtSheets(wb: ExcelJS.Workbook, summary: EventReportSummary): void {
  const wsResumo = wb.addWorksheet("Resumo");
  wsResumo.addRow(["Indicador", "Valor"]);
  wsResumo.addRow(["Evento", summary.name]);
  wsResumo.addRow(["Total de Participantes", summary.totalParticipants]);
  wsResumo.addRow(["Pré-formulários Enviados", summary.preRegistered]);
  wsResumo.addRow(["Check-in Realizados", summary.checkedIn]);
  wsResumo.addRow(["Pendentes de Check-in", summary.pendingCheckin]);
  wsResumo.addRow(["Com Alergia / Intolerância", summary.withAllergy]);
  wsResumo.addRow(["Com Restrição Alimentar", summary.withDietaryRestriction]);
  wsResumo.addRow(["Com Acompanhante", summary.withCompanion]);
  wsResumo.addRow(["Sorteios Realizados", summary.totalDraws]);
  wsResumo.columns = [{ width: 32 }, { width: 24 }];

  const wsBlusas = wb.addWorksheet("Blusas");
  wsBlusas.addRow(["Tamanho", "Quantidade"]);
  for (const s of summary.shirtSizes) wsBlusas.addRow([s.size, s.count]);
  wsBlusas.addRow([]);
  wsBlusas.addRow(["Modelagem", "Quantidade"]);
  for (const f of summary.shirtFits) wsBlusas.addRow([f.fit, f.count]);
  wsBlusas.columns = [{ width: 24 }, { width: 16 }];
}

function addDetailSheets(wb: ExcelJS.Workbook, campaign: Campaign): void {
  const wsPart = wb.addWorksheet("Participantes");
  wsPart.columns = [
    { header: "Nº", key: "numero", width: 8 }, { header: "Nome", key: "nome", width: 32 },
    { header: "CPF", key: "cpf", width: 16 }, { header: "Matrícula", key: "matricula", width: 14 },
    { header: "Setor", key: "setor", width: 26 }, { header: "Cargo", key: "cargo", width: 24 },
    { header: "Telefone", key: "telefone", width: 16 }, { header: "E-mail", key: "email", width: 28 },
    { header: "Blusa", key: "tamanhoBlusa", width: 14 }, { header: "Modelagem", key: "modelagemBlusa", width: 14 },
    { header: "Alergia?", key: "possuiAlergia", width: 10 }, { header: "Detalhe Alergia", key: "alergiaIntolerancia", width: 28 },
    { header: "Restrição Alimentar", key: "restricaoAlimentar", width: 28 }, { header: "Acompanhante?", key: "possuiAcompanhante", width: 14 },
    { header: "Nome Acompanhante", key: "nomeAcompanhante", width: 28 }, { header: "Observações", key: "observacoes", width: 30 },
    { header: "Origem", key: "origem", width: 16 }, { header: "Check-in", key: "checkin", width: 10 },
    { header: "Data Check-in", key: "checkedInAt", width: 22 },
  ];
  for (const p of campaign.participants) wsPart.addRow(mapParticipantRow(p));

  const wsAlergia = wb.addWorksheet("Alergias e Restricoes");
  wsAlergia.columns = [
    { header: "Nº", key: "numero", width: 8 }, { header: "Nome", key: "nome", width: 32 },
    { header: "Setor", key: "setor", width: 26 }, { header: "Alergia/Intolerância", key: "alergiaIntolerancia", width: 36 },
    { header: "Restrição Alimentar", key: "restricaoAlimentar", width: 36 },
  ];
  for (const p of campaign.participants.filter((x) => x.possuiAlergia || x.restricaoAlimentar?.trim())) {
    wsAlergia.addRow(mapParticipantRow(p));
  }

  const wsDraws = wb.addWorksheet("Sorteios");
  wsDraws.columns = [
    { header: "Data", key: "drawnAt", width: 22 }, { header: "Prêmio", key: "prizeTitle", width: 28 },
    { header: "Nº", key: "participantNumero", width: 8 }, { header: "Ganhador", key: "participantNome", width: 32 },
    { header: "Setor", key: "participantSetor", width: 24 }, { header: "Status", key: "status", width: 14 },
    { header: "Hash Auditoria", key: "auditHash", width: 28 },
  ];
  for (const d of campaign.draws) wsDraws.addRow(d);
}

async function handleExportExcel(
  req: Request, res: Response, next: NextFunction, store: ICampaignStore, auditLogger: AuditLogger
) {
  try {
    const campaign = await store.getCampaignBySlug(req.params.slug);
    if (!campaign) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
    const summary = buildSummary(campaign);
    const wb = new ExcelJS.Workbook();
    wb.creator = "evento-pmm";
    wb.created = new Date();
    addSummaryAndShirtSheets(wb, summary);
    addDetailSheets(wb, campaign);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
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

function renderReportPdf(doc: PDFKit.PDFDocument, campaign: Campaign, summary: EventReportSummary): void {
  doc.fontSize(18).font("Helvetica-Bold").text(`Relatório do Evento — ${summary.name}`);
  doc.fontSize(10).font("Helvetica").fillColor("#555555")
    .text(`Gerado em: ${new Date().toLocaleString("pt-BR")} | Slug: ${summary.slug}`);
  doc.moveDown(1).fillColor("#111111").fontSize(13).font("Helvetica-Bold").text("Resumo Geral");
  doc.fontSize(10).font("Helvetica");
  doc.text(`Total de participantes: ${summary.totalParticipants}`);
  doc.text(`Pré-formulários enviados: ${summary.preRegistered}`);
  doc.text(`Check-ins realizados: ${summary.checkedIn} (Pendentes: ${summary.pendingCheckin})`);
  doc.text(`Com alergia / intolerância: ${summary.withAllergy}`);
  doc.text(`Com restrição alimentar: ${summary.withDietaryRestriction}`);
  doc.text(`Com acompanhante: ${summary.withCompanion}`);
  doc.text(`Sorteios realizados: ${summary.totalDraws}`);
  doc.moveDown(1).fontSize(13).font("Helvetica-Bold").text("Grade de Blusas");
  doc.fontSize(10).font("Helvetica");
  for (const s of summary.shirtSizes) doc.text(`• ${s.size}: ${s.count}`);
  doc.moveDown(0.5);
  for (const f of summary.shirtFits) doc.text(`• Modelagem ${f.fit}: ${f.count}`);
  const healthList = campaign.participants.filter((p) => p.possuiAlergia || p.restricaoAlimentar?.trim());
  doc.moveDown(1).fontSize(13).font("Helvetica-Bold").text(`Alergias e Restrições Alimentares (${healthList.length})`);
  doc.fontSize(9.5).font("Helvetica");
  if (healthList.length === 0) doc.text("Nenhum registro informado.");
  for (const p of healthList) {
    const details = [
      p.possuiAlergia ? `Alergia: ${p.alergiaIntolerancia || "Sim"}` : "",
      p.restricaoAlimentar ? `Restrição: ${p.restricaoAlimentar}` : "",
    ].filter(Boolean).join(" | ");
    doc.text(`#${p.numero} ${p.nome} (${p.setor || "-"}) — ${details}`);
  }
  doc.moveDown(1).fontSize(13).font("Helvetica-Bold").text(`Sorteios Realizados (${campaign.draws.length})`);
  doc.fontSize(9.5).font("Helvetica");
  if (campaign.draws.length === 0) doc.text("Nenhum sorteio realizado ainda.");
  for (const d of campaign.draws) {
    doc.text(`• ${d.prizeTitle || "Brinde"} — #${d.participantNumero} ${d.participantNome} [${d.status}] (${d.auditHash.slice(0, 12)})`);
  }
}

async function handleExportPdf(
  req: Request, res: Response, next: NextFunction, store: ICampaignStore, auditLogger: AuditLogger
) {
  try {
    const campaign = await store.getCampaignBySlug(req.params.slug);
    if (!campaign) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
    const summary = buildSummary(campaign);
    await auditLogger.log({
      eventSlug: campaign.slug,
      user: (req as Request & { authUser?: AuthenticatedUser }).authUser,
      action: "REPORT_EXPORT_PDF", entity: "EVENTO", entityId: campaign.slug, req,
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="relatorio-${campaign.slug}.pdf"`);
    const doc = new PDFDocument({ size: "A4", margin: 42 });
    doc.pipe(res);
    renderReportPdf(doc, campaign, summary);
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
      return res.json(buildSummary(campaign));
    } catch (err) {
      next(err);
    }
  });
  app.get("/api/campaigns/:slug/reports/excel", guard, (req, res, next) =>
    handleExportExcel(req, res, next, store, auditLogger)
  );
  app.get("/api/campaigns/:slug/reports/pdf", guard, (req, res, next) =>
    handleExportPdf(req, res, next, store, auditLogger)
  );
}
