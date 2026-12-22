import crypto from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { NextFunction, Request, Response } from "express";
import type { AppRole } from "@shared/campaignSchema";
import { getOracleConfig, withOracleConnection } from "../db/oraclePool";

export type EnvRecord = Record<string, string | undefined>;
export type EnvResolver = () => EnvRecord;

export const ORACLE_SESSION_COOKIE = "evento_pmm_session";
const SESSION_TTL_HOURS = 12;

export interface AuthenticatedUser {
  idUsuario: number;
  login: string;
  nome: string;
  cpf?: string;
  email?: string;
  matricula?: string;
  role: AppRole;
}

interface SessionRecord {
  user: AuthenticatedUser;
  expiresAtMs: number;
}

const memorySessions = new Map<string, SessionRecord>();

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function md5Hex(plain: string): string {
  return crypto.createHash("md5").update(plain, "utf8").digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a.toLowerCase(), "utf8");
  const right = Buffer.from(b.toLowerCase(), "utf8");
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function getInitialAdminLogins(
  env: Record<string, string | undefined> = process.env
): Set<string> {
  const raw = env.INITIAL_ADMIN_LOGINS ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
  );
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function extractSessionToken(req: Pick<IncomingMessage, "headers">): string | undefined {
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = cookies[ORACLE_SESSION_COOKIE];
  if (fromCookie) return fromCookie;
  const authHeader = req.headers.authorization;
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim() || undefined;
  }
  return undefined;
}

export function setSessionCookie(res: Response, token: string, secure: boolean): void {
  const maxAgeSec = SESSION_TTL_HOURS * 3600;
  res.cookie(ORACLE_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: maxAgeSec * 1000,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(ORACLE_SESSION_COOKIE, { path: "/" });
}

interface OracleUsuarioRow {
  ID_USUARIO: number;
  TX_LOGIN: string;
  TX_NOME: string;
  TX_EMAIL_PMM?: string | null;
  TX_PASSWORD?: string | null;
  NB_CPF?: string | null;
}

interface OraclePerfilRow {
  CS_PERFIL: string;
  FL_ATIVO: number;
}

async function queryOracleUsuarioRow(
  conn: import("oracledb").Connection,
  authSchema: string,
  login: string
): Promise<OracleUsuarioRow | null> {
  const userRes = await conn.execute<OracleUsuarioRow>(
    `SELECT US.ID_USUARIO, US.TX_LOGIN, US.TX_EMAIL_PMM, US.TX_PASSWORD, PF.NB_CPF, P.TX_NOME
       FROM ${authSchema}.USUARIO US
       JOIN ${authSchema}.PESSOA P ON US.ID_PESSOA_FUNCIONARIO = P.ID_PESSOA
       JOIN ${authSchema}.PESSOA_FISICA PF ON PF.ID_PESSOA = P.ID_PESSOA
      WHERE UPPER(US.TX_LOGIN) = :login
        AND (US.CS_SITUACAO IS NULL OR US.CS_SITUACAO = '0')`,
    { login }
  );
  return userRes.rows?.[0] ?? null;
}

async function resolveOracleUserRole(
  conn: import("oracledb").Connection,
  appSchema: string,
  login: string,
  env: EnvRecord
): Promise<AppRole | null> {
  let role: AppRole | null = null;
  try {
    const perfilRes = await conn.execute<OraclePerfilRow>(
      `SELECT CS_PERFIL, FL_ATIVO FROM ${appSchema}.EVT_USUARIO_PERFIL WHERE UPPER(TX_LOGIN) = :login`,
      { login }
    );
    const perfilRow = perfilRes.rows?.[0];
    if (perfilRow && Number(perfilRow.FL_ATIVO) === 1) {
      const candidate = String(perfilRow.CS_PERFIL).toUpperCase();
      if (candidate === "ADMIN" || candidate === "OPERADOR" || candidate === "AUDITOR") {
        role = candidate;
      }
    }
  } catch {
    // EVT_USUARIO_PERFIL might not exist yet before SQL scripts run
  }
  if (!role && getInitialAdminLogins(env).has(login)) role = "ADMIN";
  return role;
}

async function logOracleAccess(
  conn: import("oracledb").Connection,
  authSchema: string,
  systemId: string | undefined,
  login: string,
  clientIp: string
): Promise<void> {
  if (!systemId) return;
  await conn
    .execute(
      `INSERT INTO ${authSchema}.REGISTRO_ACESSO (
         ID_REGISTRO_ACESSO, DT_ACESSO, ID_USUARIO, ID_SISTEMA, TX_IP
       ) VALUES (
         ${authSchema}.F_G_PK_REGISTRO_ACESSO, SYSDATE, :login, :sysId, :ip
       )`,
      { login, sysId: systemId, ip: clientIp.slice(0, 64) },
      { autoCommit: true }
    )
    .catch(() => undefined);
}

/**
 * Authenticates a user against SEMAD.USUARIO (legacy MD5 password check, matching
 * vo/apps/portal-servidor) using strict bind parameters. Resolves RBAC role from
 * EVENTO_PMM.EVT_USUARIO_PERFIL or INITIAL_ADMIN_LOGINS env variable.
 */
export async function authenticateOracleUser(
  rawLogin: string,
  rawPassword: string,
  clientIp: string,
  env: Record<string, string | undefined> = process.env
): Promise<{ ok: true; user: AuthenticatedUser } | { ok: false; code: string; message: string; status: number }> {
  const login = rawLogin.trim().toUpperCase();
  if (!login || !rawPassword) {
    return { ok: false, code: "INVALID_CREDENTIALS", message: "Informe login e senha.", status: 400 };
  }
  if (!getOracleConfig(env).enabled) {
    return {
      ok: false, code: "ORACLE_NOT_CONFIGURED", status: 503,
      message: "Banco Oracle não configurado neste ambiente. Defina ORACLE_USER, ORACLE_PASSWORD e ORACLE_CONNECT_STRING no .env.",
    };
  }
  const result = await withOracleConnection(async (conn, c) => {
    const row = await queryOracleUsuarioRow(conn, c.authSchema, login);
    if (!row?.TX_PASSWORD || !safeEqualHex(String(row.TX_PASSWORD).trim(), md5Hex(rawPassword))) return null;
    const role = await resolveOracleUserRole(conn, c.appSchema, login, env);
    if (!role) return { unauthorized: true as const };
    await logOracleAccess(conn, c.authSchema, c.systemId, login, clientIp);
    return {
      unauthorized: false as const,
      user: {
        idUsuario: Number(row.ID_USUARIO), login: String(row.TX_LOGIN).toUpperCase(),
        nome: String(row.TX_NOME || row.TX_LOGIN).trim(),
        cpf: row.NB_CPF ? String(row.NB_CPF).trim() : undefined,
        email: row.TX_EMAIL_PMM ? String(row.TX_EMAIL_PMM).trim() : undefined,
        role,
      } satisfies AuthenticatedUser,
    };
  }, env);
  if (!result) {
    return { ok: false, code: "INVALID_CREDENTIALS", message: "Usuário ou senha inválidos.", status: 401 };
  }
  if (result.unauthorized) {
    return {
      ok: false, code: "ROLE_NOT_ASSIGNED", status: 403,
      message: "Usuário autenticado, porém sem perfil atribuído neste sistema. Solicite liberação ao administrador.",
    };
  }
  return { ok: true, user: result.user };
}

export async function createSession(
  user: AuthenticatedUser,
  ip: string,
  userAgent: string,
  env: Record<string, string | undefined> = process.env
): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAtMs = Date.now() + SESSION_TTL_HOURS * 3600 * 1000;
  memorySessions.set(tokenHash, { user, expiresAtMs });

  await withOracleConnection(async (conn, c) => {
    await conn.execute(
      `INSERT INTO ${c.appSchema}.EVT_SESSAO (
         TX_TOKEN_HASH, TX_LOGIN, ID_USUARIO_SEMAD, TX_NOME, CS_PERFIL,
         TX_IP, TX_USER_AGENT, DT_EXPIRACAO
       ) VALUES (
         :tokenHash, :login, :idUsuario, :nome, :role,
         :ip, :ua, :exp
       )`,
      {
        tokenHash,
        login: user.login,
        idUsuario: user.idUsuario,
        nome: user.nome.slice(0, 200),
        role: user.role,
        ip: ip.slice(0, 64),
        ua: userAgent.slice(0, 500),
        exp: new Date(expiresAtMs),
      },
      { autoCommit: true }
    );
  }, env).catch(() => undefined);

  return token;
}

export async function getSessionUser(
  req: Pick<IncomingMessage, "headers">,
  env: EnvRecord = process.env
): Promise<AuthenticatedUser | null> {
  const token = extractSessionToken(req);
  if (!token) return null;
  const tokenHash = hashToken(token);

  const cached = memorySessions.get(tokenHash);
  if (cached) {
    if (cached.expiresAtMs > Date.now()) return cached.user;
    memorySessions.delete(tokenHash);
  }

  const row = await withOracleConnection(async (conn, c) => {
    const res = await conn.execute<{
      TX_LOGIN: string;
      ID_USUARIO_SEMAD: number;
      TX_NOME: string;
      CS_PERFIL: AppRole;
      DT_EXPIRACAO: Date;
    }>(
      `SELECT TX_LOGIN, ID_USUARIO_SEMAD, TX_NOME, CS_PERFIL, DT_EXPIRACAO
         FROM ${c.appSchema}.EVT_SESSAO
        WHERE TX_TOKEN_HASH = :tokenHash
          AND DT_EXPIRACAO > SYSTIMESTAMP`,
      { tokenHash }
    );
    return res.rows?.[0] ?? null;
  }, env).catch(() => null);

  if (!row) return null;
  const user: AuthenticatedUser = {
    idUsuario: Number(row.ID_USUARIO_SEMAD),
    login: String(row.TX_LOGIN),
    nome: String(row.TX_NOME || row.TX_LOGIN),
    role: row.CS_PERFIL,
  };
  memorySessions.set(tokenHash, {
    user,
    expiresAtMs: new Date(row.DT_EXPIRACAO).getTime(),
  });
  return user;
}

export async function destroySession(
  req: Request,
  env: Record<string, string | undefined> = process.env
): Promise<void> {
  const token = extractSessionToken(req);
  if (!token) return;
  const tokenHash = hashToken(token);
  memorySessions.delete(tokenHash);
  await withOracleConnection(async (conn, c) => {
    await conn.execute(
      `DELETE FROM ${c.appSchema}.EVT_SESSAO WHERE TX_TOKEN_HASH = :tokenHash`,
      { tokenHash },
      { autoCommit: true }
    );
  }, env).catch(() => undefined);
}

export function requireRole(
  allowed: AppRole[],
  envResolver: EnvResolver = () => process.env
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await getSessionUser(req, envResolver());
      if (!user) {
        return res.status(401).json({
          error: {
            code: "AUTH_REQUIRED",
            message: "Faça login com sua conta institucional para acessar este recurso.",
          },
        });
      }
      if (!allowed.includes(user.role)) {
        return res.status(403).json({
          error: {
            code: "FORBIDDEN",
            message: `Acesso restrito aos perfis: ${allowed.join(", ")}.`,
          },
        });
      }
      (req as Request & { authUser?: AuthenticatedUser }).authUser = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuth(envResolver: EnvResolver = () => process.env) {
  return requireRole(["ADMIN", "OPERADOR", "AUDITOR"], envResolver);
}
