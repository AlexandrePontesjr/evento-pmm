import { withBase } from "./basePath";

export interface ElevenLabsVoiceSummary {
  voiceId: string;
  name: string;
  category: string;
  description?: string;
  previewUrl: string | null;
  labels: Record<string, string>;
  languages: string[];
  isCustom: boolean;
  settings?: {
    stability?: number;
    similarityBoost?: number;
    style?: number;
    speed?: number;
    useSpeakerBoost?: boolean;
  };
}

export interface ElevenLabsSubscriptionSummary {
  tier: string;
  status: string;
  characterCount: number;
  characterLimit: number;
  remainingCharacters: number;
  usagePercent: number;
  nextResetAt?: string;
  voiceLimit: number;
  canUseInstantVoiceCloning: boolean;
  canUseProfessionalVoiceCloning: boolean;
  isFreeTier: boolean;
  canUseVoiceLibraryApi: boolean;
}

export interface ElevenLabsVoiceSettingsOverride {
  enabled: boolean;
  stability: number;
  similarityBoost: number;
  style?: number;
  speed?: number;
  useSpeakerBoost?: boolean;
}

export interface ElevenLabsVoiceSettingsPreset {
  id: "auto" | "institutional" | "conversational" | "expressive";
  label: string;
  description: string;
  settings: ElevenLabsVoiceSettingsOverride;
}

export const DEFAULT_VOICE_SETTINGS: Required<ElevenLabsVoiceSettingsOverride> = {
  enabled: false,
  stability: 0.5,
  similarityBoost: 0.75,
  style: 0.0,
  speed: 1.0,
  useSpeakerBoost: true,
};

export const VOICE_SETTINGS_PRESETS: ElevenLabsVoiceSettingsPreset[] = [
  {
    id: "auto",
    label: "Automático por modo",
    description: "Usa presets dinâmicos de cada momento do sorteio.",
    settings: { ...DEFAULT_VOICE_SETTINGS },
  },
  {
    id: "institutional",
    label: "Locução / Institucional",
    description: "Tom firme, constante e profissional (stability 0.80).",
    settings: {
      enabled: true,
      stability: 0.8,
      similarityBoost: 0.6,
      style: 0.0,
      speed: 1.0,
      useSpeakerBoost: true,
    },
  },
  {
    id: "conversational",
    label: "Conversacional / Natural",
    description: "Fala leve e expressiva para apresentações.",
    settings: {
      enabled: true,
      stability: 0.4,
      similarityBoost: 0.75,
      style: 0.15,
      speed: 1.0,
      useSpeakerBoost: true,
    },
  },
  {
    id: "expressive",
    label: "Expressivo / Sorteio",
    description: "Alta variação dramática para anúncios de prêmios.",
    settings: {
      enabled: true,
      stability: 0.3,
      similarityBoost: 0.8,
      style: 0.5,
      speed: 1.02,
      useSpeakerBoost: true,
    },
  },
];

export interface CloneVoiceResponse {
  ok: true;
  voiceId: string;
  requiresVerification?: boolean;
}

export interface DeleteVoiceResponse {
  ok: true;
  deleted: true;
  voiceId: string;
  clearedSlots: Array<"default" | "secret" | "renato" | "beatriz">;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const payload = (await res.json().catch(() => null)) as {
    error?: { message?: string };
    message?: string;
  } | null;
  return payload?.error?.message ?? payload?.message ?? fallback;
}

export async function listElevenLabsVoices(): Promise<{
  voices: ElevenLabsVoiceSummary[];
  fetchedAt: string;
}> {
  const res = await fetch(withBase("/api/settings/elevenlabs/voices"), {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Erro HTTP ${res.status} ao sincronizar vozes ElevenLabs.`)
    );
  }
  const data = (await res.json()) as {
    voices: ElevenLabsVoiceSummary[];
    fetchedAt: string;
  };
  return { voices: data.voices ?? [], fetchedAt: data.fetchedAt };
}

export async function getElevenLabsSubscription(): Promise<ElevenLabsSubscriptionSummary> {
  const res = await fetch(withBase("/api/settings/elevenlabs/subscription"), {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Erro HTTP ${res.status} ao consultar plano ElevenLabs.`)
    );
  }
  const data = (await res.json()) as { subscription: ElevenLabsSubscriptionSummary };
  return data.subscription;
}

export async function cloneElevenLabsVoice(formData: FormData): Promise<CloneVoiceResponse> {
  const res = await fetch(withBase("/api/settings/elevenlabs/voices/clone"), {
    method: "POST",
    headers: { Accept: "application/json" },
    body: formData,
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Erro HTTP ${res.status} ao clonar voz na ElevenLabs.`)
    );
  }
  return (await res.json()) as CloneVoiceResponse;
}

export async function deleteElevenLabsVoice(voiceId: string): Promise<DeleteVoiceResponse> {
  const res = await fetch(withBase(`/api/settings/elevenlabs/voices/${encodeURIComponent(voiceId)}`), {
    method: "DELETE",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Erro HTTP ${res.status} ao excluir voz ElevenLabs.`)
    );
  }
  return (await res.json()) as DeleteVoiceResponse;
}
