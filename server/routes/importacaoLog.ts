import type { Express, NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { CampaignParticipant } from "@shared/campaignSchema";
import {
  requireRole,
  type AuthenticatedUser,
  type EnvResolver,
} from "../auth/oracleAuth";
import type { AuditLogger } from "../audit/auditLogger";
import {
  normalizeDigits,
  oracleImportacaoLogRepo,
  type IImportacaoLogRepo,
  type ImportacaoLogRecord,
} from "../db/importacaoLogRepo";
import { getRequestId } from "../http/observability";
import type { CampaignWsHub } from "../realtime/wsHub";
import type { ICampaignStore } from "../storage/campaignStore";

const ORACLE_NOT_CONFIGURED_MESSAGE =
  "Banco Oracle não configurado neste ambiente. Defina ORACLE_USER, ORACLE_PASSWORD e ORACLE_CONNECT_STRING no .env.";

function parseQueryBoolean(val: unknown): unknown {
  if (val === undefined || val === "") return undefined;
  if (val === true || val === "true" || val === "1") return true;
  if (val === false || val === "false" || val === "0") return false;
  return val;
}

function parseQueryLimit(val: unknown): unknown {
  if (val === undefined || val === "") return undefined;
  const num = Number(val);
  return Number.isNaN(num) ? val : num;
}

const QueryBooleanSchema = z.preprocess(
  parseQueryBoolean,
  z.boolean({ invalid_type_error: "Parâmetro onlyActive deve ser booleano." }).default(true)
);

const QueryLimitSchema = z.preprocess(
  parseQueryLimit,
  z
    .number({ invalid_type_error: "Parâmetro limit deve ser um número inteiro." })
    .int("Parâmetro limit deve ser um número inteiro.")
    .min(1, "Parâmetro limit deve ser entre 1 e 50.")
    .max(50, "Parâmetro limit deve ser entre 1 e 50.")
    .default(20)
);

const SearchQuerySchema = z.object({
  q: z
    .string({ required_error: "Informe o termo de busca (mínimo 3 caracteres)." })
    .trim()
    .min(3, "Informe ao menos 3 caracteres para pesquisar.")
    .max(80, "Termo de busca deve ter no máximo 80 caracteres."),
  onlyActive: QueryBooleanSchema,
  limit: QueryLimitSchema,
});

const ImportFromLogBodySchema = z.object({
  idImportacaoLogList: z
    .array(z.number().int().positive())
    .min(1, "Selecione ao menos um servidor para importar.")
    .max(100, "Limite máximo de 100 servidores por importação."),
  checkedIn: z.boolean().default(false),
});

export interface ImportacaoLogRouteDeps {
  store: ICampaignStore;
  auditLogger: AuditLogger;
  wsHub?: CampaignWsHub;
  envResolver?: EnvResolver;
  repo?: IImportacaoLogRepo;
}

function normalizeMatricula(raw?: string | null): string {
  return String(raw ?? "").trim().toUpperCase();
}

function trimOptional(raw: string, maxLen: number): string | undefined {
  const clean = raw.trim();
  return clean ? clean.slice(0, maxLen) : undefined;
}

function buildParticipantFromLog(
  rec: ImportacaoLogRecord,
  numero: number,
  checkedIn: boolean,
  nowIso: string
): CampaignParticipant {
  const cpf = normalizeDigits(rec.cpf);
  return {
    numero,
    nome: rec.nome.trim().slice(0, 160),
    cpf: cpf ? cpf.slice(0, 20) : undefined,
    matricula: trimOptional(rec.matricula, 30),
    setor: trimOptional(rec.setor, 100),
    cargo: trimOptional(rec.cargo, 100),
    telefone: trimOptional(rec.telefone, 30),
    peso: 1,
    origemCadastro: "importacao_log",
    checkedIn,
    checkedInAt: checkedIn ? nowIso : undefined,
  };
}

export function mergeImportedParticipants(
  existing: CampaignParticipant[],
  records: ImportacaoLogRecord[],
  checkedIn: boolean,
  nowIso: string
): { added: CampaignParticipant[]; skippedCount: number } {
  const existingCpfs = new Set(
    existing.map((p) => normalizeDigits(p.cpf)).filter(Boolean)
  );
  const existingMatriculas = new Set(
    existing.map((p) => normalizeMatricula(p.matricula)).filter(Boolean)
  );
  let nextNumero = existing.reduce((max, p) => Math.max(max, p.numero), 0) + 1;
  const added: CampaignParticipant[] = [];
  let skippedCount = 0;

  for (const rec of records) {
    const cpf = normalizeDigits(rec.cpf);
    const mat = normalizeMatricula(rec.matricula);
    const isDuplicate =
      !rec.nome.trim() ||
      Boolean(cpf && existingCpfs.has(cpf)) ||
      Boolean(mat && existingMatriculas.has(mat));
    if (isDuplicate) {
      skippedCount += 1;
      continue;
    }
    if (cpf) existingCpfs.add(cpf);
    if (mat) existingMatriculas.add(mat);
    added.push(buildParticipantFromLog(rec, nextNumero, checkedIn, nowIso));
    nextNumero += 1;
  }

  return { added, skippedCount };
}

function orderRecordsByRequestedIds(
  requestedIds: number[],
  records: ImportacaoLogRecord[]
): ImportacaoLogRecord[] {
  const byId = new Map<number, ImportacaoLogRecord>();
  for (const rec of records) {
    byId.set(rec.idImportacaoLog, rec);
  }
  const seen = new Set<number>();
  const ordered: ImportacaoLogRecord[] = [];
  for (const id of requestedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const rec = byId.get(id);
    if (rec) ordered.push(rec);
  }
  return ordered;
}

function sendOracleNotConfigured(res: Response) {
  return res.status(503).json({
    error: {
      code: "ORACLE_NOT_CONFIGURED",
      message: ORACLE_NOT_CONFIGURED_MESSAGE,
    },
  });
}

function handleSearch(deps: ImportacaoLogRouteDeps, envResolver: EnvResolver, repo: IImportacaoLogRepo) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = SearchQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({
          error: {
            code: "INVALID_SEARCH_QUERY",
            message: parsed.error.issues[0]?.message ?? "Parâmetros de busca inválidos.",
          },
        });
      }
      const items = await repo.search(parsed.data, envResolver());
      if (items === null) return sendOracleNotConfigured(res);
      return res.json({ items });
    } catch (err) {
      next(err);
    }
  };
}

async function persistImportedParticipants(
  store: ICampaignStore,
  slug: string,
  orderedRecords: ImportacaoLogRecord[],
  checkedIn: boolean
) {
  let added: CampaignParticipant[] = [];
  let skippedCount = 0;
  const nowIso = new Date().toISOString();
  const updated = await store.updateCampaign(slug, (current) => {
    const merged = mergeImportedParticipants(
      current.participants,
      orderedRecords,
      checkedIn,
      nowIso
    );
    added = merged.added;
    skippedCount = merged.skippedCount;
    return {
      ...current,
      participants: [...current.participants, ...merged.added],
    };
  });
  return { updated, added, skippedCount };
}

async function auditImportedParticipants(params: {
  auditLogger: AuditLogger;
  eventSlug: string;
  req: Request;
  res: Response;
  requestedIds: number[];
  added: CampaignParticipant[];
  skippedCount: number;
  checkedIn: boolean;
}): Promise<void> {
  const authUser = (params.req as Request & { authUser?: AuthenticatedUser }).authUser;
  await params.auditLogger.log({
    eventSlug: params.eventSlug,
    user: authUser,
    action: "PARTICIPANT_IMPORTED_FROM_LOG",
    entity: "PARTICIPANTE",
    entityId: params.added.map((p) => p.numero).join(",").slice(0, 100) || undefined,
    req: params.req,
    requestId: getRequestId(params.res),
    after: {
      requestedIds: params.requestedIds,
      addedCount: params.added.length,
      skippedCount: params.skippedCount,
      checkedIn: params.checkedIn,
      addedNumeros: params.added.map((p) => p.numero),
    },
  });
}

async function executeImportFromLog(
  req: Request,
  res: Response,
  deps: ImportacaoLogRouteDeps,
  envResolver: EnvResolver,
  repo: IImportacaoLogRepo
) {
  const parsed = ImportFromLogBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      error: {
        code: "INVALID_IMPORT_REQUEST",
        message: parsed.error.issues[0]?.message ?? "Dados de importação inválidos.",
      },
    });
  }
  const existing = await deps.store.getCampaignBySlug(req.params.slug);
  if (!existing) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Campanha não encontrada." } });
  }
  const records = await repo.findByIds(parsed.data.idImportacaoLogList, envResolver());
  if (records === null) return sendOracleNotConfigured(res);
  const ordered = orderRecordsByRequestedIds(parsed.data.idImportacaoLogList, records);
  const { updated, added, skippedCount } = await persistImportedParticipants(
    deps.store,
    existing.slug,
    ordered,
    parsed.data.checkedIn
  );
  if (!updated) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Campanha não encontrada." } });
  }
  deps.wsHub?.broadcastCampaignUpdated(updated);
  await auditImportedParticipants({
    auditLogger: deps.auditLogger,
    eventSlug: updated.slug,
    req,
    res,
    requestedIds: parsed.data.idImportacaoLogList,
    added,
    skippedCount,
    checkedIn: parsed.data.checkedIn,
  });
  return res.json({ addedCount: added.length, skippedCount, added, campaign: updated });
}

function handleImportFromLog(
  deps: ImportacaoLogRouteDeps,
  envResolver: EnvResolver,
  repo: IImportacaoLogRepo
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await executeImportFromLog(req, res, deps, envResolver, repo);
    } catch (err) {
      next(err);
    }
  };
}

export function registerImportacaoLogRoutes(
  app: Express,
  deps: ImportacaoLogRouteDeps
): void {
  const envResolver = deps.envResolver ?? (() => process.env);
  const repo = deps.repo ?? oracleImportacaoLogRepo;
  const operatorOrAdmin = requireRole(["ADMIN", "OPERADOR"], envResolver);

  app.get("/api/importacao-log/search", operatorOrAdmin, handleSearch(deps, envResolver, repo));
  app.post(
    "/api/campaigns/:slug/participants/import-from-log",
    operatorOrAdmin,
    handleImportFromLog(deps, envResolver, repo)
  );
}
