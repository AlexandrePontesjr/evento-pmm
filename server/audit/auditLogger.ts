import fs from "node:fs/promises";
import path from "node:path";
import type { Request } from "express";
import { z } from "zod";
import { withOracleConnection } from "../db/oraclePool";
import type { AuthenticatedUser } from "../auth/oracleAuth";

export const GeoPayloadSchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracyMeters: z.number().min(0).max(100_000).optional(),
  status: z.enum(["capturado", "negado", "indisponivel"]).default("indisponivel"),
});

export type GeoPayload = z.infer<typeof GeoPayloadSchema>;

export interface AuditEntryInput {
  eventSlug?: string;
  user?: AuthenticatedUser | null;
  action: string;
  entity?: string;
  entityId?: string;
  req?: Request;
  geo?: GeoPayload;
  before?: unknown;
  after?: unknown;
  note?: string;
  requestId?: string;
}

export interface AuditEntryRecord {
  id: string;
  timestamp: string;
  eventSlug?: string;
  login?: string;
  idUsuario?: number;
  role?: string;
  action: string;
  entity?: string;
  entityId?: string;
  ip?: string;
  userAgent?: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  geoStatus: "capturado" | "negado" | "indisponivel";
  before?: unknown;
  after?: unknown;
  note?: string;
  requestId?: string;
}

function buildAuditRecord(input: AuditEntryInput): AuditEntryRecord {
  const ip = input.req
    ? String(input.req.ip || input.req.socket?.remoteAddress || "").slice(0, 64)
    : undefined;
  const userAgent = input.req
    ? String(input.req.headers["user-agent"] || "").slice(0, 500)
    : undefined;
  const geo: GeoPayload = input.geo ?? { status: "indisponivel" };

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    eventSlug: input.eventSlug,
    login: input.user?.login,
    idUsuario: input.user?.idUsuario,
    role: input.user?.role,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId,
    ip,
    userAgent,
    latitude: geo.latitude,
    longitude: geo.longitude,
    accuracyMeters: geo.accuracyMeters,
    geoStatus: geo.status,
    before: input.before,
    after: input.after,
    note: input.note,
    requestId: input.requestId,
  };
}

interface OracleAuditRow {
  ID_AUDITORIA: number;
  DT_EVENTO_LOG: Date;
  TX_EVENTO_SLUG?: string;
  TX_USUARIO_LOGIN?: string;
  ID_USUARIO_SEMAD?: number;
  CS_PERFIL?: string;
  TX_ACAO: string;
  TX_ENTIDADE?: string;
  TX_ENTIDADE_ID?: string;
  TX_IP?: string;
  TX_USER_AGENT?: string;
  NR_LATITUDE?: number;
  NR_LONGITUDE?: number;
  NR_PRECISAO_METROS?: number;
  CS_GEO_STATUS: "capturado" | "negado" | "indisponivel";
  JSON_ANTES?: string;
  JSON_DEPOIS?: string;
  TX_OBSERVACAO?: string;
  TX_REQUEST_ID?: string;
}

function buildAuditInsertBinds(record: AuditEntryRecord) {
  return {
    slug: record.eventSlug?.slice(0, 64) ?? null,
    login: record.login?.slice(0, 60) ?? null,
    idUsuario: record.idUsuario ?? null,
    role: record.role?.slice(0, 20) ?? null,
    action: record.action.slice(0, 80),
    entity: record.entity?.slice(0, 60) ?? null,
    entityId: record.entityId?.slice(0, 100) ?? null,
    ip: record.ip ?? null,
    ua: record.userAgent ?? null,
    lat: record.latitude ?? null,
    lng: record.longitude ?? null,
    acc: record.accuracyMeters ?? null,
    geoStatus: record.geoStatus,
    antes: record.before !== undefined ? JSON.stringify(record.before) : null,
    depois: record.after !== undefined ? JSON.stringify(record.after) : null,
    note: record.note?.slice(0, 500) ?? null,
    reqId: record.requestId?.slice(0, 64) ?? null,
  };
}

function mapAuditOracleRow(r: OracleAuditRow): AuditEntryRecord {
  return {
    id: String(r.ID_AUDITORIA),
    timestamp: new Date(r.DT_EVENTO_LOG).toISOString(),
    eventSlug: r.TX_EVENTO_SLUG ?? undefined,
    login: r.TX_USUARIO_LOGIN ?? undefined,
    idUsuario: r.ID_USUARIO_SEMAD ?? undefined,
    role: r.CS_PERFIL ?? undefined,
    action: r.TX_ACAO,
    entity: r.TX_ENTIDADE ?? undefined,
    entityId: r.TX_ENTIDADE_ID ?? undefined,
    ip: r.TX_IP ?? undefined,
    userAgent: r.TX_USER_AGENT ?? undefined,
    latitude: r.NR_LATITUDE ?? undefined,
    longitude: r.NR_LONGITUDE ?? undefined,
    accuracyMeters: r.NR_PRECISAO_METROS ?? undefined,
    geoStatus: r.CS_GEO_STATUS,
    before: r.JSON_ANTES ? JSON.parse(r.JSON_ANTES) : undefined,
    after: r.JSON_DEPOIS ? JSON.parse(r.JSON_DEPOIS) : undefined,
    note: r.TX_OBSERVACAO ?? undefined,
    requestId: r.TX_REQUEST_ID ?? undefined,
  };
}

interface AuditQueryFilters {
  eventSlug?: string;
  action?: string;
  login?: string;
  limit?: number;
}

function buildAuditQueryWhere(filters: AuditQueryFilters, limit: number) {
  const clauses: string[] = [];
  const binds: Record<string, string | number> = { limit };
  if (filters.eventSlug) {
    clauses.push("TX_EVENTO_SLUG = :slug");
    binds.slug = filters.eventSlug;
  }
  if (filters.action) {
    clauses.push("UPPER(TX_ACAO) LIKE UPPER(:action)");
    binds.action = `%${filters.action}%`;
  }
  if (filters.login) {
    clauses.push("UPPER(TX_USUARIO_LOGIN) = UPPER(:login)");
    binds.login = filters.login;
  }
  return {
    where: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    binds,
  };
}

function matchesAuditFilters(entry: AuditEntryRecord, filters: AuditQueryFilters): boolean {
  if (filters.eventSlug && entry.eventSlug !== filters.eventSlug) return false;
  if (filters.action && !entry.action.toLowerCase().includes(filters.action.toLowerCase())) {
    return false;
  }
  if (filters.login && entry.login?.toUpperCase() !== filters.login.toUpperCase()) return false;
  return true;
}

async function queryAuditFromOracle(filters: AuditQueryFilters, limit: number) {
  return withOracleConnection(async (conn, c) => {
    const { where, binds } = buildAuditQueryWhere(filters, limit);
    const res = await conn.execute<OracleAuditRow>(
      `SELECT * FROM ${c.appSchema}.EVT_AUDITORIA
       ${where}
       ORDER BY DT_EVENTO_LOG DESC
       FETCH FIRST :limit ROWS ONLY`,
      binds
    );
    return (res.rows ?? []).map(mapAuditOracleRow);
  }).catch(() => null);
}

export class AuditLogger {
  private readonly filePath: string;
  private initialized = false;

  constructor(baseDir: string) {
    this.filePath = path.join(baseDir, "audit", "audit.jsonl");
  }

  private async ensureDir(): Promise<void> {
    if (this.initialized) return;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    this.initialized = true;
  }

  async log(input: AuditEntryInput): Promise<void> {
    const record = buildAuditRecord(input);
    try {
      await this.ensureDir();
      await fs.appendFile(this.filePath, `${JSON.stringify(record)}\n`, "utf8");
    } catch {
      // keep non-blocking
    }
    await withOracleConnection(async (conn, c) => {
      await conn.execute(
        `INSERT INTO ${c.appSchema}.EVT_AUDITORIA (
           TX_EVENTO_SLUG, TX_USUARIO_LOGIN, ID_USUARIO_SEMAD, CS_PERFIL,
           TX_ACAO, TX_ENTIDADE, TX_ENTIDADE_ID, TX_IP, TX_USER_AGENT,
           NR_LATITUDE, NR_LONGITUDE, NR_PRECISAO_METROS, CS_GEO_STATUS,
           JSON_ANTES, JSON_DEPOIS, TX_OBSERVACAO, TX_REQUEST_ID
         ) VALUES (
           :slug, :login, :idUsuario, :role,
           :action, :entity, :entityId, :ip, :ua,
           :lat, :lng, :acc, :geoStatus,
           :antes, :depois, :note, :reqId
         )`,
        buildAuditInsertBinds(record),
        { autoCommit: true }
      );
    }).catch(() => undefined);
  }

  async query(filters: AuditQueryFilters): Promise<AuditEntryRecord[]> {
    const limit = Math.min(Math.max(filters.limit ?? 200, 1), 1000);
    const fromOracle = await queryAuditFromOracle(filters, limit);
    if (fromOracle) return fromOracle;

    try {
      await this.ensureDir();
      const raw = await fs.readFile(this.filePath, "utf8");
      const lines = raw.trim().split("\n").filter(Boolean);
      const out: AuditEntryRecord[] = [];
      for (let i = lines.length - 1; i >= 0 && out.length < limit; i -= 1) {
        const entry = JSON.parse(lines[i]) as AuditEntryRecord;
        if (matchesAuditFilters(entry, filters)) out.push(entry);
      }
      return out;
    } catch {
      return [];
    }
  }
}
