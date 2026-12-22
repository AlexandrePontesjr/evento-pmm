import type * as THREE from "three";

export type GiftBoxState = "idle" | "spinning" | "opening" | "winner";

export interface ConfettiPiece {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface MiniBoxItem {
  group: THREE.Group;
  targetPos: THREE.Vector3;
  targetRot: THREE.Euler;
  targetScale: number;
  delayMs: number;
  durationMs: number;
  arcLift: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  bobSpeed: number;
  bobAmp: number;
  bobPhase: number;
}

export interface AccentPropItem {
  mesh: THREE.Mesh;
  targetPos: THREE.Vector3;
  targetScale: number;
  delayMs: number;
  durationMs: number;
  arcLift: number;
  bobSpeed: number;
  bobPhase: number;
  spinSpeed: number;
}

export interface SparkleItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  yOffset: number;
  speed: number;
  maxHeight: number;
  baseScale: number;
  phase: number;
}

export interface MiniBoxSpec {
  boxColor: number;
  lidColor?: number;
  ribbonColor: number;
  emblem?: "star" | "heart";
  emblemColor?: number;
  target: [number, number, number];
  rot: [number, number, number];
  scale: number;
  delayMs: number;
  arcLift: number;
}

export interface AccentPropSpec {
  kind: "star" | "orb";
  color: number;
  target: [number, number, number];
  scale: number;
  delayMs: number;
}

export const CONFETTI_COLORS = [
  0xffc845,
  0xf27d89,
  0x1e7880,
  0x5cc4c6,
  0xf6a429,
  0x4f92c9,
  0x2aa889,
  0xfff9f0,
];

export const BOX_BASE_Y = -0.58;
export const ANTICIPATION_MS = 380;
export const LID_REST_Y = 0.76;

export const MINI_BOX_SPECS: MiniBoxSpec[] = [
  {
    boxColor: 0x1e7880,
    lidColor: 0x26929b,
    ribbonColor: 0xffd447,
    emblem: "star",
    emblemColor: 0xffd447,
    target: [-3.14, 2.2, 0.22],
    rot: [0.22, 0.48, 0.16],
    scale: 0.9,
    delayMs: 30,
    arcLift: 0.72,
  },
  {
    boxColor: 0xf4909d,
    lidColor: 0xf8a7b2,
    ribbonColor: 0x1e7880,
    emblem: "heart",
    emblemColor: 0xffd447,
    target: [-2.96, 1.12, 0.68],
    rot: [-0.12, 0.52, -0.18],
    scale: 0.76,
    delayMs: 75,
    arcLift: 0.55,
  },
  {
    boxColor: 0x4f92c9,
    lidColor: 0x67a7db,
    ribbonColor: 0xf4909d,
    target: [-4.04, 1.54, -0.22],
    rot: [0.18, 0.62, 0.26],
    scale: 0.7,
    delayMs: 140,
    arcLift: 0.68,
  },
  {
    boxColor: 0xf6a429,
    lidColor: 0xffbc4c,
    ribbonColor: 0xfff5d6,
    emblem: "star",
    emblemColor: 0xffffff,
    target: [-2.2, 0.36, 0.88],
    rot: [0.15, 0.35, -0.22],
    scale: 0.56,
    delayMs: 15,
    arcLift: 0.42,
  },
  {
    boxColor: 0x2aa889,
    lidColor: 0x3ec2a2,
    ribbonColor: 0xffd447,
    target: [-3.64, 0.38, -0.52],
    rot: [-0.18, 0.4, 0.15],
    scale: 0.54,
    delayMs: 205,
    arcLift: 0.48,
  },
  {
    boxColor: 0x185f70,
    lidColor: 0x217a8e,
    ribbonColor: 0xf47f97,
    target: [3.2, 2.08, 0.28],
    rot: [0.18, -0.46, -0.15],
    scale: 0.92,
    delayMs: 45,
    arcLift: 0.74,
  },
  {
    boxColor: 0x4f92c9,
    lidColor: 0x67a7db,
    ribbonColor: 0xffd447,
    emblem: "star",
    emblemColor: 0xffd447,
    target: [3.0, 0.94, 0.72],
    rot: [-0.1, -0.5, 0.18],
    scale: 0.78,
    delayMs: 90,
    arcLift: 0.56,
  },
  {
    boxColor: 0xf6a429,
    lidColor: 0xffbc4c,
    ribbonColor: 0x1e7880,
    target: [2.24, 0.38, 0.92],
    rot: [0.14, -0.32, 0.2],
    scale: 0.56,
    delayMs: 20,
    arcLift: 0.44,
  },
  {
    boxColor: 0xe6656c,
    lidColor: 0xf27d89,
    ribbonColor: 0xffd447,
    emblem: "heart",
    emblemColor: 0xffd447,
    target: [4.08, 1.48, -0.25],
    rot: [0.24, -0.58, -0.22],
    scale: 0.68,
    delayMs: 155,
    arcLift: 0.66,
  },
  {
    boxColor: 0x5cc4c6,
    lidColor: 0x76d6d8,
    ribbonColor: 0xf27d89,
    target: [3.7, 0.36, -0.48],
    rot: [-0.15, -0.45, -0.12],
    scale: 0.52,
    delayMs: 215,
    arcLift: 0.48,
  },
  {
    boxColor: 0xffc845,
    lidColor: 0xffd76b,
    ribbonColor: 0x1e7880,
    emblem: "heart",
    emblemColor: 0xf27d89,
    target: [-1.74, 2.74, -0.15],
    rot: [0.28, 0.34, 0.12],
    scale: 0.68,
    delayMs: 105,
    arcLift: 0.6,
  },
  {
    boxColor: 0xf4909d,
    lidColor: 0xf9aeb8,
    ribbonColor: 0xffd447,
    target: [-0.56, 2.86, -0.55],
    rot: [0.32, 0.18, -0.1],
    scale: 0.56,
    delayMs: 165,
    arcLift: 0.56,
  },
  {
    boxColor: 0x355c9c,
    lidColor: 0x4872b8,
    ribbonColor: 0xffc845,
    emblem: "star",
    emblemColor: 0xffd447,
    target: [0.72, 2.82, -0.45],
    rot: [0.26, -0.24, 0.14],
    scale: 0.62,
    delayMs: 125,
    arcLift: 0.58,
  },
  {
    boxColor: 0x2aa889,
    lidColor: 0x3ec2a2,
    ribbonColor: 0xf4909d,
    target: [1.86, 2.72, -0.12],
    rot: [0.24, -0.36, -0.16],
    scale: 0.66,
    delayMs: 115,
    arcLift: 0.6,
  },
  {
    boxColor: 0x355c9c,
    lidColor: 0x4872b8,
    ribbonColor: 0xf4909d,
    target: [-2.44, 2.5, -0.82],
    rot: [0.15, 0.28, -0.2],
    scale: 0.56,
    delayMs: 185,
    arcLift: 0.54,
  },
  {
    boxColor: 0xf6a429,
    lidColor: 0xffbc4c,
    ribbonColor: 0xfff5d6,
    target: [2.48, 2.46, -0.78],
    rot: [0.16, -0.3, 0.18],
    scale: 0.55,
    delayMs: 195,
    arcLift: 0.54,
  },
];

export const ACCENT_PROP_SPECS: AccentPropSpec[] = [
  { kind: "star", color: 0xffd447, target: [-3.7, 2.66, 0.1], scale: 0.24, delayMs: 80 },
  { kind: "star", color: 0xffc845, target: [3.74, 2.6, 0.15], scale: 0.26, delayMs: 95 },
  { kind: "star", color: 0xf4909d, target: [-1.18, 2.98, 0.1], scale: 0.2, delayMs: 150 },
  { kind: "star", color: 0xffd447, target: [1.28, 2.96, 0.15], scale: 0.22, delayMs: 160 },
  { kind: "star", color: 0x5cc4c6, target: [-2.48, 1.72, 0.85], scale: 0.17, delayMs: 60 },
  { kind: "star", color: 0xffd447, target: [2.54, 1.62, 0.88], scale: 0.18, delayMs: 70 },
  { kind: "orb", color: 0xf4909d, target: [-4.34, 2.08, -0.1], scale: 0.14, delayMs: 170 },
  { kind: "orb", color: 0x1e7880, target: [4.38, 2.02, -0.05], scale: 0.15, delayMs: 175 },
  { kind: "orb", color: 0xffd447, target: [-3.24, 0.54, 0.65], scale: 0.12, delayMs: 110 },
  { kind: "orb", color: 0xe6656c, target: [3.3, 0.52, 0.68], scale: 0.13, delayMs: 120 },
  { kind: "orb", color: 0xffc845, target: [0.06, 3.06, -0.25], scale: 0.13, delayMs: 190 },
  { kind: "orb", color: 0x4f92c9, target: [-1.52, 0.48, 0.82], scale: 0.11, delayMs: 50 },
  { kind: "orb", color: 0x2aa889, target: [1.56, 0.46, 0.82], scale: 0.11, delayMs: 55 },
];

export function parseHexInt(hex: string | undefined, fallback: number): number {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return parseInt(hex.slice(1), 16);
}

export function easeOutQuart(x: number): number {
  const inv = 1 - x;
  return 1 - inv * inv * inv * inv;
}

export function easeOutCubic(x: number): number {
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

export function easeOutBack(x: number, overshoot = 1.35): number {
  const c3 = overshoot + 1;
  const inv = x - 1;
  return 1 + c3 * inv * inv * inv + overshoot * inv * inv;
}

/**
 * Gravity-accelerated outward drop with a crisp tactile floor rebound for exploding box walls.
 */
export function easeOutWallDrop(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x < 0.72) {
    const t = x / 0.72;
    return t * t;
  }
  if (x < 0.88) {
    const t = (x - 0.72) / 0.16;
    return 1 - Math.sin(t * Math.PI) * 0.095;
  }
  const t = (x - 0.88) / 0.12;
  return 1 - Math.sin(t * Math.PI) * 0.025;
}
