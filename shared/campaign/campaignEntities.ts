import { z } from "zod";
import {
  BackdropStyleSchema,
  CampaignStatusSchema,
  CheckinModeSchema,
  HexColorSchema,
  SLUG_PATTERN,
  StageTypeSchema,
  ThemePackSchema,
  UiStyleSchema,
  VoiceSlotSchema,
} from "./themeSchema";
import { PrizeGroupSchema, PrizeSchema, PrizeTierSchema, type Prize } from "./prizeHelpers";
import {
  CampaignModulesSchema,
  EventPresetIdSchema,
  ModuleIdSchema,
  listEnabledModuleIds,
  resolveCampaignModules,
} from "./modulesSchema";
import {
  AccessibilityNeedsSchema,
  BuffetShiftSchema,
  BuffetVoucherSchema,
  CeremonialAuthoritySchema,
  CeremonialScriptItemSchema,
  CertificateRecordSchema,
  CompanionSchema,
  EventSessionSchema,
  LuckyNumberRecordSchema,
  NpsResponseSchema,
  ParticipantCategorySchema,
} from "./modularEntities";

export const CustomAvatarSchema = z.object({
  id: z.string().trim().min(1).max(64),
  displayName: z.string().trim().min(1).max(80),
  modelPath: z.string().trim().min(1).max(500),
  previewImageUrl: z.string().trim().max(500).optional(),
  voiceSlot: VoiceSlotSchema.default("default"),
  customVoiceId: z.string().trim().max(64).optional(),
  hasEmbeddedAnimations: z.boolean().default(false),
  hasMixamoRig: z.boolean().default(true),
  source: z.enum(["ai_pipeline", "glb_upload"]).default("glb_upload"),
  createdAt: z.string(),
});
export type CustomAvatar = z.infer<typeof CustomAvatarSchema>;

export const AvatarJobStatusSchema = z.enum([
  "awaiting_2d",
  "ready_for_approval",
  "generating_3d",
  "rigging",
  "downloading",
  "completed",
  "failed",
]);
export type AvatarJobStatus = z.infer<typeof AvatarJobStatusSchema>;

export const AvatarJobSchema = z.object({
  id: z.string().trim().min(1).max(64),
  campaignSlug: z.string().trim().min(1).max(64),
  displayName: z.string().trim().min(1).max(80),
  voiceSlot: VoiceSlotSchema.default("default"),
  customVoiceId: z.string().trim().max(64).optional(),
  status: AvatarJobStatusSchema,
  progress: z.number().int().min(0).max(100).default(0),
  stageMessage: z.string().max(200).default(""),
  sourceImageUrl: z.string().max(500).optional(),
  previewImageUrl: z.string().max(500).optional(),
  tripoModelTaskId: z.string().max(128).optional(),
  tripoRigTaskId: z.string().max(128).optional(),
  avatar: CustomAvatarSchema.optional(),
  error: z.string().max(500).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AvatarJob = z.infer<typeof AvatarJobSchema>;

export const ShirtSizeSchema = z.enum(["PP", "P", "M", "G", "GG", "XG", "XGG", "NAO_QUERO"]);
export type ShirtSize = z.infer<typeof ShirtSizeSchema>;

export const ShirtFitSchema = z.enum(["UNISSEX", "BABY_LOOK", "NAO_APLICAVEL"]);
export type ShirtFit = z.infer<typeof ShirtFitSchema>;

export const AppRoleSchema = z.enum(["ADMIN", "OPERADOR", "AUDITOR"]);
export type AppRole = z.infer<typeof AppRoleSchema>;

export const CampaignParticipantSchema = z.object({
  numero: z.number().int().positive(),
  nome: z.string().trim().min(1).max(160),
  setor: z.string().trim().max(100).optional(),
  cargo: z.string().trim().max(100).optional(),
  peso: z.number().int().min(1).max(20).default(1),
  pronuncia: z.string().trim().max(160).optional(),
  cpf: z.string().trim().max(20).optional(),
  matricula: z.string().trim().max(30).optional(),
  email: z.string().trim().max(160).optional(),
  telefone: z.string().trim().max(30).optional(),
  tamanhoBlusa: ShirtSizeSchema.optional(),
  modelagemBlusa: ShirtFitSchema.optional(),
  possuiAlergia: z.boolean().optional(),
  alergiaIntolerancia: z.string().trim().max(500).optional(),
  restricaoAlimentar: z.string().trim().max(500).optional(),
  possuiAcompanhante: z.boolean().optional(),
  nomeAcompanhante: z.string().trim().max(160).optional(),
  observacoes: z.string().trim().max(600).optional(),
  origemCadastro: z.enum(["importacao_log", "pre_formulario", "checkin_avulso", "operador", "csv"]).optional(),
  consentimentoLgpd: z.boolean().optional(),
  consentimentoLgpdAt: z.string().optional(),
  preFormularioEm: z.string().optional(),
  checkedIn: z.boolean().default(false),
  checkedInAt: z.string().optional(),
  categoria: ParticipantCategorySchema.optional(),
  mesa: z.string().trim().max(40).optional(),
  badgeCode: z.string().trim().max(40).optional(),
  badgePrinted: z.boolean().optional(),
  badgePrintedAt: z.string().optional(),
  acompanhantes: z.array(CompanionSchema).max(10).optional(),
  acessibilidade: AccessibilityNeedsSchema.optional(),
  kitRetirado: z.boolean().optional(),
  kitRetiradoAt: z.string().optional(),
  numeroSorte: z.string().trim().max(32).optional(),
});
export type CampaignParticipant = z.infer<typeof CampaignParticipantSchema>;

export const DrawRecordSchema = z.object({
  id: z.string().trim().min(1).max(64),
  prizeId: z.string().trim().max(64).optional(),
  prizeTitle: z.string().trim().max(120).optional(),
  prizeTier: PrizeTierSchema.optional(),
  prizeGroupId: z.string().trim().max(64).optional(),
  prizeGroupName: z.string().trim().max(80).optional(),
  sponsorName: z.string().trim().max(100).optional(),
  participantNumero: z.number().int().positive(),
  participantNome: z.string().trim().min(1).max(160),
  participantSetor: z.string().trim().max(100).optional(),
  status: z.enum(["confirmed", "absent"]).default("confirmed"),
  drawnAt: z.string(),
  absentAt: z.string().optional(),
  auditHash: z.string().trim().min(8).max(128),
  announcementScript: z.string().trim().max(600).optional(),
  participantLuckyNumber: z.string().trim().max(32).optional(),
});
export type DrawRecord = z.infer<typeof DrawRecordSchema>;

export const CampaignSchema = z.object({
  id: z.string().trim().min(1).max(64),
  slug: z.string().trim().regex(SLUG_PATTERN, "Slug deve conter apenas letras minúsculas, números e hífens"),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).optional(),
  status: CampaignStatusSchema.default("live"),
  checkinMode: CheckinModeSchema.default("pre_registered"),
  requireCheckinForDraw: z.boolean().default(false),
  allowRepeatWinners: z.boolean().default(false),
  showPrizeDisplay: z.boolean().default(true),
  showStageControls: z.boolean().default(true),
  activePrizeId: z.string().trim().max(64).optional(),
  activeAvatarId: z.string().trim().max(64).optional(),
  eventDate: z.string().trim().max(80).optional(),
  eventLocation: z.string().trim().max(160).optional(),
  maxCapacity: z.number().int().min(1).max(100000).optional(),
  presetId: EventPresetIdSchema.optional(),
  modules: CampaignModulesSchema.optional(),
  theme: ThemePackSchema,
  prizeGroups: z.array(PrizeGroupSchema).default([]),
  prizes: z.array(PrizeSchema).default([]),
  participants: z.array(CampaignParticipantSchema).default([]),
  draws: z.array(DrawRecordSchema).default([]),
  buffetShifts: z.array(BuffetShiftSchema).optional(),
  buffetVouchers: z.array(BuffetVoucherSchema).optional(),
  luckyNumbers: z.array(LuckyNumberRecordSchema).optional(),
  sessions: z.array(EventSessionSchema).optional(),
  ceremonialAuthorities: z.array(CeremonialAuthoritySchema).optional(),
  ceremonialScript: z.array(CeremonialScriptItemSchema).optional(),
  certificates: z.array(CertificateRecordSchema).optional(),
  npsResponses: z.array(NpsResponseSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Campaign = z.infer<typeof CampaignSchema>;

export const CampaignSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  description: z.string().optional(),
  status: CampaignStatusSchema,
  checkinMode: CheckinModeSchema,
  eventDate: z.string().optional(),
  eventLocation: z.string().optional(),
  maxCapacity: z.number().int().optional(),
  presetId: EventPresetIdSchema.optional(),
  activeModules: z.array(ModuleIdSchema).optional(),
  enabledModuleCount: z.number().int().optional(),
  participantCount: z.number().int(),
  checkedInCount: z.number().int(),
  prizeCount: z.number().int(),
  confirmedDrawCount: z.number().int(),
  themePreview: z.object({
    primary: HexColorSchema,
    secondary: HexColorSchema,
    accent: HexColorSchema,
    background: HexColorSchema,
    uiStyle: UiStyleSchema,
    stageType: StageTypeSchema,
    backdropStyle: BackdropStyleSchema,
    eventTitle: z.string(),
    accentText: z.string(),
    yearBadge: z.string(),
    logoUrl: z.string(),
  }),
  updatedAt: z.string(),
});
export type CampaignSummary = z.infer<typeof CampaignSummarySchema>;

export const CampaignTemplateSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(260),
  tags: z.array(z.string().trim().min(1).max(32)).max(8).default([]),
  theme: ThemePackSchema,
  samplePrizeGroups: z.array(PrizeGroupSchema).default([]),
  samplePrizes: z.array(PrizeSchema).default([]),
  sourceCampaignSlug: z.string().optional(),
  createdAt: z.string(),
});
export type CampaignTemplate = z.infer<typeof CampaignTemplateSchema>;

export function slugifyCampaignName(input: string): string {
  const base = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
  return base.length >= 3 ? base : `sorteio-${Date.now().toString(36).slice(-4)}`;
}

/**
 * Filters participants eligible for the next draw based on campaign rules
 * and optional prize-specific eligibility filter.
 */
export function getEligibleParticipants(
  campaign: Pick<Campaign, "participants" | "draws" | "allowRepeatWinners" | "requireCheckinForDraw">,
  prize?: Prize | null
): CampaignParticipant[] {
  const excludedNumbers = new Set<number>();
  for (const draw of campaign.draws) {
    if (draw.status === "confirmed" && !campaign.allowRepeatWinners) {
      excludedNumbers.add(draw.participantNumero);
    }
    if (draw.status === "absent" && prize && draw.prizeId === prize.id) {
      excludedNumbers.add(draw.participantNumero);
    }
  }

  const mustCheckIn = Boolean(campaign.requireCheckinForDraw || prize?.eligibilityFilter?.requireCheckin);
  const requiredSector = prize?.eligibilityFilter?.sector?.trim().toLowerCase();

  return campaign.participants.filter((p) => {
    if (excludedNumbers.has(p.numero)) return false;
    if (mustCheckIn && !p.checkedIn) return false;
    if (requiredSector) {
      const pSector = (p.setor ?? "").trim().toLowerCase();
      if (!pSector || pSector !== requiredSector) return false;
    }
    return true;
  });
}

export function interpolateAnnouncementTemplate(
  template: string,
  vars: {
    nome: string;
    premio?: string;
    setor?: string;
    patrocinador?: string;
    evento?: string;
  }
): string {
  return template
    .replace(/\{\{\s*nome\s*\}\}/gi, vars.nome)
    .replace(/\{\{\s*premio\s*\}\}/gi, vars.premio || "o prêmio especial")
    .replace(/\{\{\s*setor\s*\}\}/gi, vars.setor || "")
    .replace(/\{\{\s*patrocinador\s*\}\}/gi, vars.patrocinador || "")
    .replace(/\{\{\s*evento\s*\}\}/gi, vars.evento || "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function buildCampaignSummary(campaign: Campaign): CampaignSummary {
  const effectiveModules = resolveCampaignModules(campaign);
  const activeModules = listEnabledModuleIds(effectiveModules);
  return {
    id: campaign.id,
    slug: campaign.slug,
    name: campaign.name,
    description: campaign.description,
    status: campaign.status,
    checkinMode: campaign.checkinMode,
    eventDate: campaign.eventDate,
    eventLocation: campaign.eventLocation,
    maxCapacity: campaign.maxCapacity,
    presetId: campaign.presetId,
    activeModules,
    enabledModuleCount: activeModules.length,
    participantCount: campaign.participants.length,
    checkedInCount: campaign.participants.filter((p) => p.checkedIn).length,
    prizeCount: campaign.prizes.reduce((acc, p) => acc + p.quantity, 0),
    confirmedDrawCount: campaign.draws.filter((d) => d.status === "confirmed").length,
    themePreview: {
      primary: campaign.theme.palette.primary,
      secondary: campaign.theme.palette.secondary,
      accent: campaign.theme.palette.accent,
      background: campaign.theme.palette.background,
      uiStyle: campaign.theme.stage.uiStyle,
      stageType: campaign.theme.stage.stageType,
      backdropStyle: campaign.theme.stage.backdropStyle,
      eventTitle: campaign.theme.branding.eventTitle,
      accentText: campaign.theme.branding.accentText,
      yearBadge: campaign.theme.branding.yearBadge,
      logoUrl: campaign.theme.branding.logoUrl,
    },
    updatedAt: campaign.updatedAt,
  };
}
