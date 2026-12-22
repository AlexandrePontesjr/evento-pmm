import type { CustomAvatar } from "@shared/campaignSchema";
import type { StageAvatarConfig } from "@/lib/avatarCatalog";
import type { SpeechVoiceSlot } from "@/lib/speechService";
import type { ElevenLabsVoiceSummary } from "@/lib/elevenlabsApi";
import type { ElevenLabsStatus } from "@/lib/settingsApi";
import type { BotelinhoModelStatus } from "@/components/Botelinho3D";
import type { AvatarLineupSelection } from "./AvatarLineupSelector";

export type AvatarEventRole = "in_rotation" | "solo" | "outside" | "disabled";

const CUSTOM_GRADIENTS = [
  "linear-gradient(135deg,#d97706,#92400e)",
  "linear-gradient(135deg,#4f46e5,#312e81)",
  "linear-gradient(135deg,#059669,#065f46)",
  "linear-gradient(135deg,#7c3aed,#4c1d95)",
  "linear-gradient(135deg,#0284c7,#0c4a6e)",
] as const;

/** Derive 2-letter initials for avatar roster thumbnails. */
export function getAvatarInitials(displayName: string, id: string): string {
  if (id === "default") return "BT";
  if (id === "secret") return "SC";
  if (id === "beatriz") return "BE";
  if (id === "renatinho") return "RJ";

  const words = displayName
    .replace(/[()[\]{}]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  const single = words[0] ?? "";
  if (!single) return "AV";

  const camelParts = single.match(/[A-Z][a-z0-9]*/g);
  if (camelParts && camelParts.length >= 2) {
    return `${camelParts[0][0]}${camelParts[1][0]}`.toUpperCase();
  }
  return single.slice(0, 2).toUpperCase();
}

/** Return deterministic gradient background for avatar icon tiles. */
export function getAvatarToneGradient(id: string): string {
  if (id === "default") return "linear-gradient(135deg,#1e7880,#0f4c52)";
  if (id === "secret") return "linear-gradient(135deg,#e11d48,#9f1239)";
  if (id === "beatriz") return "linear-gradient(135deg,#7c3aed,#4c1d95)";
  if (id === "renatinho") return "linear-gradient(135deg,#d97706,#92400e)";
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return CUSTOM_GRADIENTS[hash % CUSTOM_GRADIENTS.length];
}

/** Short rig/source label displayed under the avatar name in roster and stage header. */
export function getAvatarRigSummary(
  avatar: StageAvatarConfig,
  custom?: CustomAvatar
): string {
  if (!avatar.isCustom) {
    if (avatar.id === "secret") return "Nativo · Mascote Secreto";
    if (avatar.id === "beatriz" || avatar.id === "renatinho") return "Nativo · Rig Botelhinho";
    return "Nativo · Botelhinho";
  }
  if (custom?.hasEmbeddedAnimations) return "Animações próprias";
  if (custom?.hasMixamoRig) return "Rig Mixamo (Donor)";
  return "Modelo 3D (.glb)";
}

/** Origin and runtime compatibility metadata for the Model & Actions card. */
export function getAvatarOriginSummary(
  avatar: StageAvatarConfig,
  custom?: CustomAvatar
): { origin: string; compatibility: string } {
  if (!avatar.isCustom) {
    if (avatar.id === "beatriz" || avatar.id === "renatinho") {
      return {
        origin: "Nativo do sistema (.glb)",
        compatibility: "Animações do Botelhinho (aplauso, fala e gestos) sincronizadas.",
      };
    }
    return {
      origin: "Nativo do sistema (.glb)",
      compatibility: "Clipes nativos com aplauso, fala e expressões faciais.",
    };
  }
  const origin = custom?.source === "ai_pipeline" ? "Foto + IA (.glb)" : "Customizado (.glb)";
  if (custom?.hasEmbeddedAnimations) {
    return { origin, compatibility: "Possui animações próprias embutidas no modelo." };
  }
  if (custom?.hasMixamoRig) {
    return { origin, compatibility: "Compatível com aplauso e fala em tempo real (Rig Mixamo)." };
  }
  return { origin, compatibility: "Modelo estático (.glb) sem rig Mixamo detectado." };
}

/** Human-readable label for fallback voice slots. */
export function resolveVoiceSlotLabel(slot: SpeechVoiceSlot): string {
  if (slot === "secret") return "Secreta (Segunda Voz)";
  if (slot === "renato") return "RenatoJr";
  if (slot === "beatriz") return "Beatriz";
  return "Padrão (Botelhinho)";
}

function formatConfiguredVoiceName(
  voiceId: string,
  voices: readonly ElevenLabsVoiceSummary[]
): string {
  const matched = voices.find((v) => v.voiceId === voiceId);
  return matched ? `ElevenLabs · ${matched.name}` : `ElevenLabs · ${voiceId}`;
}

function resolveBuiltinVoiceSummary(avatarId: string, voices: readonly ElevenLabsVoiceSummary[], elevenLabs?: ElevenLabsStatus | null) {
  const isSecret = avatarId === "secret";
  const isRenato = avatarId === "renatinho";
  const isBeatriz = avatarId === "beatriz";
  const configuredVoiceId = (isSecret ? elevenLabs?.secretVoiceId : isRenato ? elevenLabs?.renatoVoiceId : isBeatriz ? elevenLabs?.beatrizVoiceId : elevenLabs?.voiceId)?.trim() ?? "";
  const fallbackLabel = isSecret ? "Secreta (Segunda Voz)" : isRenato ? "RenatoJr" : isBeatriz ? "Beatriz" : "Padrão (Botelhinho)";
  return {
    currentVoiceLabel: configuredVoiceId ? formatConfiguredVoiceName(configuredVoiceId, voices) : fallbackLabel,
    fallbackLabel, configuredVoiceId, isBuiltin: true,
  };
}

/** Resolve current voice and fallback display labels for an avatar. */
export function resolveAvatarVoiceSummary(params: {
  avatar: StageAvatarConfig; custom?: CustomAvatar; voices: readonly ElevenLabsVoiceSummary[]; elevenLabs?: ElevenLabsStatus | null;
}): { currentVoiceLabel: string; fallbackLabel: string; configuredVoiceId: string; isBuiltin: boolean } {
  const { avatar, custom, voices, elevenLabs } = params;
  if (!avatar.isCustom) return resolveBuiltinVoiceSummary(avatar.id, voices, elevenLabs);
  const slot = custom?.voiceSlot ?? avatar.voice;
  const fallbackLabel = resolveVoiceSlotLabel(slot);
  const configuredVoiceId = (custom?.customVoiceId ?? avatar.customVoiceId ?? "").trim();
  return {
    currentVoiceLabel: configuredVoiceId ? formatConfiguredVoiceName(configuredVoiceId, voices) : fallbackLabel,
    fallbackLabel, configuredVoiceId, isBuiltin: false,
  };
}

/** Compute the selected avatar's role and rotation summary inside the active event. */
export function resolveAvatarEventSchedule(params: {
  avatarId: string;
  lineupIds: readonly string[];
  drawsPerAvatar: number;
  enabled: boolean;
  allAvatars: readonly StageAvatarConfig[];
}): {
  role: AvatarEventRole;
  positionIndex: number;
  totalInLineup: number;
  statusLabel: string;
  detailLabel: string;
} {
  const { avatarId, lineupIds, drawsPerAvatar, enabled, allAvatars } = params;
  const validSet = new Set(allAvatars.map((a) => a.id));
  const cleanLineup = lineupIds.filter((id) => validSet.has(id));
  if (!enabled || cleanLineup.length === 0) {
    return { role: "disabled", positionIndex: -1, totalInLineup: 0, statusLabel: "Palco sem avatar 3D", detailLabel: "Modo institucional ativo" };
  }
  const positionIndex = cleanLineup.indexOf(avatarId);
  if (positionIndex < 0) {
    return { role: "outside", positionIndex: -1, totalInLineup: cleanLineup.length, statusLabel: "Fora deste evento", detailLabel: `${cleanLineup.length} avatar(es) ativo(s) no palco` };
  }
  if (cleanLineup.length === 1) {
    return { role: "solo", positionIndex: 0, totalInLineup: 1, statusLabel: "Somente este (Solo)", detailLabel: "Fixo durante todo o evento" };
  }
  return { role: "in_rotation", positionIndex, totalInLineup: cleanLineup.length, statusLabel: `Escalado (#${positionIndex + 1})`, detailLabel: `Troca a cada ${drawsPerAvatar} sorteios` };
}

/** Apply a role transition for an avatar inside an event lineup draft. */
export function applyAvatarEventRoleChange(params: {
  avatarId: string;
  nextRole: AvatarEventRole;
  currentIds: readonly string[];
  drawsPerAvatar: number;
}): AvatarLineupSelection {
  const { avatarId, nextRole, currentIds, drawsPerAvatar } = params;
  if (nextRole === "disabled") {
    return { enabled: false, selectedIds: [], drawsPerAvatar };
  }
  if (nextRole === "solo") {
    return { enabled: true, selectedIds: [avatarId], drawsPerAvatar };
  }
  if (nextRole === "in_rotation") {
    const next = currentIds.includes(avatarId) ? [...currentIds] : [...currentIds, avatarId];
    return { enabled: true, selectedIds: next, drawsPerAvatar };
  }
  const remaining = currentIds.filter((id) => id !== avatarId);
  if (remaining.length === 0) {
    return { enabled: false, selectedIds: [], drawsPerAvatar };
  }
  return { enabled: true, selectedIds: remaining, drawsPerAvatar };
}

/** Reorder an avatar one step up or down inside the event lineup. */
export function moveAvatarInLineup(
  ids: readonly string[],
  avatarId: string,
  delta: -1 | 1
): string[] {
  const idx = ids.indexOf(avatarId);
  const target = idx + delta;
  if (idx < 0 || target < 0 || target >= ids.length) return [...ids];
  const copy = [...ids];
  [copy[idx], copy[target]] = [copy[target], copy[idx]];
  return copy;
}

/** Resolve stage status pill label and visual tone. */
export function resolveStageStatusBadge(params: {
  isClapping: boolean;
  isSpeaking: boolean;
  modelState?: BotelinhoModelStatus["state"];
}): { label: string; tone: "idle" | "clap" | "speak" | "loading" | "error" } {
  if (params.modelState === "error") return { label: "Erro ao carregar", tone: "error" };
  if (params.modelState === "loading") return { label: "Carregando 3D", tone: "loading" };
  if (params.isSpeaking) return { label: "Falando", tone: "speak" };
  if (params.isClapping) return { label: "Aplaudindo", tone: "clap" };
  return { label: "Idle", tone: "idle" };
}
