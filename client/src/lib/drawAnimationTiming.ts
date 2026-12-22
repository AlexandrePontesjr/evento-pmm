export const MIN_TOTAL_ANIMATION_MS = 5000;
export const MIN_SPIN_DURATION_MS = 2000;
export const MIN_TICK_DELAY_MS = 20;
export const MAX_TICK_DELAY_MS = 130;
export const DEFAULT_BASE_TICK_DELAY_MS = 75;
export const MAX_VOICE_EXTENSION_MS = 4000;
export const WINNER_STAGE_RESET_DELAY_MS = 3000;

export type DrawAnimationPhase = "idle" | "spinning" | "opening" | "winner";

export interface DrawTimingPlan {
  tickDelayMs: number;
  minSpinDurationMs: number;
  maxSpinDurationMs: number;
  openingDurationMs: number;
  minTotalDurationMs: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes spin tick delay inversely proportional to participant count on a
 * logarithmic curve so larger lists cycle noticeably faster.
 */
export function computeAdaptiveTickDelayMs(
  participantCount: number,
  baseTickDelayMs = DEFAULT_BASE_TICK_DELAY_MS
): number {
  const safeCount = Math.max(2, participantCount);
  const logMin = Math.log10(2);
  const logMax = Math.log10(500);
  const t = clamp((Math.log10(safeCount) - logMin) / (logMax - logMin), 0, 1);
  const baseCurve = MAX_TICK_DELAY_MS - t * (MAX_TICK_DELAY_MS - MIN_TICK_DELAY_MS);
  const scale = clamp(baseTickDelayMs / DEFAULT_BASE_TICK_DELAY_MS, 0.7, 1.4);
  return Math.round(clamp(baseCurve * scale, MIN_TICK_DELAY_MS, 180));
}

/**
 * Builds the timing plan ensuring total animation (spin + opening) is at least 5000ms
 * and allowing up to MAX_VOICE_EXTENSION_MS extra spin while TTS audio downloads.
 */
export function computeDrawTimingPlan(params: {
  participantCount: number;
  openingDurationMs: number;
  baseTickDelayMs?: number;
}): DrawTimingPlan {
  const safeOpeningMs = Math.max(0, params.openingDurationMs);
  const minSpinDurationMs = Math.max(
    MIN_SPIN_DURATION_MS,
    MIN_TOTAL_ANIMATION_MS - safeOpeningMs
  );
  const maxSpinDurationMs = minSpinDurationMs + MAX_VOICE_EXTENSION_MS;
  return {
    tickDelayMs: computeAdaptiveTickDelayMs(params.participantCount, params.baseTickDelayMs),
    minSpinDurationMs,
    maxSpinDurationMs,
    openingDurationMs: safeOpeningMs,
    minTotalDurationMs: minSpinDurationMs + safeOpeningMs,
  };
}

/**
 * Determines whether the spin phase should transition to opening, extending
 * past minSpinDurationMs until voice audio is ready or safety cap is reached.
 */
export function shouldFinishSpinning(params: {
  elapsedSpinMs: number;
  minSpinDurationMs: number;
  maxSpinDurationMs: number;
  isVoiceReady: boolean;
}): boolean {
  if (params.elapsedSpinMs < params.minSpinDurationMs) return false;
  if (params.isVoiceReady) return true;
  return params.elapsedSpinMs >= params.maxSpinDurationMs;
}

/**
 * Returns the visual state for the main stage object. Once the winner has been
 * displayed for WINNER_STAGE_RESET_DELAY_MS, the main stage object resets to
 * "idle" while the winner strip below keeps showing the winner details.
 */
export function resolveStageVisualState(
  animationState: DrawAnimationPhase,
  stageReturnedToIdle: boolean
): DrawAnimationPhase {
  return animationState === "winner" && stageReturnedToIdle ? "idle" : animationState;
}
