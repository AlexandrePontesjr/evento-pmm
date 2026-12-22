import type { Express, NextFunction, Request, Response } from "express";
import { z } from "zod";
import { AppRoleSchema } from "@shared/campaignSchema";
import {
  authenticateOracleUser,
  clearSessionCookie,
  createSession,
  destroySession,
  getSessionUser,
  requireRole,
  setSessionCookie,
  type AuthenticatedUser,
  type EnvResolver,
} from "../auth/oracleAuth";
import { getOracleConfig, withOracleConnection } from "../db/oraclePool";
import { GeoPayloadSchema, type AuditLogger } from "../audit/auditLogger";
import { createFixedWindowRateLimiter } from "../http/rateLimit";

const LoginBodySchema = z.object({
  login: z.string().trim().min(2, "Informe o login.").max(60),
  password: z.string().min(1, "Informe a senha.").max(128),
  geo: GeoPayloadSchema.optional(),
});

const UpsertUserRoleSchema = z.object({
  login: z.string().trim().min(2).max(60),
  nome: z.string().trim().max(200).optional(),
  role: AppRoleSchema,
  ativo: z.boolean().default(true),
});

const loginLimiter = createFixedWindowRateLimiter({ maxRequests: 20, windowMs: 60_000 });

async function handleAuthMe(req: Request, res: Response, next: NextFunction, envResolver: EnvResolver) {
  try {
    const env = envResolver();
    const user = await getSessionUser(req, env);
    return res.json({
      authenticated: Boolean(user),
      user: user ?? undefined,
      oracleEnabled: getOracleConfig(env).enabled,
    });
  } catch (err) {
    next(err);
  }
}

async function handleAuthLogin(
  req: Request,
  res: Response,
  next: NextFunction,
  auditLogger: AuditLogger,
  envResolver: EnvResolver
) {
  try {
    const ip = String(req.ip || req.socket.remoteAddress || "unknown");
    const limited = loginLimiter.consume(ip);
    if (limited.limited) {
      res.setHeader("Retry-After", String(limited.retryAfterSec));
      return res.status(429).json({
        error: { code: "RATE_LIMITED", message: "Muitas tentativas de login. Aguarde alguns segundos." },
      });
    }
    const parsed = LoginBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: "INVALID_LOGIN_PAYLOAD", message: parsed.error.issues[0]?.message ?? "Dados de login inválidos." },
      });
    }
    const env = envResolver();
    const authResult = await authenticateOracleUser(parsed.data.login, parsed.data.password, ip, env);
    if (!authResult.ok) {
      await auditLogger.log({
        action: "AUTH_LOGIN_FAILED",
        entity: "USUARIO",
        entityId: parsed.data.login.toUpperCase(),
        req,
        geo: parsed.data.geo,
        note: authResult.code,
      });
      return res.status(authResult.status).json({ error: { code: authResult.code, message: authResult.message } });
    }
    const token = await createSession(authResult.user, ip, String(req.headers["user-agent"] || ""), env);
    setSessionCookie(res, token, req.protocol === "https");
    await auditLogger.log({
      user: authResult.user,
      action: "AUTH_LOGIN_SUCCESS",
      entity: "USUARIO",
      entityId: authResult.user.login,
      req,
      geo: parsed.data.geo,
    });
    return res.json({ ok: true, user: authResult.user });
  } catch (err) {
    next(err);
  }
}

async function handleAuthLogout(
  req: Request,
  res: Response,
  next: NextFunction,
  auditLogger: AuditLogger,
  envResolver: EnvResolver
) {
  try {
    const env = envResolver();
    const user = await getSessionUser(req, env);
    await destroySession(req, env);
    clearSessionCookie(res);
    if (user) {
      await auditLogger.log({ user, action: "AUTH_LOGOUT", entity: "USUARIO", entityId: user.login, req });
    }
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function handleListAdminUsers(_req: Request, res: Response, next: NextFunction, envResolver: EnvResolver) {
  try {
    const rows = await withOracleConnection(async (conn, c) => {
      const result = await conn.execute<{
        ID_USUARIO_PERFIL: number;
        TX_LOGIN: string;
        TX_NOME?: string;
        CS_PERFIL: string;
        FL_ATIVO: number;
        DT_CRIACAO: Date;
      }>(
        `SELECT ID_USUARIO_PERFIL, TX_LOGIN, TX_NOME, CS_PERFIL, FL_ATIVO, DT_CRIACAO
           FROM ${c.appSchema}.EVT_USUARIO_PERFIL ORDER BY TX_LOGIN`
      );
      return (result.rows ?? []).map((r) => ({
        id: Number(r.ID_USUARIO_PERFIL),
        login: r.TX_LOGIN,
        nome: r.TX_NOME ?? undefined,
        role: r.CS_PERFIL,
        ativo: Number(r.FL_ATIVO) === 1,
        createdAt: new Date(r.DT_CRIACAO).toISOString(),
      }));
    }, envResolver());
    return res.json({ users: rows ?? [] });
  } catch (err) {
    next(err);
  }
}

async function handleUpsertAdminUser(
  req: Request,
  res: Response,
  next: NextFunction,
  auditLogger: AuditLogger,
  envResolver: EnvResolver
) {
  try {
    const parsed = UpsertUserRoleSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: "INVALID_USER_PAYLOAD", message: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      });
    }
    const login = parsed.data.login.toUpperCase();
    const updated = await withOracleConnection(async (conn, c) => {
      await conn.execute(
        `MERGE INTO ${c.appSchema}.EVT_USUARIO_PERFIL dest
         USING (SELECT :login AS TX_LOGIN FROM DUAL) src
         ON (UPPER(dest.TX_LOGIN) = src.TX_LOGIN)
         WHEN MATCHED THEN
           UPDATE SET TX_NOME = NVL(:nome, dest.TX_NOME), CS_PERFIL = :role, FL_ATIVO = :ativo, DT_ATUALIZACAO = SYSTIMESTAMP
         WHEN NOT MATCHED THEN
           INSERT (TX_LOGIN, TX_NOME, CS_PERFIL, FL_ATIVO) VALUES (:login, :nome, :role, :ativo)`,
        { login, nome: parsed.data.nome ?? null, role: parsed.data.role, ativo: parsed.data.ativo ? 1 : 0 },
        { autoCommit: true }
      );
      return true;
    }, envResolver());
    if (!updated) {
      return res.status(503).json({ error: { code: "ORACLE_NOT_CONFIGURED", message: "Oracle não configurado." } });
    }
    await auditLogger.log({
      user: (req as Request & { authUser?: AuthenticatedUser }).authUser,
      action: "ADMIN_USER_ROLE_UPSERT",
      entity: "EVT_USUARIO_PERFIL",
      entityId: login,
      req,
      after: { login, role: parsed.data.role, ativo: parsed.data.ativo },
    });
    return res.json({ ok: true, login, role: parsed.data.role, ativo: parsed.data.ativo });
  } catch (err) {
    next(err);
  }
}

async function handleDeleteAdminUser(
  req: Request,
  res: Response,
  next: NextFunction,
  auditLogger: AuditLogger,
  envResolver: EnvResolver
) {
  try {
    const login = req.params.login.trim().toUpperCase();
    const done = await withOracleConnection(async (conn, c) => {
      await conn.execute(
        `DELETE FROM ${c.appSchema}.EVT_USUARIO_PERFIL WHERE UPPER(TX_LOGIN) = :login`,
        { login },
        { autoCommit: true }
      );
      return true;
    }, envResolver());
    if (!done) {
      return res.status(503).json({ error: { code: "ORACLE_NOT_CONFIGURED", message: "Oracle não configurado." } });
    }
    await auditLogger.log({
      user: (req as Request & { authUser?: AuthenticatedUser }).authUser,
      action: "ADMIN_USER_ROLE_DELETE",
      entity: "EVT_USUARIO_PERFIL",
      entityId: login,
      req,
    });
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export function registerOracleAuthRoutes(
  app: Express,
  auditLogger: AuditLogger,
  envResolver: EnvResolver = () => process.env
): void {
  const adminOnly = requireRole(["ADMIN"], envResolver);
  app.get("/api/auth/me", (req, res, next) => handleAuthMe(req, res, next, envResolver));
  app.post("/api/auth/login", (req, res, next) => handleAuthLogin(req, res, next, auditLogger, envResolver));
  app.post("/api/auth/logout", (req, res, next) => handleAuthLogout(req, res, next, auditLogger, envResolver));
  app.get("/api/admin/users", adminOnly, (req, res, next) => handleListAdminUsers(req, res, next, envResolver));
  app.post("/api/admin/users", adminOnly, (req, res, next) => handleUpsertAdminUser(req, res, next, auditLogger, envResolver));
  app.delete("/api/admin/users/:login", adminOnly, (req, res, next) => handleDeleteAdminUser(req, res, next, auditLogger, envResolver));
}
