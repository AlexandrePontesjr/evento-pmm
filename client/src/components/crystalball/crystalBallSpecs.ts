import type * as THREE from "three";

export const GLOBE_CENTER_Y = 0.72;
export const GLOBE_RADIUS = 1.56;
export const PEDESTAL_TOP_Y = -0.64;
export const SHATTER_ANTICIPATION_MS = 240;
export const SHARD_LIFETIME_MS = 1350;

export interface ShardBlueprint {
  centroid: [number, number, number];
  localVertices: [number, number, number][];
  normal: [number, number, number];
  speed: number;
  spin: [number, number, number];
  lift: number;
  delayMs: number;
}

export interface GlassShardItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshPhysicalMaterial;
  origin: THREE.Vector3;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  delayMs: number;
}

export interface SnowParticleItem {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  heightNorm: number;
  angularSpeed: number;
  fallSpeed: number;
  burstDir: THREE.Vector3;
  baseScale: number;
}

export interface FloatingStarItem {
  mesh: THREE.Mesh;
  targetPos: THREE.Vector3;
  targetScale: number;
  delayMs: number;
  bobSpeed: number;
  bobPhase: number;
  spinSpeed: number;
}

export interface CrystalBallAnimState {
  shattered: boolean;
  glowIntensity: number;
  swirlSpeed: number;
}

export function easeOutExpo(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 - Math.pow(2, -10 * x);
}

/**
 * Splits a non-indexed sphere/icosahedron position attribute into independent
 * shatterable triangular shard blueprints positioned above the pedestal collar.
 */
export function buildSphereShardBlueprints(
  positions: ArrayLike<number>,
  minCentroidY = -0.85
): ShardBlueprint[] {
  const blueprints: ShardBlueprint[] = [];
  const triCount = Math.floor(positions.length / 9);

  for (let i = 0; i < triCount; i++) {
    const o = i * 9;
    const ax = positions[o];
    const ay = positions[o + 1];
    const az = positions[o + 2];
    const bx = positions[o + 3];
    const by = positions[o + 4];
    const bz = positions[o + 5];
    const cx = positions[o + 6];
    const cy = positions[o + 7];
    const cz = positions[o + 8];

    const mx = (ax + bx + cx) / 3;
    const my = (ay + by + cy) / 3;
    const mz = (az + bz + cz) / 3;

    if (my < minCentroidY) continue;

    const len = Math.hypot(mx, my, mz) || 1;
    const nx = mx / len;
    const ny = my / len;
    const nz = mz / len;

    // Deterministic pseudo-random variation per shard for crisp, repeatable shatter physics
    const hash = Math.sin(i * 12.9898 + mx * 78.233 + mz * 37.719) * 43758.5453;
    const frac = hash - Math.floor(hash);
    const frac2 = (hash * 1.73) - Math.floor(hash * 1.73);

    blueprints.push({
      centroid: [mx, my, mz],
      localVertices: [
        [ax - mx, ay - my, az - mz],
        [bx - mx, by - my, bz - mz],
        [cx - mx, cy - my, cz - mz],
      ],
      normal: [nx, ny, nz],
      speed: 2.8 + frac * 2.4,
      spin: [
        (frac - 0.5) * 11,
        (frac2 - 0.5) * 11,
        ((frac + frac2) * 0.5 - 0.5) * 9,
      ],
      lift: 0.75 + frac2 * 1.35,
      delayMs: Math.round(frac * 65),
    });
  }

  return blueprints;
}

export const FLOATING_STAR_SPECS: {
  target: [number, number, number];
  scale: number;
  delayMs: number;
  color: number;
}[] = [
  { target: [-2.85, 2.15, 0.25], scale: 0.24, delayMs: 40, color: 0xffe28a },
  { target: [2.85, 2.08, 0.28], scale: 0.25, delayMs: 55, color: 0xffe28a },
  { target: [-2.4, 0.92, 0.72], scale: 0.19, delayMs: 90, color: 0x8ed6ff },
  { target: [2.42, 0.88, 0.7], scale: 0.19, delayMs: 100, color: 0x8ed6ff },
  { target: [-1.45, 2.68, -0.1], scale: 0.21, delayMs: 120, color: 0xf3c95b },
  { target: [1.5, 2.62, -0.1], scale: 0.22, delayMs: 130, color: 0xf3c95b },
  { target: [-3.45, 1.48, -0.2], scale: 0.17, delayMs: 150, color: 0xffffff },
  { target: [3.48, 1.45, -0.18], scale: 0.17, delayMs: 160, color: 0xffffff },
];
