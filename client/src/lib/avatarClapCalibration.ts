import * as THREE from "three";
import { applyWorldDeltaToBone, getHandBasis } from "./avatarRetargetMath";

const BASE_HALF_CONTACT_GAP = 0.0015;
const BASE_MIN_CLEARANCE = 0.001;
const REF_SHOULDER_WIDTH = 0.37;
const UPPER_ARM_SHARE = 0.3;
const FOREARM_SHARE = 0.7;
const MAX_ARM_YAW_RAD = 0.65;
const MIN_ARM_YAW_RAD = -0.2;
const MAX_WRIST_ALIGN_RAD = 0.65;
const MAX_FINGER_FLAT_RAD = 0.75;
const FALLBACK_PALM_THICKNESS_RATIO = 0.2;

const FINGER_CHAINS: ReadonlyArray<readonly [string, string]> = [
  ["index1", "index2"],
  ["index2", "index3"],
  ["index3", "index4"],
  ["middle1", "middle2"],
  ["middle2", "middle3"],
  ["middle3", "middle4"],
  ["ring1", "ring2"],
  ["ring2", "ring3"],
  ["ring3", "ring4"],
  ["pinky1", "pinky2"],
  ["pinky2", "pinky3"],
  ["pinky3", "pinky4"],
];

const THUMB_CHAINS: ReadonlyArray<readonly [string, string]> = [
  ["thumb1", "thumb2"],
  ["thumb2", "thumb3"],
  ["thumb3", "thumb4"],
];

const SAMPLE_DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

interface SkinnedVertexSample {
  mesh: THREE.SkinnedMesh;
  basePos: THREE.Vector3;
  joints: [number, number, number, number];
  weights: [number, number, number, number];
}

interface HandSurfaceProbe {
  leftSamples: SkinnedVertexSample[];
  rightSamples: SkinnedVertexSample[];
  fallbackHalfThickness: number;
}

interface CharacterFrame {
  origin: THREE.Vector3;
  invQuat: THREE.Quaternion;
  charQuat: THREE.Quaternion;
  charUpWorld: THREE.Vector3;
  centerX: number;
  unitScale: number;
}

export interface ClapCalibrationInput {
  targetRoot: THREE.Object3D;
  targetBones: Map<string, THREE.Bone>;
  orderedTargetBones: ReadonlyArray<{ key: string; bone: THREE.Bone }>;
  rotBuffers: Map<THREE.Bone, Float32Array>;
  hipsPosBuffer: Float32Array | null;
  targetHipsBone: THREE.Bone | undefined;
  frameCount: number;
}

function toCharX(worldPos: THREE.Vector3, frame: CharacterFrame, tmp: THREE.Vector3): number {
  return tmp.copy(worldPos).sub(frame.origin).applyQuaternion(frame.invQuat).x;
}

function buildCharacterFrame(
  targetRoot: THREE.Object3D,
  targetBones: Map<string, THREE.Bone>
): CharacterFrame {
  targetRoot.updateMatrixWorld(true);
  const origin = new THREE.Vector3();
  const charQuat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  targetRoot.matrixWorld.decompose(origin, charQuat, scale);
  const invQuat = charQuat.clone().invert();
  const charUpWorld = new THREE.Vector3(0, 1, 0).applyQuaternion(charQuat).normalize();

  const frame: CharacterFrame = { origin, invQuat, charQuat, charUpWorld, centerX: 0, unitScale: 1 };
  const lArm = targetBones.get("leftarm");
  const rArm = targetBones.get("rightarm");
  if (lArm && rArm) {
    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    lArm.getWorldPosition(pL);
    rArm.getWorldPosition(pR);
    const lX = toCharX(pL, frame, tmp);
    const rX = toCharX(pR, frame, tmp);
    frame.centerX = 0.5 * (lX + rX);
    const shoulderW = pL.distanceTo(pR);
    if (shoulderW > 0.01) frame.unitScale = shoulderW / REF_SHOULDER_WIDTH;
  }
  return frame;
}

function computePalmNormal(
  bones: Map<string, THREE.Bone>,
  side: "left" | "right"
): { fwd: THREE.Vector3; across: THREE.Vector3; palmN: THREE.Vector3 } | null {
  const basis = getHandBasis(bones, side);
  if (!basis) return null;
  const palmN = new THREE.Vector3().crossVectors(basis.fwd, basis.across).normalize();
  if (side === "right") palmN.negate();
  return { fwd: basis.fwd, across: basis.across, palmN };
}

function evaluateSkinnedSample(sample: SkinnedVertexSample, out: THREE.Vector3): THREE.Vector3 {
  const bones = sample.mesh.skeleton.bones;
  const ibms = sample.mesh.skeleton.boneInverses;
  const tmp = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  out.set(0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const w = sample.weights[k];
    if (w <= 0) continue;
    const bi = sample.joints[k];
    if (!bones[bi] || !ibms[bi]) continue;
    mat.multiplyMatrices(bones[bi].matrixWorld, ibms[bi]);
    tmp.copy(sample.basePos).applyMatrix4(mat).multiplyScalar(w);
    out.add(tmp);
  }
  return out;
}

function updateBoneExtremeSlots(
  mesh: THREE.SkinnedMesh,
  vertIdx: number,
  sideBoneSet: Set<THREE.Bone>,
  perBoneExtremes: Map<THREE.Bone, Array<{ score: number; sample: SkinnedVertexSample }>>,
  worldPos: THREE.Vector3
): void {
  const si = mesh.geometry.getAttribute("skinIndex");
  const sw = mesh.geometry.getAttribute("skinWeight");
  const bones = mesh.skeleton.bones;

  let sideW = 0;
  let bestBone: THREE.Bone | null = null;
  let bestW = 0;
  const joints: [number, number, number, number] = [0, 0, 0, 0];
  const weights: [number, number, number, number] = [0, 0, 0, 0];

  for (let k = 0; k < 4; k++) {
    const bi = si.getComponent(vertIdx, k);
    const w = sw.getComponent(vertIdx, k);
    joints[k] = bi;
    weights[k] = w;
    const b = bones[bi];
    if (b && sideBoneSet.has(b)) {
      sideW += w;
      if (w > bestW) {
        bestW = w;
        bestBone = b;
      }
    }
  }
  if (sideW < 0.45 || !bestBone) return;

  const pos = mesh.geometry.getAttribute("position");
  const basePos = new THREE.Vector3().fromBufferAttribute(pos, vertIdx);
  const sample: SkinnedVertexSample = { mesh, basePos, joints, weights };
  evaluateSkinnedSample(sample, worldPos);

  let slots = perBoneExtremes.get(bestBone);
  if (!slots) {
    slots = SAMPLE_DIRS.map(() => ({ score: -Infinity, sample }));
    perBoneExtremes.set(bestBone, slots);
  }
  for (let d = 0; d < SAMPLE_DIRS.length; d++) {
    const score =
      worldPos.x * SAMPLE_DIRS[d][0] +
      worldPos.y * SAMPLE_DIRS[d][1] +
      worldPos.z * SAMPLE_DIRS[d][2];
    if (score > slots[d].score) slots[d] = { score, sample };
  }
}

function collectExtremeSamplesForSide(
  targetRoot: THREE.Object3D,
  sideBoneSet: Set<THREE.Bone>
): SkinnedVertexSample[] {
  const perBoneExtremes = new Map<THREE.Bone, Array<{ score: number; sample: SkinnedVertexSample }>>();
  const worldPos = new THREE.Vector3();

  targetRoot.traverse((obj) => {
    if (!(obj instanceof THREE.SkinnedMesh) || !obj.skeleton) return;
    const pos = obj.geometry.getAttribute("position");
    const si = obj.geometry.getAttribute("skinIndex");
    const sw = obj.geometry.getAttribute("skinWeight");
    if (!pos || !si || !sw) return;
    for (let i = 0; i < pos.count; i++) {
      updateBoneExtremeSlots(obj, i, sideBoneSet, perBoneExtremes, worldPos);
    }
  });

  const unique: SkinnedVertexSample[] = [];
  const seen = new Set<SkinnedVertexSample>();
  perBoneExtremes.forEach((slots) => {
    for (const slot of slots) {
      if (seen.has(slot.sample)) continue;
      seen.add(slot.sample);
      unique.push(slot.sample);
    }
  });
  return unique;
}

function buildHandSurfaceProbe(
  targetRoot: THREE.Object3D,
  targetBones: Map<string, THREE.Bone>,
  unitScale: number
): HandSurfaceProbe {
  const leftSet = new Set<THREE.Bone>();
  const rightSet = new Set<THREE.Bone>();
  targetBones.forEach((bone, key) => {
    if (key.startsWith("lefthand") && !key.includes("thumb")) leftSet.add(bone);
    if (key.startsWith("righthand") && !key.includes("thumb")) rightSet.add(bone);
  });

  const lHand = targetBones.get("lefthand");
  const lMid = targetBones.get("lefthandmiddle1");
  let handLen = 0.07 * unitScale;
  if (lHand && lMid) {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    lHand.getWorldPosition(a);
    lMid.getWorldPosition(b);
    const d = a.distanceTo(b);
    if (d > 0.005) handLen = d;
  }

  return {
    leftSamples: collectExtremeSamplesForSide(targetRoot, leftSet),
    rightSamples: collectExtremeSamplesForSide(targetRoot, rightSet),
    fallbackHalfThickness: THREE.MathUtils.clamp(
      handLen * FALLBACK_PALM_THICKNESS_RATIO,
      0.014 * unitScale,
      0.026 * unitScale
    ),
  };
}

function measureSideInnerX(
  side: "left" | "right",
  probe: HandSurfaceProbe,
  targetBones: Map<string, THREE.Bone>,
  frame: CharacterFrame
): number | null {
  const samples = side === "left" ? probe.leftSamples : probe.rightSamples;
  const tmpW = new THREE.Vector3();
  const tmpC = new THREE.Vector3();

  if (samples.length > 0) {
    let extreme = side === "left" ? Infinity : -Infinity;
    for (const s of samples) {
      evaluateSkinnedSample(s, tmpW);
      const x = toCharX(tmpW, frame, tmpC);
      extreme = side === "left" ? Math.min(extreme, x) : Math.max(extreme, x);
    }
    return Number.isFinite(extreme) ? extreme : null;
  }

  const keys = [
    `${side}hand`,
    `${side}handmiddle1`,
    `${side}handmiddle2`,
    `${side}handmiddle3`,
    `${side}handindex1`,
    `${side}handpinky1`,
  ];
  let extreme = side === "left" ? Infinity : -Infinity;
  let found = false;
  for (const k of keys) {
    const b = targetBones.get(k);
    if (!b) continue;
    b.getWorldPosition(tmpW);
    const x = toCharX(tmpW, frame, tmpC);
    extreme = side === "left" ? Math.min(extreme, x) : Math.max(extreme, x);
    found = true;
  }
  if (!found) return null;
  return side === "left" ? extreme - probe.fallbackHalfThickness : extreme + probe.fallbackHalfThickness;
}

function applyFrameFromBuffers(input: ClapCalibrationInput, frameIdx: number): void {
  for (const { bone } of input.orderedTargetBones) {
    const buf = input.rotBuffers.get(bone);
    if (!buf) continue;
    const o = frameIdx * 4;
    bone.quaternion.set(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]).normalize();
  }
  if (input.hipsPosBuffer && input.targetHipsBone) {
    const o = frameIdx * 3;
    input.targetHipsBone.position.set(
      input.hipsPosBuffer[o],
      input.hipsPosBuffer[o + 1],
      input.hipsPosBuffer[o + 2]
    );
  }
  input.targetRoot.updateMatrixWorld(true);
}

function writeBoneToBuffer(
  bone: THREE.Bone | undefined,
  rotBuffers: Map<THREE.Bone, Float32Array>,
  frameIdx: number
): void {
  if (!bone) return;
  const buf = rotBuffers.get(bone);
  if (!buf) return;
  const q = bone.quaternion;
  const o = frameIdx * 4;
  let x = q.x;
  let y = q.y;
  let z = q.z;
  let w = q.w;
  if (frameIdx > 0) {
    const prevDot = buf[o - 4] * x + buf[o - 3] * y + buf[o - 2] * z + buf[o - 1] * w;
    if (prevDot < 0) {
      x = -x;
      y = -y;
      z = -z;
      w = -w;
    }
  }
  buf[o] = x;
  buf[o + 1] = y;
  buf[o + 2] = z;
  buf[o + 3] = w;
}

function applyArmOutwardYaw(
  targetRoot: THREE.Object3D,
  targetBones: Map<string, THREE.Bone>,
  side: "left" | "right",
  yawRad: number,
  charUpWorld: THREE.Vector3
): void {
  if (Math.abs(yawRad) < 1e-5) return;
  const signedYaw = side === "left" ? yawRad : -yawRad;
  const arm = targetBones.get(`${side}arm`);
  const forearm = targetBones.get(`${side}forearm`);
  if (arm) {
    applyWorldDeltaToBone(arm, new THREE.Quaternion().setFromAxisAngle(charUpWorld, signedYaw * UPPER_ARM_SHARE));
    targetRoot.updateMatrixWorld(true);
  }
  if (forearm) {
    applyWorldDeltaToBone(forearm, new THREE.Quaternion().setFromAxisAngle(charUpWorld, signedYaw * FOREARM_SHARE));
    targetRoot.updateMatrixWorld(true);
  }
}

function alignPalmToContactPlane(
  targetRoot: THREE.Object3D,
  targetBones: Map<string, THREE.Bone>,
  side: "left" | "right",
  blendWeight: number,
  charQuat: THREE.Quaternion
): void {
  const hand = targetBones.get(`${side}hand`);
  if (!hand || blendWeight <= 0.01) return;
  const palm = computePalmNormal(targetBones, side);
  if (!palm) return;

  const wantLocalN = new THREE.Vector3(side === "left" ? -0.985 : 0.985, -0.17, 0).normalize();
  const wantWorldN = wantLocalN.applyQuaternion(charQuat).normalize();
  const delta = new THREE.Quaternion().setFromUnitVectors(palm.palmN, wantWorldN);
  const fullAngle = 2 * Math.acos(THREE.MathUtils.clamp(Math.abs(delta.w), 0, 1));
  if (fullAngle < 0.005) return;

  const targetAngle = Math.min(fullAngle * blendWeight, MAX_WRIST_ALIGN_RAD);
  delta.slerp(new THREE.Quaternion(), 1 - targetAngle / fullAngle);
  applyWorldDeltaToBone(hand, delta);
  targetRoot.updateMatrixWorld(true);
}

function flattenFingersForClap(
  targetRoot: THREE.Object3D,
  targetBones: Map<string, THREE.Bone>,
  side: "left" | "right",
  chains: ReadonlyArray<readonly [string, string]>,
  maxInwardDot: number
): void {
  const palm = computePalmNormal(targetBones, side);
  if (!palm) return;
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const segDir = new THREE.Vector3();
  const flatDir = new THREE.Vector3();

  for (const [bSuffix, childSuffix] of chains) {
    const bone = targetBones.get(`${side}hand${bSuffix}`);
    const child = targetBones.get(`${side}hand${childSuffix}`);
    if (!bone || !child) continue;

    bone.getWorldPosition(pA);
    child.getWorldPosition(pB);
    segDir.copy(pB).sub(pA);
    if (segDir.lengthSq() < 1e-8) continue;
    segDir.normalize();

    const inwardDot = segDir.dot(palm.palmN);
    if (inwardDot <= maxInwardDot) continue;

    flatDir.copy(segDir).addScaledVector(palm.palmN, -(inwardDot - maxInwardDot)).normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(segDir, flatDir);
    const angle = 2 * Math.acos(THREE.MathUtils.clamp(Math.abs(delta.w), 0, 1));
    if (angle > MAX_FINGER_FLAT_RAD) {
      delta.slerp(new THREE.Quaternion(), 1 - MAX_FINGER_FLAT_RAD / angle);
    }
    applyWorldDeltaToBone(bone, delta);
    targetRoot.updateMatrixWorld(true);
  }
}

function applyClapPoseAdjustments(
  input: ClapCalibrationInput,
  frameIdx: number,
  leftYaw: number,
  rightYaw: number,
  palmBlend: number,
  frame: CharacterFrame
): void {
  applyFrameFromBuffers(input, frameIdx);
  applyArmOutwardYaw(input.targetRoot, input.targetBones, "left", leftYaw, frame.charUpWorld);
  applyArmOutwardYaw(input.targetRoot, input.targetBones, "right", rightYaw, frame.charUpWorld);
  alignPalmToContactPlane(input.targetRoot, input.targetBones, "left", palmBlend, frame.charQuat);
  alignPalmToContactPlane(input.targetRoot, input.targetBones, "right", palmBlend, frame.charQuat);
  flattenFingersForClap(input.targetRoot, input.targetBones, "left", FINGER_CHAINS, 0.0);
  flattenFingersForClap(input.targetRoot, input.targetBones, "right", FINGER_CHAINS, 0.0);
  flattenFingersForClap(input.targetRoot, input.targetBones, "left", THUMB_CHAINS, 0.02);
  flattenFingersForClap(input.targetRoot, input.targetBones, "right", THUMB_CHAINS, 0.02);
}

function solveSideYawForTargetX(
  input: ClapCalibrationInput,
  frameIdx: number,
  side: "left" | "right",
  targetX: number,
  palmBlend: number,
  probe: HandSurfaceProbe,
  frame: CharacterFrame
): number {
  let lo = MIN_ARM_YAW_RAD;
  let hi = MAX_ARM_YAW_RAD;

  for (let iter = 0; iter < 10; iter++) {
    const mid = 0.5 * (lo + hi);
    applyClapPoseAdjustments(
      input,
      frameIdx,
      side === "left" ? mid : 0,
      side === "right" ? mid : 0,
      palmBlend,
      frame
    );
    const curX = measureSideInnerX(side, probe, input.targetBones, frame);
    if (curX === null) return 0;
    const needsMoreOutward = side === "left" ? curX < targetX : curX > targetX;
    if (needsMoreOutward) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

function collectModifiedClapBones(targetBones: Map<string, THREE.Bone>): THREE.Bone[] {
  const modified: THREE.Bone[] = [];
  for (const side of ["left", "right"] as const) {
    for (const key of [`${side}arm`, `${side}forearm`, `${side}hand`]) {
      const bone = targetBones.get(key);
      if (bone) modified.push(bone);
    }
    for (const [bSuffix] of [...FINGER_CHAINS, ...THUMB_CHAINS]) {
      const fb = targetBones.get(`${side}hand${bSuffix}`);
      if (fb) modified.push(fb);
    }
  }
  return modified;
}

function ensureFrameClearance(
  input: ClapCalibrationInput,
  frameIdx: number,
  baseLeftYaw: number,
  baseRightYaw: number,
  palmBlend: number,
  probe: HandSurfaceProbe,
  frame: CharacterFrame
): void {
  const halfContact = BASE_HALF_CONTACT_GAP * frame.unitScale;
  const minClear = BASE_MIN_CLEARANCE * frame.unitScale;
  let yawL = baseLeftYaw;
  let yawR = baseRightYaw;
  applyClapPoseAdjustments(input, frameIdx, yawL, yawR, palmBlend, frame);

  const lX = measureSideInnerX("left", probe, input.targetBones, frame);
  const rX = measureSideInnerX("right", probe, input.targetBones, frame);
  let adjusted = false;

  if (lX !== null && lX < frame.centerX + minClear) {
    yawL = Math.max(
      yawL,
      solveSideYawForTargetX(input, frameIdx, "left", frame.centerX + halfContact, palmBlend, probe, frame)
    );
    adjusted = true;
  }
  if (rX !== null && rX > frame.centerX - minClear) {
    yawR = Math.max(
      yawR,
      solveSideYawForTargetX(input, frameIdx, "right", frame.centerX - halfContact, palmBlend, probe, frame)
    );
    adjusted = true;
  }
  if (adjusted) applyClapPoseAdjustments(input, frameIdx, yawL, yawR, palmBlend, frame);
}

/**
 * Calibrates a retargeted `bater_palmas` clip so avatars with longer arms, narrower shoulders,
 * or curled rest fingers clap cleanly palm-to-palm with zero mesh interpenetration.
 */
export function calibrateClapClipBuffers(input: ClapCalibrationInput): void {
  const { targetRoot, targetBones, rotBuffers, frameCount } = input;
  if (frameCount === 0 || !targetBones.has("lefthand") || !targetBones.has("righthand")) return;

  const frame = buildCharacterFrame(targetRoot, targetBones);
  const probe = buildHandSurfaceProbe(targetRoot, targetBones, frame.unitScale);
  const halfContact = BASE_HALF_CONTACT_GAP * frame.unitScale;

  const rawGaps = new Float32Array(frameCount);
  let minGap = Infinity;
  let maxGap = -Infinity;
  let impactFrame = 0;

  for (let f = 0; f < frameCount; f++) {
    applyFrameFromBuffers(input, f);
    const lX = measureSideInnerX("left", probe, targetBones, frame);
    const rX = measureSideInnerX("right", probe, targetBones, frame);
    const gap = lX !== null && rX !== null ? lX - rX : 0.05 * frame.unitScale;
    rawGaps[f] = gap;
    if (gap < minGap) {
      minGap = gap;
      impactFrame = f;
    }
    if (gap > maxGap) maxGap = gap;
  }

  const baseLeftYaw = solveSideYawForTargetX(
    input, impactFrame, "left", frame.centerX + halfContact, 1.0, probe, frame
  );
  const baseRightYaw = solveSideYawForTargetX(
    input, impactFrame, "right", frame.centerX - halfContact, 1.0, probe, frame
  );

  const gapSpan = Math.max(maxGap - minGap, 0.05 * frame.unitScale);
  const modifiedBones = collectModifiedClapBones(targetBones);

  for (let f = 0; f < frameCount; f++) {
    const closeness = THREE.MathUtils.clamp(1 - (rawGaps[f] - minGap) / gapSpan, 0, 1);
    const smoothClose = closeness * closeness * (3 - 2 * closeness);
    const yawScale = 0.4 + 0.6 * smoothClose;
    const palmBlend = 0.35 + 0.65 * smoothClose;

    ensureFrameClearance(input, f, baseLeftYaw * yawScale, baseRightYaw * yawScale, palmBlend, probe, frame);
    for (const bone of modifiedBones) writeBoneToBuffer(bone, rotBuffers, f);
  }
}
