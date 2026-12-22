import { z } from "zod";

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;
export const HEX_COLOR_PATTERN = /^#([0-9a-fA-F]{6})$/;
export const PIN_PATTERN = /^[0-9]{4,8}$/;

export const HexColorSchema = z
  .string()
  .trim()
  .regex(HEX_COLOR_PATTERN, "Cor deve estar no formato #RRGGBB");

export const BackdropStyleSchema = z.enum([
  "christmas",
  "institutional",
  "celebration",
  "minimal",
  "confra_gala",
  "natal_guirlanda",
  "brinde_dourado",
]);
export type BackdropStyle = z.infer<typeof BackdropStyleSchema>;

export const UiStyleSchema = z.enum([
  "clay",
  "corporate",
  "neon",
  "minimal",
  "gala",
  "natal_luxo",
  "editorial_gold",
]);
export type UiStyle = z.infer<typeof UiStyleSchema>;

export function isDarkUiStyle(uiStyle?: UiStyle): boolean {
  return uiStyle === "neon" || uiStyle === "gala" || uiStyle === "natal_luxo";
}

export const StageTypeSchema = z.enum([
  "gift_box_3d",
  "crystal_ball_3d",
  "wheel_3d",
  "corporate_stage",
]);
export type StageType = z.infer<typeof StageTypeSchema>;

export const AvatarModeSchema = z.enum([
  "rotating",
  "botelinho",
  "secret",
  "custom",
  "none",
]);
export type AvatarMode = z.infer<typeof AvatarModeSchema>;

export const VoiceSlotSchema = z.enum(["default", "secret", "renato", "beatriz"]);
export type VoiceSlot = z.infer<typeof VoiceSlotSchema>;

export const VoiceToneSchema = z.enum([
  "festive",
  "institutional",
  "affectionate",
  "energetic",
  "humorous",
]);
export type VoiceTone = z.infer<typeof VoiceToneSchema>;

export const CheckinModeSchema = z.enum([
  "disabled",
  "pre_registered",
  "open_registration",
]);
export type CheckinMode = z.infer<typeof CheckinModeSchema>;

export const CampaignStatusSchema = z.enum(["draft", "live", "finished"]);
export type CampaignStatus = z.infer<typeof CampaignStatusSchema>;

export const TransparencyCardSchema = z.object({
  title: z.string().trim().min(1).max(60),
  description: z.string().trim().min(1).max(240),
});
export type TransparencyCard = z.infer<typeof TransparencyCardSchema>;

export const ThemeBrandingSchema = z.object({
  eventTitle: z.string().trim().min(1).max(100),
  accentText: z.string().trim().max(50).default(""),
  titleSuffix: z.string().trim().max(60).default(""),
  subtitle: z.string().trim().max(180).default(""),
  yearBadge: z.string().trim().max(12).default("2026"),
  footerEyebrow: z.string().trim().max(60).default("Desenvolvido por"),
  footerMeta: z.string().trim().max(80).default("DSTI / SEMAD"),
  logoUrl: z.string().trim().max(500).default("/pmm.svg"),
  bannerUrl: z.string().trim().max(500).optional(),
});
export type ThemeBranding = z.infer<typeof ThemeBrandingSchema>;

export const ThemePaletteSchema = z.object({
  primary: HexColorSchema.default("#1e7880"),
  secondary: HexColorSchema.default("#e45a67"),
  accent: HexColorSchema.default("#f6a429"),
  background: HexColorSchema.default("#fdf3e3"),
  backgroundEnd: HexColorSchema.default("#f6e4ca"),
  surface: HexColorSchema.default("#fffdf9"),
  foreground: HexColorSchema.default("#18364a"),
  confettiColors: z.array(HexColorSchema).min(2).max(10).default([
    "#ffc845",
    "#f27d89",
    "#1e7880",
    "#5cc4c6",
    "#f6a429",
    "#4f92c9",
  ]),
  giftBoxColor: HexColorSchema.default("#e45a67"),
  giftRibbonColor: HexColorSchema.default("#ffd447"),
  fairyLightColors: z.array(HexColorSchema).min(2).max(6).default([
    "#1fc0d2",
    "#ffc633",
    "#f74e6c",
    "#4cd4df",
  ]),
});
export type ThemePalette = z.infer<typeof ThemePaletteSchema>;

export const ThemeStageSchema = z.object({
  uiStyle: UiStyleSchema.default("clay"),
  stageType: StageTypeSchema.default("gift_box_3d"),
  backdropStyle: BackdropStyleSchema.default("christmas"),
  showFairyLights: z.boolean().default(true),
  avatarMode: AvatarModeSchema.default("rotating"),
  activeAvatarId: z.string().trim().max(64).optional(),
  avatarPool: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
  drawsPerAvatar: z.number().int().min(1).max(20).optional(),
  spinTickDelayMs: z.number().int().min(30).max(250).default(75),
  openingDurationMs: z.number().int().min(400).max(5000).default(1600),
});
export type ThemeStage = z.infer<typeof ThemeStageSchema>;

export const ThemeVoiceSchema = z.object({
  tone: VoiceToneSchema.default("festive"),
  voiceSlot: VoiceSlotSchema.default("default"),
  customVoiceId: z.string().trim().max(64).optional(),
  openingMessage: z.string().trim().max(1200).default(""),
  announcementTemplates: z.array(z.string().trim().min(3).max(320)).min(1).max(12).default([
    "Ebaaa! Parabéns, {{nome}}! Você ganhou {{premio}}!",
    "Uhuuu! Que alegria! O grande sorteado foi {{nome}}! Parabéns!",
    "Aêêê! Muitos parabéns, {{nome}}! Que momento incrível!",
  ]),
  absentTemplates: z.array(z.string().trim().min(3).max(320)).min(1).max(8).default([
    "Poxa, {{nome}} não está por aqui agora! Vamos girar a sorte de novo para {{premio}}!",
    "Quem não veio perdeu a vez! Re-sorteando {{premio}} agora mesmo!",
  ]),
  pronunciationGlossary: z.record(z.string().trim().min(1).max(40), z.string().trim().min(1).max(100)).default({
    DSTI: "Dê ésse tê í",
    SEMAD: "Semádi",
  }),
});
export type ThemeVoice = z.infer<typeof ThemeVoiceSchema>;

export const PhotoboothWatermarkPositionSchema = z.enum([
  "bottom-right",
  "bottom-left",
  "bottom-center",
  "top-right",
]);
export type PhotoboothWatermarkPosition = z.infer<typeof PhotoboothWatermarkPositionSchema>;

export const PhotoboothInstagramFormatSchema = z.enum([
  "original",
  "feed",
  "story",
  "square",
]);
export type PhotoboothInstagramFormat = z.infer<typeof PhotoboothInstagramFormatSchema>;

export const ThemePhotoboothSchema = z.object({
  watermarkEnabled: z.boolean().default(true),
  watermarkText: z.string().trim().max(60).default("Confra SEMAD"),
  watermarkSubtitle: z.string().trim().max(40).default(""),
  watermarkShowLogo: z.boolean().default(true),
  watermarkPosition: PhotoboothWatermarkPositionSchema.default("bottom-right"),
  instagramHandle: z.string().trim().max(40).default(""),
  instagramHashtags: z.string().trim().max(160).default("#ConfraSEMAD #SEMAD2026"),
  instagramCaption: z
    .string()
    .trim()
    .max(280)
    .default("Registro especial na Cabine de Avatar da Confra SEMAD!"),
  albumPublic: z.boolean().default(true),
  albumLocked: z.boolean().default(false),
});
export type ThemePhotoboothConfig = z.infer<typeof ThemePhotoboothSchema>;

export const ThemePackSchema = z.object({
  branding: ThemeBrandingSchema,
  palette: ThemePaletteSchema,
  stage: ThemeStageSchema,
  voice: ThemeVoiceSchema,
  photobooth: ThemePhotoboothSchema.optional(),
  transparencyCards: z.array(TransparencyCardSchema).max(6).default([
    {
      title: "Mesma chance",
      description: "Sorteador digital criptográfico que trata todos os bilhetes elegíveis de forma justa.",
    },
    {
      title: "Zero interferência",
      description: "Ao clicar em Sortear, a escolha já é registrada com hash de auditoria.",
    },
    {
      title: "Sem repetições",
      description: "Participante premiado vai direto para o placar e dá vez aos colegas.",
    },
    {
      title: "Tudo ao vivo",
      description: "Nada combinado antes: tudo é decidido na hora, na frente de todos.",
    },
  ]),
});
export type ThemePack = z.infer<typeof ThemePackSchema>;

export function resolveThemePhotoboothConfig(
  theme?: Pick<ThemePack, "branding" | "photobooth"> | null
): ThemePhotoboothConfig {
  const parsed = ThemePhotoboothSchema.parse(theme?.photobooth ?? {});
  const subtitle = parsed.watermarkSubtitle.trim() || theme?.branding?.yearBadge?.trim() || "";
  return {
    ...parsed,
    watermarkSubtitle: subtitle,
  };
}

export function normalizeInstagramHandle(raw?: string): string {
  const trimmed = (raw ?? "").trim().replace(/\s+/g, "");
  if (!trimmed) return "";
  return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
}

export function buildInstagramShareText(
  cfg: Pick<ThemePhotoboothConfig, "instagramCaption" | "instagramHandle" | "instagramHashtags">
): string {
  const parts: string[] = [];
  const caption = cfg.instagramCaption.trim();
  const handle = normalizeInstagramHandle(cfg.instagramHandle);
  const hashtags = cfg.instagramHashtags.trim();
  if (caption) parts.push(caption);
  if (handle) parts.push(handle);
  if (hashtags) parts.push(hashtags);
  return parts.join("\n\n");
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function channelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Ensures foreground text has at least WCAG AA (4.5:1) contrast against
 * both surface and background colors, falling back to high-contrast ink.
 */
export function enforceReadablePalette(palette: ThemePalette): ThemePalette {
  const safe = { ...palette };
  const bgRatio = contrastRatio(safe.foreground, safe.background);
  const surfaceRatio = contrastRatio(safe.foreground, safe.surface);

  if (bgRatio < 4.5 || surfaceRatio < 4.5) {
    const surfaceLum = relativeLuminance(safe.surface);
    safe.foreground = surfaceLum > 0.45 ? "#142638" : "#f8fafc";
  }
  return safe;
}
