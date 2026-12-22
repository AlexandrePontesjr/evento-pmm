import type { Express } from "express";
import type { ICampaignStore } from "../storage/campaignStore";
import type { CampaignWsHub } from "../realtime/wsHub";
import type { EnvResolver } from "../auth/oracleAuth";
import type { AuditLogger } from "../audit/auditLogger";
import { type CampaignRouteDeps } from "./campaigns/helpers";
import { registerCampaignCrudRoutes } from "./campaigns/crudRoutes";
import { registerCampaignParticipantRoutes } from "./campaigns/participantRoutes";
import { registerCampaignPrizeRoutes } from "./campaigns/prizeRoutes";
import { registerCampaignDrawRoutes } from "./campaigns/drawRoutes";

/**
 * Registers all campaign, participant, prize, and draw API routes.
 */
export function registerCampaignRoutes(
  app: Express,
  store: ICampaignStore,
  wsHub?: CampaignWsHub,
  envResolver: EnvResolver = () => process.env,
  auditLogger?: AuditLogger
): void {
  const deps: CampaignRouteDeps = { store, wsHub, envResolver, auditLogger };
  registerCampaignCrudRoutes(app, deps);
  registerCampaignParticipantRoutes(app, deps);
  registerCampaignPrizeRoutes(app, deps);
  registerCampaignDrawRoutes(app, deps);
}
