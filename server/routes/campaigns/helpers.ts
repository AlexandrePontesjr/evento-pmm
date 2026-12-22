import crypto from "node:crypto";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  CampaignParticipantSchema,
  EventPresetIdSchema,
  PartialCampaignModulesSchema,
  PrizeEligibilityFilterSchema,
  PrizeGroupSchema,
  PrizeSchema,
  PrizeTierSchema,
  ThemePackSchema,
  HexColorSchema,
  type Campaign,
} from "@shared/campaignSchema";
import type { ICampaignStore } from "../../storage/campaignStore";
import type { CampaignWsHub } from "../../realtime/wsHub";
import type { AuditLogger } from "../../audit/auditLogger";
import { type EnvResolver } from "../../auth/oracleAuth";

export interface CampaignRouteDeps {
  store: ICampaignStore;
  wsHub?: CampaignWsHub;
  envResolver: EnvResolver;
  auditLogger?: AuditLogger;
}

export const CreateCampaignBodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(64).optional(),
  description: z.string().trim().max(300).optional(),
  eventDate: z.string().trim().max(80).optional(),
  eventLocation: z.string().trim().max(160).optional(),
  maxCapacity: z.number().int().min(1).max(100000).optional(),
  presetId: EventPresetIdSchema.optional(),
  modules: PartialCampaignModulesSchema.optional(),
  checkinMode: z.enum(["disabled", "pre_registered", "open_registration"]).default("pre_registered"),
  requireCheckinForDraw: z.boolean().default(false),
  allowRepeatWinners: z.boolean().default(false),
  showPrizeDisplay: z.boolean().default(true),
  showStageControls: z.boolean().default(true),
  templateId: z.string().trim().optional(),
  theme: ThemePackSchema.optional(),
  prizeGroups: z.array(PrizeGroupSchema).optional(),
  prizes: z.array(PrizeSchema).optional(),
});

export const PatchCampaignBodySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(300).optional(),
  eventDate: z.string().trim().max(80).nullable().optional(),
  eventLocation: z.string().trim().max(160).nullable().optional(),
  maxCapacity: z.number().int().min(1).max(100000).nullable().optional(),
  presetId: EventPresetIdSchema.optional(),
  modules: PartialCampaignModulesSchema.optional(),
  status: z.enum(["draft", "live", "finished"]).optional(),
  checkinMode: z.enum(["disabled", "pre_registered", "open_registration"]).optional(),
  requireCheckinForDraw: z.boolean().optional(),
  allowRepeatWinners: z.boolean().optional(),
  showPrizeDisplay: z.boolean().optional(),
  showStageControls: z.boolean().optional(),
  activePrizeId: z.string().trim().max(64).nullable().optional(),
  activeAvatarId: z.string().trim().max(64).nullable().optional(),
  theme: ThemePackSchema.optional(),
});

export const UploadAssetBodySchema = z.object({
  base64Data: z.string().min(10).max(7_000_000),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]),
});

export const PutParticipantsBodySchema = z.object({
  participants: z.array(CampaignParticipantSchema).max(5000),
  resetDraws: z.boolean().default(false),
});

export const AddParticipantBodySchema = CampaignParticipantSchema.omit({ numero: true }).extend({
  numero: z.number().int().positive().optional(),
});

export const PatchParticipantBodySchema = z.object({
  nome: z.string().trim().min(1).max(160).optional(),
  setor: z.string().trim().max(100).optional(),
  cargo: z.string().trim().max(100).optional(),
  peso: z.number().int().min(1).max(20).optional(),
  pronuncia: z.string().trim().max(160).optional(),
  checkedIn: z.boolean().optional(),
});

export const CreatePrizeBodySchema = PrizeSchema.omit({ id: true, order: true }).extend({
  id: z.string().trim().min(1).max(64).optional(),
  order: z.number().int().min(0).optional(),
  setAsActive: z.boolean().optional(),
});

export const PatchPrizeBodySchema = PrizeSchema.partial()
  .omit({ id: true })
  .extend({
    groupId: z.string().trim().max(64).nullable().optional(),
  });

export const BulkImportPrizeItemSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(260).optional(),
  tier: PrizeTierSchema.optional(),
  groupId: z.string().trim().max(64).optional(),
  groupName: z.string().trim().max(80).optional(),
  quantity: z.number().int().min(1).max(500).default(1),
  sponsorName: z.string().trim().max(100).optional(),
  eligibilityFilter: PrizeEligibilityFilterSchema.optional(),
});

export const BulkImportPrizesBodySchema = z.object({
  prizes: z.array(BulkImportPrizeItemSchema).max(1000),
  mode: z.enum(["append", "replace"]).default("append"),
  defaultGroupId: z.string().trim().max(64).optional(),
  defaultTier: PrizeTierSchema.default("standard"),
});

export const CreatePrizeGroupBodySchema = z.object({
  name: z.string().trim().min(1, "Informe o nome do grupo.").max(80),
  color: HexColorSchema.optional(),
  defaultTier: PrizeTierSchema.default("standard"),
  order: z.number().int().min(0).optional(),
});

export const PatchPrizeGroupBodySchema = z.object({
  name: z.string().trim().min(1, "Informe o nome do grupo.").max(80).optional(),
  color: HexColorSchema.nullable().optional(),
  defaultTier: PrizeTierSchema.optional(),
  order: z.number().int().min(0).optional(),
});

export const PromoteTemplateBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(260).default(""),
  tags: z.array(z.string().trim().min(1).max(32)).max(8).default([]),
});

export const ExecuteDrawBodySchema = z.object({
  prizeId: z.string().trim().max(64).optional(),
  announcementScript: z.string().trim().max(600).optional(),
});

export function pickWeightedCryptoParticipant<T extends { peso: number }>(pool: T[]): T {
  const totalWeight = pool.reduce((sum, item) => sum + Math.max(1, item.peso || 1), 0);
  let target = crypto.randomInt(0, totalWeight);
  for (const item of pool) {
    target -= Math.max(1, item.peso || 1);
    if (target < 0) return item;
  }
  return pool[pool.length - 1];
}

export function sanitizeCampaignForPublic(campaign: Campaign) {
  return campaign;
}

export function sendCampaignError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ error: { code, message } });
}

/**
 * Loads the campaign by `:slug`, responding 404 if missing.
 */
export async function requireCampaign(
  req: Request,
  res: Response,
  deps: CampaignRouteDeps
): Promise<Campaign | null> {
  const existing = await deps.store.getCampaignBySlug(req.params.slug);
  if (!existing) {
    sendCampaignError(res, 404, "NOT_FOUND", "Campanha não encontrada.");
    return null;
  }
  return existing;
}
