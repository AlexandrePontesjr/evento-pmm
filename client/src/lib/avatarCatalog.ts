import type { AvatarMode, CustomAvatar } from "@shared/campaignSchema";
import type { SpeechVoiceSlot } from "./speechService";
import { withBase } from "./basePath";

export type AvatarId = "default" | "secret" | "beatriz" | "renatinho";

export interface AvatarConfig {
  id: AvatarId;
  modelPath: string;
  voice: SpeechVoiceSlot;
  displayName: string;
  messageTooltip: string;
}

export interface StageAvatarConfig {
  id: string;
  modelPath: string;
  voice: SpeechVoiceSlot;
  customVoiceId?: string;
  displayName: string;
  messageTooltip: string;
  previewImageUrl?: string;
  isCustom: boolean;
}

export interface StageLineupInput {
  avatarMode: string;
  activeAvatarId?: string;
  avatarPool?: readonly string[];
}

export interface StageAvatarPatch {
  avatarMode: AvatarMode;
  activeAvatarId: string | undefined;
  avatarPool: string[];
  drawsPerAvatar: number;
}

export const DEFAULT_AVATAR_ID: AvatarId = "default";
export const DRAWS_PER_AVATAR = 3;

export interface AvatarRotationState {
  avatarId: AvatarId;
  drawsWithCurrentAvatar: number;
}

const AVATAR_CONFIGS: Record<AvatarId, AvatarConfig> = {
  default: {
    id: "default",
    modelPath: withBase("/models/botelinho-2.glb"),
    voice: "default",
    displayName: "Botelhinho",
    messageTooltip: "Ouvir mensagem de Natal do Botelhinho",
  },
  secret: {
    id: "secret",
    modelPath: withBase("/models/secret.glb"),
    voice: "secret",
    displayName: "Avatar Secreto",
    messageTooltip: "Ouvir mensagem de Natal",
  },
  beatriz: {
    id: "beatriz",
    modelPath: withBase("/models/beatriz.glb"),
    voice: "beatriz",
    displayName: "Beatriz",
    messageTooltip: "Ouvir mensagem da Beatriz",
  },
  renatinho: {
    id: "renatinho",
    modelPath: withBase("/models/renatinho-jr.glb"),
    voice: "renato",
    displayName: "RenatinhoJr",
    messageTooltip: "Ouvir mensagem do RenatinhoJr",
  },
};

export function isAvatarId(value: unknown): value is AvatarId {
  return (
    value === "default" ||
    value === "secret" ||
    value === "beatriz" ||
    value === "renatinho"
  );
}

export function getAvatarConfig(id: AvatarId): AvatarConfig {
  return AVATAR_CONFIGS[id];
}

export function toggleAvatarId(current: AvatarId): AvatarId {
  return current === "default" ? "secret" : "default";
}

export function shouldRotateAvatar(
  drawsWithCurrentAvatar: number,
  drawsPerAvatar = DRAWS_PER_AVATAR
): boolean {
  const safeThreshold = Math.max(1, Math.floor(drawsPerAvatar));
  return drawsWithCurrentAvatar >= safeThreshold;
}

export function advanceAvatarRotation(state: AvatarRotationState): AvatarRotationState {
  if (shouldRotateAvatar(state.drawsWithCurrentAvatar)) {
    return {
      avatarId: toggleAvatarId(state.avatarId),
      drawsWithCurrentAvatar: 0,
    };
  }
  return state;
}

export function getAvatarRotationForTotalDraws(totalDraws: number): AvatarRotationState {
  const safeTotal = Math.max(0, Math.floor(totalDraws));
  const blockIndex = Math.floor(safeTotal / DRAWS_PER_AVATAR);
  const avatarId: AvatarId =
    blockIndex % 2 === 0 ? DEFAULT_AVATAR_ID : toggleAvatarId(DEFAULT_AVATAR_ID);
  return {
    avatarId,
    drawsWithCurrentAvatar: safeTotal % DRAWS_PER_AVATAR,
  };
}

export function buildCustomAvatarConfig(avatar: CustomAvatar): StageAvatarConfig {
  return {
    id: avatar.id,
    modelPath: withBase(avatar.modelPath),
    voice: avatar.voiceSlot,
    customVoiceId: avatar.customVoiceId,
    displayName: avatar.displayName,
    messageTooltip: `Ouvir mensagem de ${avatar.displayName}`,
    previewImageUrl: avatar.previewImageUrl ? withBase(avatar.previewImageUrl) : undefined,
    isCustom: true,
  };
}

/** Return built-in avatars followed by all custom avatars in StageAvatarConfig form. */
export function listAllAvailableAvatars(
  customAvatars: readonly CustomAvatar[]
): StageAvatarConfig[] {
  return [
    { ...AVATAR_CONFIGS.default, isCustom: false },
    { ...AVATAR_CONFIGS.secret, isCustom: false },
    { ...AVATAR_CONFIGS.beatriz, isCustom: false },
    { ...AVATAR_CONFIGS.renatinho, isCustom: false },
    ...customAvatars.map(buildCustomAvatarConfig),
  ];
}

function resolveLegacyLineup(
  stage: StageLineupInput,
  byId: Map<string, StageAvatarConfig>,
  campaignActiveAvatarId?: string
): StageAvatarConfig[] {
  if (stage.avatarMode === "botelinho") return [byId.get("default")!];
  if (stage.avatarMode === "secret") return [byId.get("secret")!];
  if (stage.avatarMode === "custom") {
    const customId = stage.activeAvatarId ?? campaignActiveAvatarId;
    const matched = customId ? byId.get(customId) : undefined;
    return [matched ?? byId.get("default")!];
  }
  return [byId.get("default")!, byId.get("secret")!];
}

/** Resolve the ordered avatar lineup active on stage for a campaign. */
export function resolveAvatarLineup(
  stage: StageLineupInput,
  customAvatars: readonly CustomAvatar[],
  campaignActiveAvatarId?: string
): StageAvatarConfig[] {
  if (stage.avatarMode === "none") return [];
  const all = listAllAvailableAvatars(customAvatars);
  const byId = new Map(all.map((av) => [av.id, av]));

  if (!stage.avatarPool || stage.avatarPool.length === 0) {
    return resolveLegacyLineup(stage, byId, campaignActiveAvatarId);
  }

  const seen = new Set<string>();
  const resolved: StageAvatarConfig[] = [];
  for (const id of stage.avatarPool) {
    if (seen.has(id)) continue;
    const found = byId.get(id);
    if (found) {
      seen.add(id);
      resolved.push(found);
    }
  }
  return resolved.length > 0 ? resolved : [byId.get("default")!];
}

/** Pick the active avatar config from a resolved lineup, falling back to the first entry. */
export function resolveStageAvatarFromLineup(
  activeAvatarId: string | undefined,
  lineup: readonly StageAvatarConfig[]
): StageAvatarConfig | null {
  if (lineup.length === 0) return null;
  if (!activeAvatarId) return lineup[0];
  return lineup.find((av) => av.id === activeAvatarId) ?? lineup[0];
}

/** Advance cyclically to the next avatar ID in a lineup. */
export function getNextLineupAvatarId(
  currentId: string | undefined,
  lineup: readonly StageAvatarConfig[]
): string {
  if (lineup.length === 0) return DEFAULT_AVATAR_ID;
  const idx = currentId ? lineup.findIndex((av) => av.id === currentId) : -1;
  if (idx < 0) return lineup[0].id;
  return lineup[(idx + 1) % lineup.length].id;
}

/** Translate a visual multi-avatar lineup selection into ThemeStage fields. */
export function buildStagePatchFromLineup(
  selectedIds: readonly string[],
  drawsPerAvatar: number,
  enabled: boolean
): StageAvatarPatch {
  const safeDraws = Math.min(20, Math.max(1, Math.floor(drawsPerAvatar) || DRAWS_PER_AVATAR));
  const uniqueIds = Array.from(new Set(selectedIds.filter(Boolean)));
  if (!enabled || uniqueIds.length === 0) {
    return { avatarMode: "none", activeAvatarId: undefined, avatarPool: [], drawsPerAvatar: safeDraws };
  }
  if (uniqueIds.length === 1) {
    const solo = uniqueIds[0];
    const avatarMode: AvatarMode =
      solo === "default" ? "botelinho" : solo === "secret" ? "secret" : "custom";
    return {
      avatarMode,
      activeAvatarId: avatarMode === "custom" ? solo : undefined,
      avatarPool: [solo],
      drawsPerAvatar: safeDraws,
    };
  }
  return {
    avatarMode: "rotating",
    activeAvatarId: undefined,
    avatarPool: uniqueIds,
    drawsPerAvatar: safeDraws,
  };
}

export function resolveStageAvatarConfig(
  builtinId: AvatarId,
  avatarMode: string,
  activeAvatarId: string | undefined,
  customAvatars: readonly CustomAvatar[]
): StageAvatarConfig {
  if (avatarMode === "custom" && activeAvatarId) {
    const matched = customAvatars.find((a) => a.id === activeAvatarId);
    if (matched) {
      return buildCustomAvatarConfig(matched);
    }
    if (isAvatarId(activeAvatarId)) {
      return { ...getAvatarConfig(activeAvatarId), isCustom: false };
    }
  }
  const base = getAvatarConfig(
    avatarMode === "secret" ? "secret" : avatarMode === "botelinho" ? "default" : builtinId
  );
  return {
    ...base,
    isCustom: false,
  };
}
