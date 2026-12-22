import * as THREE from "three";
import {
  resolveAvatarFacialProfile,
  type AvatarEyeProfile,
  type AvatarFacialProfile,
  type AvatarMouthProfile,
} from "./avatarFacialProfiles";

export const SPEECH_MORPH_TARGET_NAMES = [
  "MouthOpen",
  "MouthO",
  "MouthWide",
  "MouthClose",
] as const;

export const BLINK_MORPH_TARGET_NAME = "Blink";

export interface AttachSpeechRigOptions {
  modelPath: string;
  headBone?: THREE.Bone;
}

export interface AttachSpeechRigResult {
  attached: boolean;
  mouthMeshCount: number;
  hasBlink: boolean;
}

interface FaceMetrics {
  minY: number;
  height: number;
  centerX: number;
  centerZ: number;
}

interface SurfacePoint {
  x: number;
  y: number;
  z: number;
}

const CAVITY_RADIAL_RINGS = 4;
const CAVITY_ANGULAR_SEGS = 24;
const EYELID_COLS = 14;
const EYELID_ROWS = 6;

function findPrimaryFaceMesh(root: THREE.Object3D): THREE.Mesh | null {
  let best: THREE.Mesh | null = null;
  let bestCount = 0;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const pos = obj.geometry?.getAttribute("position");
    if (!pos || pos.count <= bestCount) return;
    best = obj;
    bestCount = pos.count;
  });
  return best;
}

function measureAvatarBounds(root: THREE.Object3D): FaceMetrics {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  return {
    minY: box.min.y,
    height: size.y > 0.01 ? size.y : 1.55,
    centerX: center.x,
    centerZ: center.z,
  };
}

function collectFrontFacePoints(mesh: THREE.Mesh, metrics: FaceMetrics): SurfacePoint[] {
  const pos = mesh.geometry.getAttribute("position");
  const headMinY = metrics.minY + metrics.height * 0.54;
  const maxAbsX = metrics.height * 0.16;
  const v = new THREE.Vector3();
  const points: SurfacePoint[] = [];

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (v.y < headMinY || v.z <= metrics.centerZ + metrics.height * 0.03) continue;
    if (Math.abs(v.x - metrics.centerX) > maxAbsX) continue;
    points.push({ x: v.x, y: v.y, z: v.z });
  }
  return points;
}

function sampleSurfaceZ(
  points: readonly SurfacePoint[],
  x: number,
  y: number,
  radius: number,
  fallbackZ: number
): number {
  const r2 = radius * radius;
  let wSum = 0;
  let zSum = 0;
  let maxZ = -Infinity;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const dx = p.x - x;
    const dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    if (p.z > maxZ) maxZ = p.z;
    const w = 1 / (d2 + 1e-6);
    wSum += w;
    zSum += p.z * w;
  }

  if (wSum <= 0) return fallbackZ;
  return 0.65 * (zSum / wSum) + 0.35 * maxZ;
}

function smoothCos(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 0.5 * (1 + Math.cos(Math.PI * c));
}

function writeVisemeDeltas(
  mouth: AvatarMouthProfile,
  h: number,
  isUpper: boolean,
  sideSign: number,
  w: number,
  innerBand: number,
  cornerBand: number,
  out: Float32Array
): void {
  out[0] = 0;
  out[1] = isUpper ? mouth.upperLiftRatio * h * w : -mouth.openDropRatio * h * w;
  out[2] = -mouth.recessDepthRatio * h * innerBand - (!isUpper ? 0.0025 * h * w : 0);

  out[3] = -sideSign * mouth.oPurseRatio * h * cornerBand;
  out[4] = isUpper ? mouth.upperLiftRatio * 0.65 * h * w : -mouth.openDropRatio * 0.72 * h * w;
  out[5] = -mouth.recessDepthRatio * 0.85 * h * innerBand + 0.003 * h * (w - innerBand * 0.7);

  out[6] = sideSign * mouth.wideStretchRatio * h * cornerBand;
  out[7] = isUpper ? mouth.upperLiftRatio * 0.9 * h * w : -mouth.openDropRatio * 0.52 * h * w;
  out[8] = -mouth.recessDepthRatio * 0.75 * h * innerBand;

  const closeScale = mouth.hasOpenTeethRest ? 1.15 : 0.75;
  out[9] = 0;
  out[10] = (isUpper ? -0.45 : 0.75) * mouth.closeCompressRatio * closeScale * h * w;
  out[11] = 0.0012 * h * innerBand;
}

function computeLipMorphDeltasWorld(
  wx: number,
  wy: number,
  wz: number,
  mouth: AvatarMouthProfile,
  m: FaceMetrics,
  out: Float32Array
): boolean {
  const h = m.height;
  const halfW = mouth.halfWidthRatio * h;
  const dx = wx - m.centerX;
  const nx = dx / (halfW * 1.45);
  if (Math.abs(nx) >= 1) return false;

  const cornerCurve = mouth.smileCornerLiftRatio * h * Math.min(1, (dx / halfW) * (dx / halfW));
  const dy = wy - (m.minY + mouth.centerYRatio * h + cornerCurve);
  const upSpan = mouth.upperLipHeightRatio * h;
  const loSpan = mouth.lowerLipHeightRatio * h;
  if (dy > upSpan || dy < -loSpan || wz < m.centerZ + 0.065 * h) return false;

  const isUpper = dy >= 0;
  const vMask = isUpper ? smoothCos(dy / upSpan) : smoothCos(-dy / loSpan);
  const w = smoothCos(Math.abs(nx)) * vMask;
  if (w < 1e-4) return false;

  const innerBand = smoothCos(Math.abs(dy) / (0.015 * h)) * smoothCos(Math.abs(dx) / (halfW * 1.05));
  const cornerBand = Math.sin(THREE.MathUtils.clamp(Math.abs(dx) / (halfW * 1.1), 0, 1) * Math.PI) * vMask;
  writeVisemeDeltas(mouth, h, isUpper, dx >= 0 ? 1 : -1, w, innerBand, cornerBand, out);
  return true;
}

function synthesizeMouthMorphTargets(
  mesh: THREE.Mesh,
  profile: AvatarFacialProfile,
  metrics: FaceMetrics
): void {
  const pos = mesh.geometry.getAttribute("position");
  const count = pos.count;
  const buffers = SPEECH_MORPH_TARGET_NAMES.map(() => new Float32Array(count * 3));

  const invLinear = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld.clone().invert());
  const vWorld = new THREE.Vector3();
  const dWorld = new THREE.Vector3();
  const tmpDeltas = new Float32Array(12);

  for (let i = 0; i < count; i++) {
    vWorld.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (!computeLipMorphDeltasWorld(vWorld.x, vWorld.y, vWorld.z, profile.mouth, metrics, tmpDeltas)) {
      continue;
    }
    for (let t = 0; t < 4; t++) {
      dWorld.set(tmpDeltas[t * 3], tmpDeltas[t * 3 + 1], tmpDeltas[t * 3 + 2]).applyMatrix3(invLinear);
      buffers[t][i * 3] = dWorld.x;
      buffers[t][i * 3 + 1] = dWorld.y;
      buffers[t][i * 3 + 2] = dWorld.z;
    }
  }

  const morphAttrs = buffers.map((buf, idx) => {
    const attr = new THREE.Float32BufferAttribute(buf, 3);
    attr.name = SPEECH_MORPH_TARGET_NAMES[idx];
    return attr;
  });

  mesh.geometry.morphAttributes.position = morphAttrs;
  mesh.geometry.morphTargetsRelative = true;
  mesh.updateMorphTargets();
  mesh.morphTargetDictionary = { MouthOpen: 0, MouthO: 1, MouthWide: 2, MouthClose: 3 };
  mesh.morphTargetInfluences = [0, 0, 0, 0];
}

function buildDiskIndices(rings: number, segs: number): number[] {
  const indices: number[] = [];
  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    indices.push(0, 1 + s, 1 + next);
  }
  for (let r = 1; r < rings; r++) {
    const rowA = 1 + (r - 1) * segs;
    const rowB = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      indices.push(rowA + s, rowB + s, rowB + next);
      indices.push(rowA + s, rowB + next, rowA + next);
    }
  }
  return indices;
}

function computeCavityShapeWorld(
  rFrac: number,
  angle: number,
  scaleX: number,
  scaleY: number,
  zBias: number,
  mouth: AvatarMouthProfile,
  m: FaceMetrics,
  points: readonly SurfacePoint[],
  fallbackZ: number,
  out: THREE.Vector3
): void {
  const h = m.height;
  const rx = mouth.cavityHalfWidthRatio * h * scaleX;
  const ry = mouth.cavityHalfHeightRatio * h * scaleY;
  const cx = m.centerX;
  const cy = m.minY + (mouth.centerYRatio + mouth.cavityCenterYOffsetRatio) * h;

  const wx = cx + Math.cos(angle) * rx * rFrac;
  const smileLift = mouth.smileCornerLiftRatio * h * Math.pow(Math.cos(angle) * rFrac, 2) * 0.65;
  const wy = cy + Math.sin(angle) * ry * rFrac + smileLift;
  const surfZ = sampleSurfaceZ(points, wx, wy, 0.018 * h, fallbackZ);
  const cupDepth = (1 - rFrac * rFrac) * 0.0055 * h;
  out.set(wx, wy, surfZ + zBias - cupDepth);
}

function populateCavityBuffers(
  points: readonly SurfacePoint[],
  headBone: THREE.Bone,
  mouth: AvatarMouthProfile,
  metrics: FaceMetrics
): { baseLocal: Float32Array; morphBufs: Float32Array[] } {
  const h = metrics.height;
  const vertCount = 1 + CAVITY_RADIAL_RINGS * CAVITY_ANGULAR_SEGS;
  const baseLocal = new Float32Array(vertCount * 3);
  const morphBufs = SPEECH_MORPH_TARGET_NAMES.map(() => new Float32Array(vertCount * 3));
  const fallbackZ = sampleSurfaceZ(
    points,
    metrics.centerX,
    metrics.minY + mouth.centerYRatio * h,
    0.03 * h,
    metrics.centerZ + 0.14 * h
  );

  const retractZ = -0.018 * h;
  const openShapes: ReadonlyArray<{ sx: number; sy: number; zb: number }> = [
    { sx: 1.0, sy: 1.0, zb: -0.0018 * h },
    { sx: 0.62, sy: 0.88, zb: -0.0012 * h },
    { sx: 1.08, sy: 0.72, zb: -0.002 * h },
    { sx: 0.32, sy: 0.18, zb: retractZ },
  ];

  const vBase = new THREE.Vector3();
  const vTarget = new THREE.Vector3();
  const setVertex = (idx: number, rFrac: number, angle: number) => {
    computeCavityShapeWorld(rFrac, angle, 0.32, 0.18, retractZ, mouth, metrics, points, fallbackZ, vBase);
    headBone.worldToLocal(vBase);
    baseLocal[idx * 3] = vBase.x;
    baseLocal[idx * 3 + 1] = vBase.y;
    baseLocal[idx * 3 + 2] = vBase.z;

    for (let t = 0; t < 4; t++) {
      const sh = openShapes[t];
      computeCavityShapeWorld(rFrac, angle, sh.sx, sh.sy, sh.zb, mouth, metrics, points, fallbackZ, vTarget);
      headBone.worldToLocal(vTarget);
      morphBufs[t][idx * 3] = vTarget.x - vBase.x;
      morphBufs[t][idx * 3 + 1] = vTarget.y - vBase.y;
      morphBufs[t][idx * 3 + 2] = vTarget.z - vBase.z;
    }
  };

  setVertex(0, 0, 0);
  for (let r = 1; r <= CAVITY_RADIAL_RINGS; r++) {
    for (let s = 0; s < CAVITY_ANGULAR_SEGS; s++) {
      setVertex(1 + (r - 1) * CAVITY_ANGULAR_SEGS + s, r / CAVITY_RADIAL_RINGS, (s / CAVITY_ANGULAR_SEGS) * Math.PI * 2);
    }
  }
  return { baseLocal, morphBufs };
}

function createConformalMouthCavityMesh(
  points: readonly SurfacePoint[],
  headBone: THREE.Bone,
  profile: AvatarFacialProfile,
  metrics: FaceMetrics
): THREE.Mesh {
  const { baseLocal, morphBufs } = populateCavityBuffers(points, headBone, profile.mouth, metrics);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(baseLocal, 3));
  geom.setIndex(buildDiskIndices(CAVITY_RADIAL_RINGS, CAVITY_ANGULAR_SEGS));
  geom.morphAttributes.position = morphBufs.map((buf, idx) => {
    const attr = new THREE.Float32BufferAttribute(buf, 3);
    attr.name = SPEECH_MORPH_TARGET_NAMES[idx];
    return attr;
  });
  geom.morphTargetsRelative = true;
  geom.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0x24070a,
    roughness: 0.94,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const cavity = new THREE.Mesh(geom, mat);
  cavity.name = `${profile.id}_Mouth_Mesh`;
  cavity.frustumCulled = false;
  cavity.updateMorphTargets();
  cavity.morphTargetDictionary = { MouthOpen: 0, MouthO: 1, MouthWide: 2, MouthClose: 3 };
  cavity.morphTargetInfluences = [0, 0, 0, 0];
  return cavity;
}

function appendGridIndices(indices: number[], baseOffset: number, cols: number, rows: number): void {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = baseOffset + r * (cols + 1) + c;
      const b = a + 1;
      const d = a + (cols + 1);
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }
}

function writeEyeShellVertex(
  idx: number,
  vOpen: THREE.Vector3,
  vClosed: THREE.Vector3,
  col: THREE.Color,
  basePos: Float32Array,
  blinkDelta: Float32Array,
  colors: Float32Array
): void {
  basePos[idx] = vOpen.x;
  basePos[idx + 1] = vOpen.y;
  basePos[idx + 2] = vOpen.z;
  blinkDelta[idx] = vClosed.x - vOpen.x;
  blinkDelta[idx + 1] = vClosed.y - vOpen.y;
  blinkDelta[idx + 2] = vClosed.z - vOpen.z;
  colors[idx] = col.r;
  colors[idx + 1] = col.g;
  colors[idx + 2] = col.b;
}

function populateEyeShellVertices(
  side: -1 | 1,
  baseOffset: number,
  basePos: Float32Array,
  blinkDelta: Float32Array,
  colors: Float32Array,
  points: readonly SurfacePoint[],
  headBone: THREE.Bone,
  eyes: AvatarEyeProfile,
  m: FaceMetrics
): void {
  const h = m.height;
  const cx = m.centerX + side * eyes.offsetXRatio * h;
  const cy = m.minY + eyes.centerYRatio * h;
  const hw = eyes.halfWidthRatio * h;
  const hh = eyes.halfHeightRatio * h;
  const fallbackZ = sampleSurfaceZ(points, cx, cy, 0.03 * h, m.centerZ + 0.13 * h);
  const skinCol = new THREE.Color(eyes.skinColorHex);
  const lashCol = new THREE.Color(eyes.lashColorHex);
  const vOpen = new THREE.Vector3();
  const vClosed = new THREE.Vector3();

  for (let r = 0; r <= EYELID_ROWS; r++) {
    const v = r / EYELID_ROWS;
    const isLash = r >= EYELID_ROWS - 1;
    const col = isLash ? lashCol : skinCol;
    for (let c = 0; c <= EYELID_COLS; c++) {
      const u = (c / EYELID_COLS) * 2 - 1;
      const arch = Math.sqrt(Math.max(0, 1 - u * u * 0.92));
      const wx = cx + u * hw;
      const yTop = cy + hh * (0.25 + 0.85 * arch);
      const yBot = cy - hh * (0.2 + 0.8 * arch);
      const yOpen = yTop - v * hh * 0.08;
      const yClosed = yTop + (yBot - yTop) * v;
      vOpen.set(wx, yOpen, sampleSurfaceZ(points, wx, yOpen, 0.016 * h, fallbackZ) - 0.008 * h);
      vClosed.set(wx, yClosed, sampleSurfaceZ(points, wx, yClosed, 0.016 * h, fallbackZ) + (isLash ? 0.0032 : 0.0024) * h);
      headBone.worldToLocal(vOpen);
      headBone.worldToLocal(vClosed);
      writeEyeShellVertex((baseOffset + r * (EYELID_COLS + 1) + c) * 3, vOpen, vClosed, col, basePos, blinkDelta, colors);
    }
  }
}

function createConformalEyelidsMesh(
  points: readonly SurfacePoint[],
  headBone: THREE.Bone,
  profile: AvatarFacialProfile,
  metrics: FaceMetrics
): THREE.Mesh {
  const perEye = (EYELID_COLS + 1) * (EYELID_ROWS + 1);
  const total = perEye * 2;
  const basePos = new Float32Array(total * 3);
  const blinkDelta = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);

  populateEyeShellVertices(-1, 0, basePos, blinkDelta, colors, points, headBone, profile.eyes, metrics);
  populateEyeShellVertices(1, perEye, basePos, blinkDelta, colors, points, headBone, profile.eyes, metrics);

  const indices: number[] = [];
  appendGridIndices(indices, 0, EYELID_COLS, EYELID_ROWS);
  appendGridIndices(indices, perEye, EYELID_COLS, EYELID_ROWS);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(basePos, 3));
  geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  const blinkAttr = new THREE.Float32BufferAttribute(blinkDelta, 3);
  blinkAttr.name = BLINK_MORPH_TARGET_NAME;
  geom.morphAttributes.position = [blinkAttr];
  geom.morphTargetsRelative = true;
  geom.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const eyelids = new THREE.Mesh(geom, mat);
  eyelids.name = `${profile.id}_Eyelids_Mesh`;
  eyelids.frustumCulled = false;
  eyelids.updateMorphTargets();
  eyelids.morphTargetDictionary = { Blink: 0 };
  eyelids.morphTargetInfluences = [0];
  return eyelids;
}

/**
 * Synthesizes Botelhinho-compatible facial speaking morphs (`MouthOpen`, `MouthO`,
 * `MouthWide`, `MouthClose`), a conformal 3D mouth cavity mesh, and blinking eyelids
 * (`Blink`) onto calibrated avatars that ship without embedded facial blendshapes.
 */
export function attachAvatarFacialSpeechRig(
  root: THREE.Object3D,
  options: AttachSpeechRigOptions
): AttachSpeechRigResult {
  const profile = resolveAvatarFacialProfile(options.modelPath);
  if (!profile || !options.headBone) {
    return { attached: false, mouthMeshCount: 0, hasBlink: false };
  }

  const faceMesh = findPrimaryFaceMesh(root);
  if (!faceMesh || faceMesh.morphTargetDictionary?.MouthOpen !== undefined) {
    return { attached: false, mouthMeshCount: 0, hasBlink: false };
  }

  // Measure and synthesize in parent-free avatar space so an already-rotating/bobbing
  // scene pivot never bakes an angular or vertical offset into the facial morphs/meshes.
  const savedParent = root.parent;
  root.parent = null;
  try {
    root.updateMatrixWorld(true);
    const metrics = measureAvatarBounds(root);
    const frontPoints = collectFrontFacePoints(faceMesh, metrics);

    synthesizeMouthMorphTargets(faceMesh, profile, metrics);
    const cavity = createConformalMouthCavityMesh(frontPoints, options.headBone, profile, metrics);
    const eyelids = createConformalEyelidsMesh(frontPoints, options.headBone, profile, metrics);
    options.headBone.add(cavity);
    options.headBone.add(eyelids);
  } finally {
    root.parent = savedParent;
    (savedParent ?? root).updateMatrixWorld(true);
  }

  return { attached: true, mouthMeshCount: 2, hasBlink: true };
}
