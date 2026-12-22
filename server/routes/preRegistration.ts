import type { Express, NextFunction, Request, Response } from "express";
import { z } from "zod";
import { ShirtFitSchema, ShirtSizeSchema, type CampaignParticipant } from "@shared/campaignSchema";
import type { ICampaignStore } from "../storage/campaignStore";
import type { CampaignWsHub } from "../realtime/wsHub";
import { withOracleConnection } from "../db/oraclePool";
import {
  isNumericSearchTerm,
  oracleImportacaoLogRepo,
  type IImportacaoLogRepo,
  type ImportacaoLogRecord,
} from "../db/importacaoLogRepo";
import { GeoPayloadSchema, type AuditLogger } from "../audit/auditLogger";
import { createFixedWindowRateLimiter } from "../http/rateLimit";

function onlyDigits(raw?: string | null): string {
  return String(raw ?? "").replace(/\D/g, "");
}

function maskCpf(cpf?: string | null): string {
  const digits = onlyDigits(cpf);
  if (digits.length !== 11) return "";
  return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
}

const PreRegisterBodySchema = z.object({
  cpf: z.string().trim().max(18).optional().or(z.literal("")),
  nome: z.string().trim().min(2, "Informe seu nome completo.").max(160),
  matricula: z.string().trim().max(30).optional(),
  setor: z.string().trim().max(160).optional(),
  cargo: z.string().trim().max(160).optional(),
  email: z.string().trim().email("E-mail inválido.").max(160).optional().or(z.literal("")),
  telefone: z.string().trim().max(30).optional(),
  tamanhoBlusa: ShirtSizeSchema,
  modelagemBlusa: ShirtFitSchema.default("UNISSEX"),
  possuiAlergia: z.boolean().default(false),
  alergiaIntolerancia: z.string().trim().max(500).optional(),
  restricaoAlimentar: z.string().trim().max(500).optional(),
  possuiAcompanhante: z.boolean().default(false),
  nomeAcompanhante: z.string().trim().max(160).optional(),
  observacoes: z.string().trim().max(600).optional(),
  consentimentoLgpd: z.boolean().refine((v) => v === true, {
    message: "É necessário aceitar o termo de uso dos dados (LGPD).",
  }),
  idImportacaoLog: z.number().int().positive().optional(),
  geo: GeoPayloadSchema.optional(),
});

type PreRegisterData = z.infer<typeof PreRegisterBodySchema>;

const lookupLimiter = createFixedWindowRateLimiter({ maxRequests: 120, windowMs: 60_000 });
const preRegLimiter = createFixedWindowRateLimiter({ maxRequests: 120, windowMs: 60_000 });

function checkRateLimit(req: Request, res: Response, limiter: typeof lookupLimiter, message: string): boolean {
  const ip = String(req.ip || req.socket.remoteAddress || "unknown");
  const limited = limiter.consume(ip);
  if (!limited.limited) return true;
  res.setHeader("Retry-After", String(limited.retryAfterSec));
  res.status(429).json({ error: { code: "RATE_LIMITED", message } });
  return false;
}

function buildExistingByCpfMap(participants: CampaignParticipant[]): Map<string, CampaignParticipant> {
  const map = new Map<string, CampaignParticipant>();
  for (const p of participants) {
    const digits = onlyDigits(p.cpf);
    if (digits.length === 11) map.set(digits, p);
  }
  return map;
}

function toPublicLookupItem(rec: ImportacaoLogRecord, existingByCpf: Map<string, CampaignParticipant>) {
  const digits = onlyDigits(rec.cpf);
  return {
    idImportacaoLog: rec.idImportacaoLog,
    nome: rec.nome,
    telefone: rec.telefone,
    setor: rec.setor,
    cpfMasked: maskCpf(rec.cpf),
    alreadyRegistered: existingByCpf.has(digits),
  };
}

function toExistingSummary(p: CampaignParticipant) {
  return {
    numero: p.numero,
    nome: p.nome,
    telefone: p.telefone,
    tamanhoBlusa: p.tamanhoBlusa,
    modelagemBlusa: p.modelagemBlusa,
    possuiAlergia: p.possuiAlergia,
    alergiaIntolerancia: p.alergiaIntolerancia,
    restricaoAlimentar: p.restricaoAlimentar,
    possuiAcompanhante: p.possuiAcompanhante,
    nomeAcompanhante: p.nomeAcompanhante,
    preFormularioEm: p.preFormularioEm,
    checkedIn: p.checkedIn,
  };
}

async function handleLookup(
  req: Request,
  res: Response,
  next: NextFunction,
  store: ICampaignStore,
  repo: IImportacaoLogRepo,
  envResolver: () => Record<string, string | undefined>
) {
  try {
    if (!checkRateLimit(req, res, lookupLimiter, "Muitas consultas. Aguarde alguns segundos.")) return;
    const q = String(req.query.q ?? "").trim();
    if (q.length < 3 || q.length > 80) {
      return res.status(400).json({
        error: { code: "INVALID_LOOKUP_QUERY", message: "Informe ao menos 3 caracteres (CPF ou nome) para buscar." },
      });
    }
    const campaign = await store.getCampaignBySlug(req.params.slug);
    if (!campaign) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
    }
    const existingByCpf = buildExistingByCpfMap(campaign.participants);
    const digits = onlyDigits(q);
    if (isNumericSearchTerm(q) && digits.length === 11) {
      const already = existingByCpf.get(digits);
      const fromImportLog = await repo.lookupByCpf(digits, envResolver()).catch(() => null);
      return res.json({
        mode: "cpf",
        oracleAvailable: true,
        items: fromImportLog ? [toPublicLookupItem(fromImportLog, existingByCpf)] : [],
        alreadyRegistered: Boolean(already),
        existingParticipant: already ? toExistingSummary(already) : null,
      });
    }
    const records = await repo
      .search({ q, onlyActive: true, limit: 10, searchScope: "cpf_or_name" }, envResolver())
      .catch(() => null);
    if (records === null) {
      return res.json({ mode: "search", oracleAvailable: false, items: [] });
    }
    return res.json({
      mode: "search",
      oracleAvailable: true,
      items: records.map((r) => toPublicLookupItem(r, existingByCpf)),
    });
  } catch (err) {
    next(err);
  }
}

async function handleLookupCpf(
  req: Request,
  res: Response,
  next: NextFunction,
  store: ICampaignStore,
  repo: IImportacaoLogRepo,
  envResolver: () => Record<string, string | undefined>
) {
  try {
    if (!checkRateLimit(req, res, lookupLimiter, "Muitas consultas. Aguarde alguns segundos.")) return;
    const cpfDigits = onlyDigits(String(req.query.cpf ?? ""));
    if (cpfDigits.length !== 11) {
      return res.status(400).json({ error: { code: "INVALID_CPF", message: "Informe os 11 dígitos do CPF." } });
    }
    const campaign = await store.getCampaignBySlug(req.params.slug);
    if (!campaign) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
    }
    const alreadyRegistered = campaign.participants.find((p) => p.cpf && onlyDigits(p.cpf) === cpfDigits);
    const fromImportLog = await repo.lookupByCpf(cpfDigits, envResolver()).catch(() => null);
    return res.json({
      cpf: cpfDigits,
      foundInImportLog: Boolean(fromImportLog),
      alreadyRegistered: Boolean(alreadyRegistered),
      prefill: fromImportLog
        ? {
            idImportacaoLog: fromImportLog.idImportacaoLog,
            nome: fromImportLog.nome,
            matricula: fromImportLog.matricula,
            setor: fromImportLog.setor,
            cargo: fromImportLog.cargo,
            telefone: fromImportLog.telefone,
            situacao: fromImportLog.situacao,
          }
        : null,
      existingParticipant: alreadyRegistered
        ? {
            numero: alreadyRegistered.numero,
            nome: alreadyRegistered.nome,
            preFormularioEm: alreadyRegistered.preFormularioEm,
            checkedIn: alreadyRegistered.checkedIn,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
}

function buildPreRegisteredParticipant(
  data: PreRegisterData,
  resolvedCpf: string,
  numero: number,
  nowIso: string,
  prev?: CampaignParticipant
): CampaignParticipant {
  return {
    ...(prev ?? { peso: 1, checkedIn: false }),
    numero,
    nome: data.nome,
    cpf: resolvedCpf || prev?.cpf || undefined,
    matricula: data.matricula || prev?.matricula,
    setor: data.setor || prev?.setor,
    cargo: data.cargo || prev?.cargo,
    email: data.email || prev?.email,
    telefone: data.telefone || prev?.telefone,
    tamanhoBlusa: data.tamanhoBlusa,
    modelagemBlusa: data.modelagemBlusa,
    possuiAlergia: data.possuiAlergia,
    alergiaIntolerancia: data.possuiAlergia ? data.alergiaIntolerancia?.trim() : undefined,
    restricaoAlimentar: data.restricaoAlimentar?.trim() || undefined,
    possuiAcompanhante: data.possuiAcompanhante,
    nomeAcompanhante: data.possuiAcompanhante ? data.nomeAcompanhante?.trim() : undefined,
    observacoes: data.observacoes?.trim() || undefined,
    origemCadastro: "pre_formulario",
    consentimentoLgpd: true,
    consentimentoLgpdAt: prev?.consentimentoLgpdAt ?? nowIso,
    preFormularioEm: nowIso,
  };
}

function findExistingParticipantIndex(
  participants: CampaignParticipant[],
  resolvedCpf: string,
  nome: string
): number {
  if (resolvedCpf.length === 11) {
    return participants.findIndex((p) => p.cpf && onlyDigits(p.cpf) === resolvedCpf);
  }
  const normalizedName = nome.trim().toLowerCase();
  return participants.findIndex(
    (p) => p.origemCadastro === "pre_formulario" && !p.cpf && p.nome.trim().toLowerCase() === normalizedName
  );
}

function applyPreRegisterToList(
  participants: CampaignParticipant[],
  data: PreRegisterData,
  resolvedCpf: string,
  nowIso: string
): { nextParticipants: CampaignParticipant[]; saved: CampaignParticipant; isUpdate: boolean } {
  const nextParticipants = [...participants];
  const idx = findExistingParticipantIndex(nextParticipants, resolvedCpf, data.nome);
  if (idx >= 0) {
    const prev = nextParticipants[idx];
    const saved = buildPreRegisteredParticipant(data, resolvedCpf, prev.numero, nowIso, prev);
    nextParticipants[idx] = saved;
    return { nextParticipants, saved, isUpdate: true };
  }
  const nextNumero = nextParticipants.reduce((max, p) => Math.max(max, p.numero), 0) + 1;
  const saved = buildPreRegisteredParticipant(data, resolvedCpf, nextNumero, nowIso);
  nextParticipants.push(saved);
  return { nextParticipants, saved, isUpdate: false };
}

const MERGE_PARTICIPANT_SQL = `
MERGE INTO __SCHEMA__.EVT_PARTICIPANTE dest
USING (SELECT :idEvento AS ID_EVENTO, :cpf AS TX_CPF FROM DUAL) src
ON (dest.ID_EVENTO = src.ID_EVENTO AND dest.TX_CPF = src.TX_CPF)
WHEN MATCHED THEN
  UPDATE SET
    TX_NOME = :nome, TX_MATRICULA = :matricula, TX_SETOR = :setor, TX_CARGO = :cargo,
    TX_EMAIL = :email, TX_TELEFONE = :telefone, TX_TAMANHO_BLUSA = :tamanhoBlusa,
    TX_MODELAGEM_BLUSA = :modelagemBlusa, FL_POSSUI_ALERGIA = :possuiAlergia,
    TX_ALERGIA_DETALHE = :alergia, TX_RESTRICAO_ALIMENTAR = :restricao,
    FL_POSSUI_ACOMPANHANTE = :possuiAcomp, TX_NOME_ACOMPANHANTE = :nomeAcomp,
    TX_OBSERVACOES = :obs, CS_ORIGEM_CADASTRO = 'pre_formulario',
    FL_CONSENTIMENTO_LGPD = 1, DT_PRE_FORMULARIO = SYSTIMESTAMP, DT_ATUALIZACAO = SYSTIMESTAMP
WHEN NOT MATCHED THEN
  INSERT (
    ID_EVENTO, NR_PARTICIPANTE, TX_NOME, TX_CPF, TX_MATRICULA,
    TX_SETOR, TX_CARGO, TX_EMAIL, TX_TELEFONE,
    TX_TAMANHO_BLUSA, TX_MODELAGEM_BLUSA,
    FL_POSSUI_ALERGIA, TX_ALERGIA_DETALHE, TX_RESTRICAO_ALIMENTAR,
    FL_POSSUI_ACOMPANHANTE, TX_NOME_ACOMPANHANTE, TX_OBSERVACOES,
    CS_ORIGEM_CADASTRO, ID_IMPORTACAO_LOG,
    FL_CONSENTIMENTO_LGPD, DT_CONSENTIMENTO_LGPD, DT_PRE_FORMULARIO
  ) VALUES (
    :idEvento, :numero, :nome, :cpf, :matricula,
    :setor, :cargo, :email, :telefone,
    :tamanhoBlusa, :modelagemBlusa,
    :possuiAlergia, :alergia, :restricao,
    :possuiAcomp, :nomeAcomp, :obs,
    'pre_formulario', :idImportacaoLog,
    1, SYSTIMESTAMP, SYSTIMESTAMP
  )`.trim();

async function mirrorParticipantToOracle(
  slug: string,
  p: CampaignParticipant,
  cpfDigits: string,
  idImportacaoLog: number | undefined,
  env: Record<string, string | undefined>
): Promise<void> {
  await withOracleConnection(async (conn, c) => {
    const evtRes = await conn.execute<{ ID_EVENTO: number }>(
      `SELECT ID_EVENTO FROM ${c.appSchema}.EVT_EVENTO WHERE TX_SLUG = :slug`,
      { slug }
    );
    const idEvento = evtRes.rows?.[0]?.ID_EVENTO;
    if (!idEvento) return;
    await conn.execute(
      MERGE_PARTICIPANT_SQL.replace("__SCHEMA__", c.appSchema),
      {
        idEvento, numero: p.numero, nome: p.nome, cpf: cpfDigits || null,
        matricula: p.matricula ?? null, setor: p.setor ?? null, cargo: p.cargo ?? null,
        email: p.email ?? null, telefone: p.telefone ?? null,
        tamanhoBlusa: p.tamanhoBlusa ?? null, modelagemBlusa: p.modelagemBlusa ?? null,
        possuiAlergia: p.possuiAlergia ? 1 : 0, alergia: p.alergiaIntolerancia ?? null,
        restricao: p.restricaoAlimentar ?? null, possuiAcomp: p.possuiAcompanhante ? 1 : 0,
        nomeAcomp: p.nomeAcompanhante ?? null, obs: p.observacoes ?? null,
        idImportacaoLog: idImportacaoLog ?? null,
      },
      { autoCommit: true }
    );
  }, env).catch(() => undefined);
}

function validatePreRegisterInput(req: Request, res: Response): { data: PreRegisterData; cpfDigits: string } | null {
  if (!checkRateLimit(req, res, preRegLimiter, "Muitos envios. Aguarde alguns segundos.")) return null;
  const parsed = PreRegisterBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: { code: "INVALID_PRE_REGISTRATION", message: parsed.error.issues[0]?.message ?? "Dados do pré-formulário inválidos." },
    });
    return null;
  }
  const rawCpf = parsed.data.cpf?.trim() ?? "";
  const cpfDigits = rawCpf ? onlyDigits(rawCpf) : "";
  if (rawCpf && cpfDigits.length !== 11) {
    res.status(400).json({ error: { code: "INVALID_CPF", message: "CPF deve conter 11 dígitos." } });
    return null;
  }
  if (parsed.data.possuiAlergia && !parsed.data.alergiaIntolerancia?.trim()) {
    res.status(400).json({ error: { code: "ALLERGY_DETAILS_REQUIRED", message: "Descreva qual é a alergia ou intolerância." } });
    return null;
  }
  return { data: parsed.data, cpfDigits };
}

async function enrichFromImportLog(
  data: PreRegisterData,
  cpfDigits: string,
  repo: IImportacaoLogRepo,
  env: Record<string, string | undefined>
): Promise<{ resolvedCpf: string; enrichedData: PreRegisterData }> {
  if (!data.idImportacaoLog) {
    return { resolvedCpf: cpfDigits, enrichedData: data };
  }
  const rows = await repo.findByIds([data.idImportacaoLog], env).catch(() => null);
  const importRec = rows?.[0];
  if (!importRec) {
    return { resolvedCpf: cpfDigits, enrichedData: data };
  }
  return {
    resolvedCpf: cpfDigits || onlyDigits(importRec.cpf),
    enrichedData: {
      ...data,
      matricula: data.matricula || importRec.matricula || undefined,
      setor: data.setor || importRec.setor || undefined,
      cargo: data.cargo || importRec.cargo || undefined,
    },
  };
}

async function auditAndRespondPreRegister(params: {
  req: Request;
  res: Response;
  auditLogger: AuditLogger;
  participant: CampaignParticipant;
  isUpdate: boolean;
  geo: PreRegisterData["geo"];
}) {
  const { req, res, auditLogger, participant: p, isUpdate, geo } = params;
  await auditLogger.log({
    eventSlug: req.params.slug,
    action: isUpdate ? "PRE_REGISTRATION_UPDATED" : "PRE_REGISTRATION_CREATED",
    entity: "PARTICIPANTE",
    entityId: String(p.numero),
    req,
    geo,
    after: {
      numero: p.numero,
      nome: p.nome,
      tamanhoBlusa: p.tamanhoBlusa,
      modelagemBlusa: p.modelagemBlusa,
      possuiAlergia: p.possuiAlergia,
      possuiAcompanhante: p.possuiAcompanhante,
    },
  });
  return res.status(isUpdate ? 200 : 201).json({
    ok: true,
    updated: isUpdate,
    participant: {
      numero: p.numero,
      nome: p.nome,
      setor: p.setor,
      tamanhoBlusa: p.tamanhoBlusa,
      modelagemBlusa: p.modelagemBlusa,
      possuiAcompanhante: p.possuiAcompanhante,
      preFormularioEm: p.preFormularioEm,
    },
  });
}

async function handlePreRegister(
  req: Request,
  res: Response,
  next: NextFunction,
  store: ICampaignStore,
  auditLogger: AuditLogger,
  wsHub: CampaignWsHub | undefined,
  envResolver: () => Record<string, string | undefined>,
  repo: IImportacaoLogRepo
) {
  try {
    const validated = validatePreRegisterInput(req, res);
    if (!validated) return;
    const env = envResolver();
    const { resolvedCpf, enrichedData } = await enrichFromImportLog(validated.data, validated.cpfDigits, repo, env);
    const nowIso = new Date().toISOString();
    let savedParticipant: CampaignParticipant | null = null;
    let isUpdate = false;
    const updatedCampaign = await store.updateCampaign(req.params.slug, (campaign) => {
      const applied = applyPreRegisterToList(campaign.participants, enrichedData, resolvedCpf, nowIso);
      savedParticipant = applied.saved;
      isUpdate = applied.isUpdate;
      return { ...campaign, participants: applied.nextParticipants };
    });
    if (!updatedCampaign || !savedParticipant) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Evento não encontrado." } });
    }
    const participant = savedParticipant as CampaignParticipant;
    wsHub?.broadcastCampaignUpdated(updatedCampaign);
    await mirrorParticipantToOracle(req.params.slug, participant, resolvedCpf, enrichedData.idImportacaoLog, env);
    return await auditAndRespondPreRegister({ req, res, auditLogger, participant, isUpdate, geo: enrichedData.geo });
  } catch (err) {
    next(err);
  }
}

export function registerPreRegistrationRoutes(
  app: Express,
  store: ICampaignStore,
  auditLogger: AuditLogger,
  wsHub?: CampaignWsHub,
  envResolver: () => Record<string, string | undefined> = () => process.env,
  repo: IImportacaoLogRepo = oracleImportacaoLogRepo
): void {
  app.get("/api/campaigns/:slug/lookup", (req, res, next) =>
    handleLookup(req, res, next, store, repo, envResolver)
  );
  app.get("/api/campaigns/:slug/lookup-cpf", (req, res, next) =>
    handleLookupCpf(req, res, next, store, repo, envResolver)
  );
  app.post("/api/campaigns/:slug/pre-register", (req, res, next) =>
    handlePreRegister(req, res, next, store, auditLogger, wsHub, envResolver, repo)
  );
}
