import type { Request, Response } from "express";
import {
  isModuleEnabled,
  type Campaign,
  type ModuleId,
} from "@shared/campaignSchema";
import type { AuthenticatedUser } from "../../auth/oracleAuth";
import type { AuditLogger } from "../../audit/auditLogger";

/**
 * Responds 403 MODULE_DISABLED when the required module is turned off for the campaign.
 */
export function assertModuleEnabled(
  campaign: Campaign,
  moduleId: ModuleId,
  res: Response
): boolean {
  if (isModuleEnabled(campaign, moduleId)) return true;
  res.status(403).json({
    error: {
      code: "MODULE_DISABLED",
      message: `O módulo "${moduleId}" está desativado para este evento.`,
      moduleId,
    },
  });
  return false;
}

export function getAuthUser(req: Request): AuthenticatedUser | undefined {
  return (req as Request & { authUser?: AuthenticatedUser }).authUser;
}

export async function logModularAudit(params: {
  auditLogger?: AuditLogger;
  campaignSlug: string;
  req: Request;
  action: string;
  entity: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  note?: string;
}): Promise<void> {
  if (!params.auditLogger) return;
  await params.auditLogger.log({
    eventSlug: params.campaignSlug,
    user: getAuthUser(params.req),
    action: params.action,
    entity: params.entity,
    entityId: params.entityId,
    req: params.req,
    before: params.before,
    after: params.after,
    note: params.note,
  });
}
