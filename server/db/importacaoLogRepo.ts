import type { EnvRecord } from "../auth/oracleAuth";
import { getOracleConfig, withOracleConnection } from "./oraclePool";

export interface OracleImportacaoLogRow {
  ID_LOG: number;
  TX_MATRICULA?: string | null;
  NOME?: string | null;
  CPF?: string | null;
  TX_LOTACAO?: string | null;
  TX_CARGO?: string | null;
  FONE?: string | null;
  SITUACAO?: string | null;
}

export interface ImportacaoLogRecord {
  idImportacaoLog: number;
  nome: string;
  cpf: string;
  matricula: string;
  setor: string;
  cargo: string;
  telefone: string;
  situacao: string;
}

export type ImportacaoLogSearchScope = "all" | "cpf_or_name";

export interface ImportacaoLogSearchParams {
  q: string;
  onlyActive: boolean;
  limit: number;
  searchScope?: ImportacaoLogSearchScope;
}

export interface IImportacaoLogRepo {
  search(
    params: ImportacaoLogSearchParams,
    env?: EnvRecord
  ): Promise<ImportacaoLogRecord[] | null>;
  findByIds(
    ids: number[],
    env?: EnvRecord
  ): Promise<ImportacaoLogRecord[] | null>;
  lookupByCpf(
    cpfDigits: string,
    env?: EnvRecord
  ): Promise<ImportacaoLogRecord | null>;
}

export interface OracleQuerySpec<TBinds = Record<string, string | number>> {
  sql: string;
  binds: TBinds;
}

const IMPORTACAO_LOG_COLUMNS =
  "ID_LOG, TX_MATRICULA, NOME, CPF, TX_LOTACAO, TX_CARGO, FONE, SITUACAO";

const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 100;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

function createTtlCache<T>(ttlMs: number, maxEntries: number) {
  const map = new Map<string, CacheEntry<T>>();
  return {
    get(key: string): T | undefined {
      const entry = map.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        map.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key: string, value: T): void {
      if (map.size >= maxEntries && !map.has(key)) {
        const oldestKey = map.keys().next().value;
        if (oldestKey !== undefined) map.delete(oldestKey);
      }
      map.set(key, { value, expiresAt: Date.now() + ttlMs });
    },
  };
}

export function normalizeDigits(raw?: string | null): string {
  return String(raw ?? "").replace(/\D/g, "");
}

export function formatCpfMask(digits: string): string {
  const clean = normalizeDigits(digits);
  if (clean.length !== 11) return clean;
  return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(6, 9)}-${clean.slice(9)}`;
}

export function escapeLikeTerm(raw: string): string {
  return raw.replace(/[\\%_]/g, "\\$&");
}

export function mapImportacaoLogRow(row: OracleImportacaoLogRow): ImportacaoLogRecord {
  return {
    idImportacaoLog: Number(row.ID_LOG),
    nome: row.NOME?.trim() || "",
    cpf: normalizeDigits(row.CPF),
    matricula: row.TX_MATRICULA?.trim() || "",
    setor: row.TX_LOTACAO?.trim() || "",
    cargo: row.TX_CARGO?.trim() || "",
    telefone: row.FONE?.trim() || "",
    situacao: row.SITUACAO?.trim() || "",
  };
}

export function isNumericSearchTerm(q: string): boolean {
  const trimmed = q.trim();
  return normalizeDigits(trimmed).length >= 3 && /^[\d.\-\/\s]+$/.test(trimmed);
}

function buildInnerSearchConditions(params: ImportacaoLogSearchParams): {
  innerFilters: string[];
  binds: Record<string, string | number>;
} {
  const trimmed = params.q.trim();
  const scope: ImportacaoLogSearchScope = params.searchScope ?? "all";
  const innerFilters: string[] = [];
  const binds: Record<string, string | number> = {};

  if (params.onlyActive) {
    innerFilters.push("SITUACAO = 'A0'");
  }

  if (isNumericSearchTerm(trimmed)) {
    const digits = normalizeDigits(trimmed);
    if (digits.length === 11) {
      binds.cpfExact = digits;
      binds.cpfFormatted = formatCpfMask(digits);
      innerFilters.push("CPF IN (:cpfExact, :cpfFormatted)");
      return { innerFilters, binds };
    }
    binds.digitsPrefix = `${escapeLikeTerm(digits)}%`;
    if (scope === "cpf_or_name") {
      innerFilters.push("CPF LIKE :digitsPrefix ESCAPE '\\'");
    } else {
      binds.termUpper = `%${escapeLikeTerm(trimmed.toUpperCase())}%`;
      innerFilters.push(
        "(CPF LIKE :digitsPrefix ESCAPE '\\' OR UPPER(TX_MATRICULA) LIKE :termUpper ESCAPE '\\')"
      );
    }
    return { innerFilters, binds };
  }

  binds.termUpper = `%${escapeLikeTerm(trimmed.toUpperCase())}%`;
  if (scope === "cpf_or_name") {
    innerFilters.push("UPPER(NOME) LIKE :termUpper ESCAPE '\\'");
  } else {
    innerFilters.push(
      "(UPPER(NOME) LIKE :termUpper ESCAPE '\\' OR UPPER(TX_LOTACAO) LIKE :termUpper ESCAPE '\\')"
    );
  }
  return { innerFilters, binds };
}

export function buildSearchImportacaoLogQuery(
  authSchema: string,
  params: ImportacaoLogSearchParams
): OracleQuerySpec<Record<string, string | number>> {
  const { innerFilters, binds } = buildInnerSearchConditions(params);
  binds.limit = params.limit;

  const orderExpr = params.onlyActive
    ? "DATA_LOG DESC NULLS LAST, ID_LOG DESC"
    : "CASE WHEN SITUACAO = 'A0' THEN 0 ELSE 1 END, DATA_LOG DESC NULLS LAST, ID_LOG DESC";

  const sql = `
    WITH filtered AS (
      SELECT
        ${IMPORTACAO_LOG_COLUMNS},
        ROW_NUMBER() OVER (
          PARTITION BY NVL(CPF, 'ID:' || TO_CHAR(ID_LOG))
          ORDER BY ${orderExpr}
        ) AS rn
      FROM ${authSchema}.IMPORTACAO_LOG
      WHERE ${innerFilters.join(" AND ")}
    )
    SELECT ${IMPORTACAO_LOG_COLUMNS}
      FROM filtered
     WHERE rn = 1
     ORDER BY NOME ASC
     FETCH FIRST :limit ROWS ONLY
  `.trim();

  return { sql, binds };
}

export function buildLookupImportacaoLogByCpfQuery(
  authSchema: string,
  cpfDigits: string
): OracleQuerySpec<{ cpf: string; cpfFormatted: string }> {
  const digits = normalizeDigits(cpfDigits);
  const sql = `
    SELECT ${IMPORTACAO_LOG_COLUMNS}
      FROM ${authSchema}.IMPORTACAO_LOG
     WHERE CPF IN (:cpf, :cpfFormatted)
     ORDER BY CASE WHEN SITUACAO = 'A0' THEN 0 ELSE 1 END,
              DATA_LOG DESC NULLS LAST,
              ID_LOG DESC
     FETCH FIRST 1 ROWS ONLY
  `.trim();

  return {
    sql,
    binds: {
      cpf: digits,
      cpfFormatted: formatCpfMask(digits),
    },
  };
}

export function buildFindImportacaoLogByIdsQuery(
  authSchema: string,
  ids: number[]
): OracleQuerySpec<Record<string, number>> {
  const uniqueIds = Array.from(new Set(ids));
  const binds: Record<string, number> = {};
  const placeholders = uniqueIds.map((id, idx) => {
    const key = `id${idx}`;
    binds[key] = id;
    return `:${key}`;
  });

  const sql = `
    SELECT ${IMPORTACAO_LOG_COLUMNS}
      FROM ${authSchema}.IMPORTACAO_LOG
     WHERE ID_LOG IN (${placeholders.join(", ")})
  `.trim();

  return { sql, binds };
}

export function createOracleImportacaoLogRepo(): IImportacaoLogRepo {
  const searchCache = createTtlCache<ImportacaoLogRecord[]>(CACHE_TTL_MS, CACHE_MAX_ENTRIES);
  const cpfCache = createTtlCache<ImportacaoLogRecord>(CACHE_TTL_MS, CACHE_MAX_ENTRIES);

  return {
    async search(params, env = process.env) {
      const cfg = getOracleConfig(env);
      if (!cfg.enabled) return null;
      const cacheKey = `${cfg.authSchema}|${params.searchScope ?? "all"}|${params.onlyActive ? 1 : 0}|${params.limit}|${params.q.trim().toUpperCase()}`;
      const cached = searchCache.get(cacheKey);
      if (cached) return cached;

      const rows = await withOracleConnection(async (conn, c) => {
        const query = buildSearchImportacaoLogQuery(c.authSchema, params);
        const result = await conn.execute<OracleImportacaoLogRow>(query.sql, query.binds);
        return (result.rows ?? []).map(mapImportacaoLogRow);
      }, env);
      if (rows !== null) searchCache.set(cacheKey, rows);
      return rows;
    },

    async findByIds(ids, env = process.env) {
      if (ids.length === 0) return [];
      return withOracleConnection(async (conn, c) => {
        const query = buildFindImportacaoLogByIdsQuery(c.authSchema, ids);
        const result = await conn.execute<OracleImportacaoLogRow>(query.sql, query.binds);
        return (result.rows ?? []).map(mapImportacaoLogRow);
      }, env);
    },

    async lookupByCpf(cpfDigits, env = process.env) {
      const cfg = getOracleConfig(env);
      if (!cfg.enabled) return null;
      const digits = normalizeDigits(cpfDigits);
      const cacheKey = `${cfg.authSchema}|${digits}`;
      const cached = cpfCache.get(cacheKey);
      if (cached) return cached;

      const record = await withOracleConnection(async (conn, c) => {
        const query = buildLookupImportacaoLogByCpfQuery(c.authSchema, digits);
        const result = await conn.execute<OracleImportacaoLogRow>(query.sql, query.binds);
        const row = result.rows?.[0];
        return row ? mapImportacaoLogRow(row) : null;
      }, env);
      if (record !== null) cpfCache.set(cacheKey, record);
      return record;
    },
  };
}

export const oracleImportacaoLogRepo = createOracleImportacaoLogRepo();
