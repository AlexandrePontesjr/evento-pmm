import { z } from "zod";
import {
  ElevenLabsVoiceSettingsSchema,
  type ElevenLabsVoiceSettingsOverride,
} from "../elevenlabsTts";
export const PHOTOBOOTH_STYLE_IDS = ["clay", "pixar", "anime", "sticker", "hero"] as const;
export type PhotoboothStyleId = (typeof PHOTOBOOTH_STYLE_IDS)[number];

export const DEFAULT_PHOTOBOOTH_MODEL = "gemini-3.1-flash-image";
export const SAFE_ID_PATTERN = /^[A-Za-z0-9_.-]{8,64}$/;
export const SAFE_MODEL_ID_PATTERN = /^[A-Za-z0-9_.-]{4,64}$/;
export const ACCOUNT_ID_PATTERN = /^[a-z0-9_-]{6,64}$/i;
export const MAX_ACCOUNTS_PER_SERVICE = 20;
export const SAFE_STYLE_EXAMPLE_URL_PATTERN = /^\/uploads\/photobooth-examples\/[a-z0-9._-]+$/i;

export const DEFAULT_STYLE_EXAMPLE_URLS: Record<PhotoboothStyleId, string> = {
  clay: "/photobooth-examples/clay.jpg",
  pixar: "/photobooth-examples/pixar.jpg",
  anime: "/photobooth-examples/anime.jpg",
  sticker: "/photobooth-examples/sticker.jpg",
  hero: "/photobooth-examples/hero.jpg",
};

const SafeStyleExampleUrlSchema = z
  .string()
  .trim()
  .regex(SAFE_STYLE_EXAMPLE_URL_PATTERN, "Caminho de imagem de exemplo inválido.");

export const PhotoboothStyleExamplesSchema = z.object({
  clay: SafeStyleExampleUrlSchema.optional(),
  pixar: SafeStyleExampleUrlSchema.optional(),
  anime: SafeStyleExampleUrlSchema.optional(),
  sticker: SafeStyleExampleUrlSchema.optional(),
  hero: SafeStyleExampleUrlSchema.optional(),
});

export type PhotoboothStyleExamplesMap = Partial<Record<PhotoboothStyleId, string>>;

export function resolvePhotoboothStyleExamples(
  custom?: PhotoboothStyleExamplesMap
): Record<PhotoboothStyleId, string> {
  const result = { ...DEFAULT_STYLE_EXAMPLE_URLS };
  if (!custom) return result;
  for (const id of PHOTOBOOTH_STYLE_IDS) {
    const val = custom[id]?.trim();
    if (val) result[id] = val;
  }
  return result;
}

export const AccountIdSchema = z
  .string()
  .trim()
  .regex(ACCOUNT_ID_PATTERN, "Identificador de conta inválido.");

export const SafeHttpUrlSchema = z
  .string()
  .trim()
  .max(256, "URL pública muito longa.")
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        !parsed.username &&
        !parsed.password
      );
    } catch {
      return false;
    }
  }, "URL inválida. Informe uma URL http:// ou https:// válida sem credenciais embutidas.")
  .transform((val) => val.replace(/\/+$/, ""));

export interface GeminiImageModelOption {
  id: string;
  label: string;
  description: string;
  recommended?: boolean;
}

export const GEMINI_IMAGE_RECOMMENDED_MODELS: GeminiImageModelOption[] = [
  {
    id: "gemini-3.1-flash-image",
    label: "Gemini 3.1 Flash Image (Nano Banana 2) — Recomendado",
    description: "Recomendado: rápido (4–8s em 512px), alta fidelidade facial (~US$ 0,045/foto).",
    recommended: true,
  },
  {
    id: "gemini-2.5-flash-image",
    label: "Gemini 2.5 Flash Image (Nano Banana)",
    description: "Econômico (~US$ 0,039/foto), ótima preservação de rosto (suporte até mar/2027).",
  },
];

export interface ElevenLabsModelOption {
  id: string;
  label: string;
  description: string;
}

export const ELEVENLABS_RECOMMENDED_MODELS: ElevenLabsModelOption[] = [
  {
    id: "eleven_v4",
    label: "Eleven v4 (Alta qualidade)",
    description: "Maior expressividade e fidelidade vocal; recomendado para vozes avançadas.",
  },
  {
    id: "eleven_flash_v2_5",
    label: "Eleven Flash v2.5 (Baixa latência)",
    description: "Padrão rápido para anúncios ao vivo em pt-BR (~75ms).",
  },
  {
    id: "eleven_multilingual_v2",
    label: "Eleven Multilingual v2",
    description: "Estável para textos longos e mensagens narradas.",
  },
  {
    id: "eleven_v3",
    label: "Eleven v3",
    description: "Geração anterior expressiva compatível com múltiplos idiomas.",
  },
];

export const SavedTripoAccountSchema = z.object({
  id: AccountIdSchema,
  label: z.string().trim().min(1, "Nome da conta obrigatório.").max(60),
  apiKey: z.string().trim().min(4, "Chave Tripo muito curta.").max(256),
  createdAt: z.string(),
});

export const SavedElevenLabsAccountSchema = z.object({
  id: AccountIdSchema,
  label: z.string().trim().min(1, "Nome da conta obrigatório.").max(60),
  apiKey: z.string().trim().min(4, "Chave ElevenLabs muito curta.").max(256),
  voiceId: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, "Voice ID principal inválido (use 8 a 64 caracteres alfanuméricos).")
    .optional(),
  secretVoiceId: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, "Voice ID secreto inválido (use 8 a 64 caracteres alfanuméricos).")
    .optional(),
  renatoVoiceId: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, "Voice ID do RenatoJr inválido (use 8 a 64 caracteres alfanuméricos).")
    .optional(),
  beatrizVoiceId: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, "Voice ID da Beatriz inválido (use 8 a 64 caracteres alfanuméricos).")
    .optional(),
  modelId: z
    .string()
    .trim()
    .regex(SAFE_MODEL_ID_PATTERN, "Modelo TTS inválido (use 4 a 64 caracteres válidos).")
    .optional(),
  voiceSettings: ElevenLabsVoiceSettingsSchema.optional(),
  createdAt: z.string(),
});

export type SavedTripoAccount = z.infer<typeof SavedTripoAccountSchema>;
export type SavedElevenLabsAccount = z.infer<typeof SavedElevenLabsAccountSchema>;

export const PersistedIntegrationSettingsSchema = z.object({
  tripoApiKey: z.string().trim().max(256).optional(),
  activeTripoAccountId: AccountIdSchema.optional(),
  tripoAccounts: z.array(SavedTripoAccountSchema).max(MAX_ACCOUNTS_PER_SERVICE).optional(),
  elevenlabsApiKey: z.string().trim().max(256).optional(),
  elevenlabsVoiceId: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, "Voice ID principal inválido (use 8 a 64 caracteres alfanuméricos).")
    .optional(),
  elevenlabsSecretVoiceId: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, "Voice ID secreto inválido (use 8 a 64 caracteres alfanuméricos).")
    .optional(),
  elevenlabsRenatoVoiceId: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, "Voice ID do RenatoJr inválido (use 8 a 64 caracteres alfanuméricos).")
    .optional(),
  elevenlabsBeatrizVoiceId: z
    .string()
    .trim()
    .regex(SAFE_ID_PATTERN, "Voice ID da Beatriz inválido (use 8 a 64 caracteres alfanuméricos).")
    .optional(),
  elevenlabsModelId: z
    .string()
    .trim()
    .regex(SAFE_MODEL_ID_PATTERN, "Modelo TTS inválido (use 4 a 64 caracteres válidos).")
    .optional(),
  elevenlabsVoiceSettings: ElevenLabsVoiceSettingsSchema.optional(),
  activeElevenLabsAccountId: AccountIdSchema.optional(),
  elevenlabsAccounts: z
    .array(SavedElevenLabsAccountSchema)
    .max(MAX_ACCOUNTS_PER_SERVICE)
    .optional(),
  geminiApiKey: z.string().trim().max(256).optional(),
  photoboothModel: z
    .string()
    .trim()
    .regex(SAFE_MODEL_ID_PATTERN, "Modelo Gemini inválido (use 4 a 64 caracteres válidos).")
    .optional(),
  photoboothStyleExamples: PhotoboothStyleExamplesSchema.optional(),
  publicBaseUrl: SafeHttpUrlSchema.optional(),
  updatedAt: z.string().optional(),
});

export type PersistedIntegrationSettings = z.infer<
  typeof PersistedIntegrationSettingsSchema
>;

export interface IntegrationSettingsPatch {
  tripoApiKey?: string | null;
  elevenlabsApiKey?: string | null;
  elevenlabsVoiceId?: string | null;
  elevenlabsSecretVoiceId?: string | null;
  elevenlabsRenatoVoiceId?: string | null;
  elevenlabsBeatrizVoiceId?: string | null;
  elevenlabsModelId?: string | null;
  elevenlabsVoiceSettings?: ElevenLabsVoiceSettingsOverride | null;
  geminiApiKey?: string | null;
  photoboothModel?: string | null;
  publicBaseUrl?: string | null;
}

export interface AddTripoAccountInput {
  label: string;
  apiKey: string;
  activate?: boolean;
}

export interface AddElevenLabsAccountInput {
  label: string;
  apiKey: string;
  voiceId?: string;
  secretVoiceId?: string;
  renatoVoiceId?: string;
  beatrizVoiceId?: string;
  modelId?: string;
  activate?: boolean;
}

export interface PublicTripoAccount {
  id: string;
  label: string;
  maskedKey: string;
  active: boolean;
  createdAt: string;
}

export interface PublicElevenLabsAccount {
  id: string;
  label: string;
  maskedKey: string;
  voiceId?: string;
  secretVoiceId?: string;
  renatoVoiceId?: string;
  beatrizVoiceId?: string;
  modelId?: string;
  active: boolean;
  createdAt: string;
}

export type SecretSource = "saved" | "env" | "none";

export interface ElevenLabsPublicStatus {
  apiKeyConfigured: boolean;
  maskedApiKey?: string;
  apiKeySource: SecretSource | "oauth";
  voiceId: string;
  voiceIdSource: "saved" | "env" | "default";
  secretVoiceId: string;
  secretVoiceIdSource: "saved" | "env" | "default";
  renatoVoiceId: string;
  renatoVoiceIdSource: "saved" | "env" | "default";
  beatrizVoiceId: string;
  beatrizVoiceIdSource: "saved" | "env" | "default";
  modelId: string;
  modelIdSource: "saved" | "env" | "default";
  voiceSettings: Required<ElevenLabsVoiceSettingsOverride>;
  ready: boolean;
  activeAccountId?: string;
  activeAccountLabel?: string;
  accounts: PublicElevenLabsAccount[];
}

export interface PhotoboothPublicStatus {
  geminiApiKeyConfigured: boolean;
  maskedGeminiApiKey?: string;
  geminiApiKeySource: SecretSource;
  model: string;
  modelSource: "saved" | "env" | "default";
  publicBaseUrl?: string;
  publicBaseUrlSource: SecretSource;
  styleExamples: Record<PhotoboothStyleId, string>;
  customStyleExamples: PhotoboothStyleExamplesMap;
}

export interface IntegrationPublicStatus {
  tripo: {
    configured: boolean;
    maskedKey?: string;
    source: SecretSource;
    activeAccountId?: string;
    activeAccountLabel?: string;
    accounts: PublicTripoAccount[];
  };
  elevenlabs: ElevenLabsPublicStatus;
  photobooth: PhotoboothPublicStatus;
  updatedAt?: string;
}

export function maskSecret(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}
