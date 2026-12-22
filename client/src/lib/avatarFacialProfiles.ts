export interface AvatarMouthProfile {
  /** Mouth vertical center as a fraction of total avatar height (0 = feet, 1 = crown). */
  centerYRatio: number;
  /** Horizontal half-width of the mouth opening as a fraction of total avatar height. */
  halfWidthRatio: number;
  /** Vertical extent of upper lip influence above mouth center. */
  upperLipHeightRatio: number;
  /** Vertical extent of lower lip + jaw influence below mouth center. */
  lowerLipHeightRatio: number;
  /** Downward drop amplitude of lower lip / chin for MouthOpen. */
  openDropRatio: number;
  /** Upward lift amplitude of upper lip for MouthOpen. */
  upperLiftRatio: number;
  /** Inward Z recess of inner mouth surface when open so cavity sits cleanly inside lips. */
  recessDepthRatio: number;
  /** Horizontal corner stretch amplitude for MouthWide. */
  wideStretchRatio: number;
  /** Horizontal corner purse amplitude for MouthO. */
  oPurseRatio: number;
  /** Vertical lip compression amplitude for MouthClose (M/B/P bilabials). */
  closeCompressRatio: number;
  /** Subtle upward smile curvature at mouth corners (fraction of height). */
  smileCornerLiftRatio: number;
  /** Inner cavity mesh half-width at full MouthOpen. */
  cavityHalfWidthRatio: number;
  /** Inner cavity mesh half-height at full MouthOpen. */
  cavityHalfHeightRatio: number;
  /** Vertical shift of cavity center relative to mouth line (negative opens below upper teeth). */
  cavityCenterYOffsetRatio: number;
  /** True when the rest sculpture already shows upper teeth (e.g., RenatinhoJr wide smile). */
  hasOpenTeethRest: boolean;
}

export interface AvatarEyeProfile {
  /** Vertical eye center as a fraction of total avatar height. */
  centerYRatio: number;
  /** Horizontal distance from midline to each eye center. */
  offsetXRatio: number;
  /** Horizontal half-width of each eyelid shell. */
  halfWidthRatio: number;
  /** Vertical half-height of each eye opening. */
  halfHeightRatio: number;
  /** Warm skin hex used for upper eyelids (matching avatar complexion). */
  skinColorHex: number;
  /** Dark lash rim hex along the closing eyelid margin. */
  lashColorHex: number;
}

export interface AvatarFacialProfile {
  id: "beatriz" | "renatinho";
  mouth: AvatarMouthProfile;
  eyes: AvatarEyeProfile;
}

/**
 * Anatomically measured facial landmarks for `beatriz.glb` (raw height 0.9808,
 * closed gentle smile at Y=0.713, chin at Y=0.655, eyes at X=±0.048, Y=0.785).
 */
export const BEATRIZ_FACIAL_PROFILE: AvatarFacialProfile = {
  id: "beatriz",
  mouth: {
    centerYRatio: 0.727,
    halfWidthRatio: 0.036,
    upperLipHeightRatio: 0.016,
    lowerLipHeightRatio: 0.056,
    openDropRatio: 0.024,
    upperLiftRatio: 0.003,
    recessDepthRatio: 0.0145,
    wideStretchRatio: 0.0065,
    oPurseRatio: 0.0085,
    closeCompressRatio: 0.006,
    smileCornerLiftRatio: 0.003,
    cavityHalfWidthRatio: 0.031,
    cavityHalfHeightRatio: 0.0155,
    cavityCenterYOffsetRatio: -0.008,
    hasOpenTeethRest: true,
  },
  eyes: {
    centerYRatio: 0.793,
    offsetXRatio: 0.049,
    halfWidthRatio: 0.0315,
    halfHeightRatio: 0.0225,
    skinColorHex: 0xc9a084,
    lashColorHex: 0x1b110d,
  },
};

/**
 * Anatomically measured facial landmarks for `renatinho-jr.glb` (raw height 0.9797,
 * wide open-teeth smile centered at Y=0.660, teeth Y=0.652..0.668, chin Y=0.608,
 * eyes at X=±0.056, Y=0.738).
 */
export const RENATINHO_FACIAL_PROFILE: AvatarFacialProfile = {
  id: "renatinho",
  mouth: {
    centerYRatio: 0.674,
    halfWidthRatio: 0.043,
    upperLipHeightRatio: 0.016,
    lowerLipHeightRatio: 0.054,
    openDropRatio: 0.022,
    upperLiftRatio: 0.003,
    recessDepthRatio: 0.011,
    wideStretchRatio: 0.0065,
    oPurseRatio: 0.009,
    closeCompressRatio: 0.0065,
    smileCornerLiftRatio: 0.004,
    cavityHalfWidthRatio: 0.034,
    cavityHalfHeightRatio: 0.014,
    cavityCenterYOffsetRatio: -0.007,
    hasOpenTeethRest: true,
  },
  eyes: {
    centerYRatio: 0.747,
    offsetXRatio: 0.057,
    halfWidthRatio: 0.034,
    halfHeightRatio: 0.024,
    skinColorHex: 0xc8a388,
    lashColorHex: 0x18100c,
  },
};

const PROFILE_MATCHERS: ReadonlyArray<{ pattern: RegExp; profile: AvatarFacialProfile }> = [
  { pattern: /(?:^|\/)beatriz\.glb(?:[?#]|$)/i, profile: BEATRIZ_FACIAL_PROFILE },
  { pattern: /(?:^|\/)renatinho-jr\.glb(?:[?#]|$)/i, profile: RENATINHO_FACIAL_PROFILE },
];

/** Resolve a calibrated facial speech profile from an avatar's GLB model path. */
export function resolveAvatarFacialProfile(modelPath: string): AvatarFacialProfile | null {
  for (const entry of PROFILE_MATCHERS) {
    if (entry.pattern.test(modelPath)) return entry.profile;
  }
  return null;
}
