export const CLAP_ANIMATION_NAME = "bater_palmas";
export const LEGACY_CLAP_ANIMATION_NAME = "Applauding loudly, clapping hands";
export const TALK_ANIMATION_NAME = "falar";
export const TALK_MOUTH_ANIMATION_NAME = "falar_boca";
export const IDLE_ANIMATION_NAMES = ["impaciente", "cocar_cabeca", "piscar"] as const;
export const OPTIONAL_IDLE_ANIMATION_NAMES = ["comemorar", "acenar"] as const;
export const IDLE_RANDOM_INTERVAL_SEC = 1.0;

export interface TalkClipSet {
  bodyClip: string | null;
  mouthClip: string | null;
  blinkClip: string | null;
}

export interface SpeakingLayerInput {
  isClapping: boolean;
  isSpeaking: boolean;
  hasTalkBodyClip: boolean;
  hasTalkMouthClip: boolean;
}

export interface SpeakingLayerState {
  playTalkBody: boolean;
  playTalkMouth: boolean;
  useTalkBodyBlend: boolean;
}

export type IdleAnimationName =
  | (typeof IDLE_ANIMATION_NAMES)[number]
  | (typeof OPTIONAL_IDLE_ANIMATION_NAMES)[number];

const ALL_IDLE_ANIMATION_NAMES: readonly IdleAnimationName[] = [
  ...IDLE_ANIMATION_NAMES,
  ...OPTIONAL_IDLE_ANIMATION_NAMES,
];

const BODY_IDLE_ANIMATIONS = new Set<IdleAnimationName>([
  "impaciente",
  "cocar_cabeca",
  "comemorar",
  "acenar",
]);

export type SchedulerMode = "clap" | "idle_wait" | "idle_play";

export interface SchedulerState {
  mode: SchedulerMode;
  activeIdle: IdleAnimationName | null;
  usesBodyClip: boolean;
  waitRemainingSec: number;
}

export type SchedulerEvent =
  | { type: "none" }
  | { type: "start_clap" }
  | { type: "stop_clap" }
  | { type: "start_idle"; name: IdleAnimationName };

export interface IdleSchedulerOptions {
  intervalSec?: number;
  pool: readonly IdleAnimationName[];
  rng?: () => number;
}

export function isBodyIdleAnimation(name: IdleAnimationName): boolean {
  return BODY_IDLE_ANIMATIONS.has(name);
}

export function resolveClipName(
  availableNames: readonly string[],
  preferred: string,
  fallbacks: readonly string[] = []
): string | null {
  const candidates = [preferred, ...fallbacks];
  for (const target of candidates) {
    const exact = availableNames.find((name) => name === target);
    if (exact) return exact;
    const lowered = target.toLowerCase();
    const insensitive = availableNames.find((name) => name.toLowerCase() === lowered);
    if (insensitive) return insensitive;
  }
  return null;
}

export function getCompanionBlinkName(
  clipName: string,
  availableNames: readonly string[]
): string | null {
  return resolveClipName(availableNames, `${clipName}_blink`);
}

export function resolveTalkClips(availableNames: readonly string[]): TalkClipSet {
  const bodyClip = resolveClipName(availableNames, TALK_ANIMATION_NAME);
  const mouthClip = resolveClipName(availableNames, TALK_MOUTH_ANIMATION_NAME);
  const blinkClip = bodyClip ? getCompanionBlinkName(bodyClip, availableNames) : null;
  return { bodyClip, mouthClip, blinkClip };
}

export function resolveSpeakingLayerState({
  isClapping,
  isSpeaking,
  hasTalkBodyClip,
  hasTalkMouthClip,
}: SpeakingLayerInput): SpeakingLayerState {
  const playTalkBody = isSpeaking && !isClapping && hasTalkBodyClip;
  const playTalkMouth = isSpeaking && hasTalkMouthClip;
  return {
    playTalkBody,
    playTalkMouth,
    useTalkBodyBlend: playTalkBody,
  };
}

export function getAvailableIdlePool(
  availableNames: readonly string[]
): IdleAnimationName[] {
  return ALL_IDLE_ANIMATION_NAMES.filter((name) => resolveClipName(availableNames, name) !== null);
}

export function pickRandomIdleAnimation(
  pool: readonly IdleAnimationName[],
  lastPlayed: IdleAnimationName | null,
  rng: () => number = Math.random
): IdleAnimationName | null {
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];

  const candidates = lastPlayed ? pool.filter((name) => name !== lastPlayed) : pool;
  const source = candidates.length > 0 ? candidates : pool;
  const clamped = Math.min(Math.max(rng(), 0), 0.999999999);
  return source[Math.floor(clamped * source.length)];
}

export function createIdleScheduler({
  intervalSec = IDLE_RANDOM_INTERVAL_SEC,
  pool,
  rng = Math.random,
}: IdleSchedulerOptions) {
  const safeInterval = Math.max(0.05, intervalSec);
  let mode: SchedulerMode = "idle_wait";
  let activeIdle: IdleAnimationName | null = null;
  let lastIdle: IdleAnimationName | null = null;
  let waitRemainingSec = safeInterval;

  const getState = (): SchedulerState => ({
    mode,
    activeIdle,
    usesBodyClip: mode === "clap" || (activeIdle !== null && isBodyIdleAnimation(activeIdle)),
    waitRemainingSec,
  });

  const step = (dtSec: number, isClapping: boolean): SchedulerEvent => {
    const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;

    if (isClapping) {
      if (mode === "clap") return { type: "none" };
      mode = "clap";
      activeIdle = null;
      waitRemainingSec = safeInterval;
      return { type: "start_clap" };
    }

    if (mode === "clap") {
      mode = "idle_wait";
      activeIdle = null;
      waitRemainingSec = safeInterval;
      return { type: "stop_clap" };
    }

    if (mode === "idle_play" || pool.length === 0) {
      return { type: "none" };
    }

    waitRemainingSec -= safeDt;
    if (waitRemainingSec > 0) return { type: "none" };

    const next = pickRandomIdleAnimation(pool, lastIdle, rng);
    if (!next) return { type: "none" };

    mode = "idle_play";
    activeIdle = next;
    lastIdle = next;
    waitRemainingSec = safeInterval;
    return { type: "start_idle", name: next };
  };

  const notifyClipFinished = (name: IdleAnimationName) => {
    if (mode !== "idle_play" || activeIdle !== name) return;
    mode = "idle_wait";
    activeIdle = null;
    waitRemainingSec = safeInterval;
  };

  return { getState, step, notifyClipFinished };
}
