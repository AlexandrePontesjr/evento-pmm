import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { resolveCampaignModules, type Campaign, type CampaignModules, type CampaignParticipant } from "@shared/campaignSchema";
import { computeNpsSummary } from "./modular/postEventRoutes";

export interface DynamicReportSummary {
  slug: string;
  name: string;
  activeModules: string[];
  includedSections: string[];
  totalParticipants: number;
  preRegistered: number;
  checkedIn: number;
  pendingCheckin: number;
  withAllergy?: number;
  withDietaryRestriction?: number;
  withCompanion?: number;
  lbiCount?: number;
  totalDraws?: number;
  luckyNumbersCount?: number;
  sessionsCount?: number;
  certificatesCount?: number;
  npsAverage?: number;
  npsTotal?: number;
  shirtSizes?: Array<{ size: string; count: number }>;
  shirtFits?: Array<{ fit: string; count: number }>;
}

function listIncludedSections(m: CampaignModules): string[] {
  const list = ["Resumo", "Participantes"];
  if (m.kits.enabled) list.push("Blusas");
  if (m.buffet.enabled) list.push("Buffet e Alergias");
  if (m.convidados.enabled) list.push("Convidados");
  if (m.acessibilidade.enabled) list.push("Acessibilidade LBI");
  if (m.sorteio.enabled) list.push("Sorteios");
  if (m.programacao.enabled) list.push("Programacao");
  if (m.certificados.enabled) list.push("Certificados");
  if (m.nps.enabled) list.push("NPS");
  return list;
}

export function buildDynamicReportSummary(campaign: Campaign): DynamicReportSummary {
  const m = resolveCampaignModules(campaign);
  const parts = campaign.participants;
  const checkedIn = parts.filter((p) => p.checkedIn).length;
  const sizeCounts = new Map<string, number>();
  const fitCounts = new Map<string, number>();
  if (m.kits.enabled) {
    for (const p of parts) {
      sizeCounts.set(p.tamanhoBlusa ?? "NAO_INFORMADO", (sizeCounts.get(p.tamanhoBlusa ?? "NAO_INFORMADO") ?? 0) + 1);
      fitCounts.set(p.modelagemBlusa ?? "NAO_INFORMADO", (fitCounts.get(p.modelagemBlusa ?? "NAO_INFORMADO") ?? 0) + 1);
    }
  }
  const nps = m.nps.enabled ? computeNpsSummary(campaign.npsResponses ?? []) : null;
  return {
    slug: campaign.slug,
    name: campaign.name,
    activeModules: Object.entries(m).filter(([, v]) => v.enabled).map(([k]) => k),
    includedSections: listIncludedSections(m),
    totalParticipants: parts.length,
    preRegistered: parts.filter((p) => p.preFormularioEm || p.origemCadastro === "pre_formulario").length,
    checkedIn,
    pendingCheckin: Math.max(0, parts.length - checkedIn),
    ...(m.kits.enabled ? {
      shirtSizes: Array.from(sizeCounts.entries()).map(([size, count]) => ({ size, count })),
      shirtFits: Array.from(fitCounts.entries()).map(([fit, count]) => ({ fit, count })),
    } : {}),
    ...(m.buffet.enabled ? {
      withAllergy: parts.filter((p) => p.possuiAlergia).length,
      withDietaryRestriction: parts.filter((p) => p.restricaoAlimentar?.trim()).length,
    } : {}),
    ...(m.convidados.enabled ? { withCompanion: parts.filter((p) => p.possuiAcompanhante || (p.acompanhantes?.length ?? 0) > 0).length } : {}),
    ...(m.acessibilidade.enabled ? { lbiCount: parts.filter((p) => (p.acessibilidade?.items?.length ?? 0) > 0).length } : {}),
    ...(m.sorteio.enabled ? { totalDraws: campaign.draws.length, luckyNumbersCount: campaign.luckyNumbers?.length ?? 0 } : {}),
    ...(m.programacao.enabled ? { sessionsCount: campaign.sessions?.length ?? 0 } : {}),
    ...(m.certificados.enabled ? { certificatesCount: campaign.certificates?.length ?? 0 } : {}),
    ...(nps ? { npsAverage: nps.average, npsTotal: nps.total } : {}),
  };
}

function buildParticipantColumns(m: CampaignModules) {
  const cols = [
    { header: "Nº", key: "numero", width: 8 },
    { header: "Nome", key: "nome", width: 32 },
    { header: "Setor", key: "setor", width: 24 },
    { header: "Check-in", key: "checkin", width: 10 },
  ];
  if (m.kits.enabled) cols.push({ header: "Blusa", key: "blusa", width: 12 }, { header: "Modelagem", key: "modelagem", width: 14 });
  if (m.buffet.enabled) cols.push({ header: "Alergia", key: "alergia", width: 24 }, { header: "Restrição", key: "restricao", width: 24 });
  if (m.convidados.enabled) cols.push({ header: "Acompanhante", key: "acomp", width: 22 });
  if (m.acessibilidade.enabled) cols.push({ header: "LBI", key: "lbi", width: 24 });
  if (m.sorteio.enabled) cols.push({ header: "Nº da Sorte", key: "lucky", width: 14 });
  return cols;
}

function mapRow(p: CampaignParticipant) {
  return {
    numero: p.numero, nome: p.nome, setor: p.setor ?? "", checkin: p.checkedIn ? "SIM" : "NÃO",
    blusa: p.tamanhoBlusa ?? "", modelagem: p.modelagemBlusa ?? "",
    alergia: p.possuiAlergia ? (p.alergiaIntolerancia || "SIM") : "", restricao: p.restricaoAlimentar ?? "",
    acomp: p.acompanhantes?.map((a) => a.nome).join(", ") || p.nomeAcompanhante || "",
    lbi: p.acessibilidade?.items?.join(", ") ?? "", lucky: p.numeroSorte ?? "",
  };
}

function addModularSheets(wb: ExcelJS.Workbook, c: Campaign, s: DynamicReportSummary, m: CampaignModules) {
  if (m.kits.enabled) {
    const ws = wb.addWorksheet("Blusas");
    ws.addRow(["Tamanho", "Quantidade"]);
    for (const row of s.shirtSizes ?? []) ws.addRow([row.size, row.count]);
  }
  if (m.buffet.enabled) {
    const ws = wb.addWorksheet("Buffet e Alergias");
    ws.addRow(["Nº", "Nome", "Alergia", "Restrição"]);
    for (const p of c.participants.filter((x) => x.possuiAlergia || x.restricaoAlimentar?.trim())) {
      ws.addRow([p.numero, p.nome, p.alergiaIntolerancia ?? "", p.restricaoAlimentar ?? ""]);
    }
  }
  if (m.convidados.enabled) {
    const ws = wb.addWorksheet("Convidados");
    ws.addRow(["Titular", "Acompanhante", "Categoria"]);
    for (const p of c.participants) for (const a of p.acompanhantes ?? []) ws.addRow([p.nome, a.nome, a.categoria]);
  }
  if (m.acessibilidade.enabled) {
    const ws = wb.addWorksheet("Acessibilidade LBI");
    ws.addRow(["Nº", "Nome", "Demandas"]);
    for (const p of c.participants.filter((x) => (x.acessibilidade?.items?.length ?? 0) > 0)) ws.addRow([p.numero, p.nome, p.acessibilidade!.items.join(", ")]);
  }
  if (m.sorteio.enabled) {
    const ws = wb.addWorksheet("Sorteios");
    ws.addRow(["Prêmio", "Nº", "Ganhador", "Nº da Sorte", "Status"]);
    for (const d of c.draws) ws.addRow([d.prizeTitle ?? "Brinde", d.participantNumero, d.participantNome, d.participantLuckyNumber ?? "", d.status]);
  }
  if (m.programacao.enabled) {
    const ws = wb.addWorksheet("Programacao");
    ws.addRow(["Título", "Sala", "Horário", "Presentes", "Espera"]);
    for (const ses of c.sessions ?? []) ws.addRow([ses.title, ses.room, ses.timeLabel, ses.attendees.length, ses.waitlist.length]);
  }
  if (m.certificados.enabled) {
    const ws = wb.addWorksheet("Certificados");
    ws.addRow(["Código", "Participante", "Carga (h)", "Freq. (%)"]);
    for (const crt of c.certificates ?? []) ws.addRow([crt.code, crt.participantNome, crt.workloadHours, crt.attendancePercent]);
  }
  if (m.nps.enabled) {
    const ws = wb.addWorksheet("NPS");
    ws.addRow(["Nota", "Comentário", "Data"]);
    for (const r of c.npsResponses ?? []) ws.addRow([r.score, r.comment ?? "", r.createdAt]);
  }
}

export async function buildDynamicExcelBuffer(campaign: Campaign, summary: DynamicReportSummary): Promise<Buffer> {
  const m = resolveCampaignModules(campaign);
  const wb = new ExcelJS.Workbook();
  wb.creator = "evento-pmm";
  const wsResumo = wb.addWorksheet("Resumo");
  wsResumo.addRow(["Indicador", "Valor"]);
  wsResumo.addRow(["Evento", summary.name]);
  wsResumo.addRow(["Total Participantes", summary.totalParticipants]);
  wsResumo.addRow(["Check-ins", summary.checkedIn]);
  wsResumo.addRow(["Pendentes", summary.pendingCheckin]);
  const wsPart = wb.addWorksheet("Participantes");
  wsPart.columns = buildParticipantColumns(m);
  for (const p of campaign.participants) wsPart.addRow(mapRow(p));
  addModularSheets(wb, campaign, summary, m);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function renderDynamicReportPdf(doc: PDFKit.PDFDocument, campaign: Campaign, s: DynamicReportSummary) {
  const m = resolveCampaignModules(campaign);
  doc.fontSize(17).font("Helvetica-Bold").text(`Relatório do Evento — ${s.name}`);
  doc.fontSize(9.5).font("Helvetica").fillColor("#555").text(`Seções ativas: ${s.includedSections.join(", ")}`);
  doc.moveDown(1).fillColor("#111").fontSize(12).font("Helvetica-Bold").text("Resumo");
  doc.fontSize(10).font("Helvetica").text(`Participantes: ${s.totalParticipants} | Check-ins: ${s.checkedIn} | Pendentes: ${s.pendingCheckin}`);
  if (m.kits.enabled) {
    doc.moveDown(0.8).fontSize(12).font("Helvetica-Bold").text("Grade de Blusas");
    doc.fontSize(10).font("Helvetica");
    for (const row of s.shirtSizes ?? []) doc.text(`• ${row.size}: ${row.count}`);
  }
  if (m.buffet.enabled) doc.moveDown(0.8).fontSize(11).text(`Buffet — Alergias: ${s.withAllergy ?? 0} | Restrições: ${s.withDietaryRestriction ?? 0}`);
  if (m.convidados.enabled) doc.moveDown(0.5).fontSize(11).text(`Convidados — Com acompanhante: ${s.withCompanion ?? 0}`);
  if (m.acessibilidade.enabled) doc.moveDown(0.5).fontSize(11).text(`Acessibilidade (LBI) — Demandas: ${s.lbiCount ?? 0}`);
  if (m.sorteio.enabled) doc.moveDown(0.5).fontSize(11).text(`Sorteios realizados: ${s.totalDraws ?? 0} | Nºs da sorte: ${s.luckyNumbersCount ?? 0}`);
  if (m.certificados.enabled) doc.moveDown(0.5).fontSize(11).text(`Certificados emitidos: ${s.certificatesCount ?? 0}`);
  if (m.nps.enabled) doc.moveDown(0.5).fontSize(11).text(`NPS — Respostas: ${s.npsTotal ?? 0} | Média: ${s.npsAverage ?? 0}`);
}
