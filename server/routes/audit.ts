import type { Express } from "express";
import type { AuditLogger } from "../audit/auditLogger";
import { requireRole } from "../auth/oracleAuth";

export function registerAuditRoutes(
  app: Express,
  auditLogger: AuditLogger,
  envResolver: () => Record<string, string | undefined> = () => process.env
): void {
  app.get(
    "/api/audit",
    requireRole(["ADMIN", "AUDITOR"], envResolver),
    async (req, res, next) => {
      try {
        const eventSlug = typeof req.query.slug === "string" ? req.query.slug.trim() : undefined;
        const action = typeof req.query.action === "string" ? req.query.action.trim() : undefined;
        const login = typeof req.query.login === "string" ? req.query.login.trim() : undefined;
        const rawLimit = Number(req.query.limit ?? 200);
        const limit = Number.isFinite(rawLimit) ? rawLimit : 200;

        const entries = await auditLogger.query({ eventSlug, action, login, limit });
        return res.json({ count: entries.length, entries });
      } catch (err) {
        next(err);
      }
    }
  );
}
