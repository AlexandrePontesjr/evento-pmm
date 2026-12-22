import * as THREE from "three";

const ARM_ALIGNMENT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["leftshoulder", "leftarm"],
  ["leftarm", "leftforearm"],
  ["leftforearm", "lefthand"],
  ["lefthand", "lefthandmiddle1"],
  ["rightshoulder", "rightarm"],
  ["rightarm", "rightforearm"],
  ["rightforearm", "righthand"],
  ["righthand", "righthandmiddle1"],
];

const MAX_SHOULDER_ALIGN_RAD = 0.25;
const MAX_HAND_TWIST_RAD = Math.PI * 0.75;
const CONSTANT_TRACK_EPS = 1e-5;

export interface SavedBoneTransform {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
}

export function saveBoneTransforms(
  bones: Map<string, THREE.Bone>
): Map<THREE.Bone, SavedBoneTransform> {
  const saved = new Map<THREE.Bone, SavedBoneTransform>();
  bones.forEach((bone) => {
    saved.set(bone, {
      pos: bone.position.clone(),
      quat: bone.quaternion.clone(),
      scale: bone.scale.clone(),
    });
  });
  return saved;
}

export function restoreBoneTransforms(saved: Map<THREE.Bone, SavedBoneTransform>): void {
  saved.forEach((tr, bone) => {
    bone.position.copy(tr.pos);
    bone.quaternion.copy(tr.quat);
    bone.scale.copy(tr.scale);
  });
}

function getWorldDirectionBetween(
  a: THREE.Object3D | undefined,
  b: THREE.Object3D | undefined
): THREE.Vector3 | null {
  if (!a || !b) return null;
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  a.getWorldPosition(pa);
  b.getWorldPosition(pb);
  const dir = pb.sub(pa);
  return dir.lengthSq() < 1e-8 ? null : dir.normalize();
}

export function getHandBasis(
  bones: Map<string, THREE.Bone>,
  side: "left" | "right"
): { fwd: THREE.Vector3; across: THREE.Vector3 } | null {
  const hand = bones.get(`${side}hand`);
  const middle = bones.get(`${side}handmiddle1`);
  const index = bones.get(`${side}handindex1`);
  const pinky = bones.get(`${side}handpinky1`);
  if (!hand || !middle || !index || !pinky) return null;

  const pH = new THREE.Vector3();
  const pM = new THREE.Vector3();
  const pI = new THREE.Vector3();
  const pP = new THREE.Vector3();
  hand.getWorldPosition(pH);
  middle.getWorldPosition(pM);
  index.getWorldPosition(pI);
  pinky.getWorldPosition(pP);

  const fwd = pM.sub(pH);
  const rawAcross = pI.sub(pP);
  if (fwd.lengthSq() < 1e-8 || rawAcross.lengthSq() < 1e-8) return null;
  fwd.normalize();
  const across = rawAcross.sub(fwd.clone().multiplyScalar(rawAcross.dot(fwd)));
  if (across.lengthSq() < 1e-8) return null;
  return { fwd, across: across.normalize() };
}

export function applyWorldDeltaToBone(bone: THREE.Bone, worldDelta: THREE.Quaternion): void {
  const curW = new THREE.Quaternion();
  const parentW = new THREE.Quaternion();
  bone.getWorldQuaternion(curW);
  if (bone.parent) bone.parent.getWorldQuaternion(parentW);
  const newW = worldDelta.clone().multiply(curW);
  bone.quaternion.copy(parentW.invert().multiply(newW)).normalize();
}

function measureTwistAngle(
  targetAcross: THREE.Vector3,
  donorAcross: THREE.Vector3,
  axis: THREE.Vector3
): number {
  const cross = new THREE.Vector3().crossVectors(targetAcross, donorAcross);
  const sinA = cross.dot(axis);
  const cosA = THREE.MathUtils.clamp(targetAcross.dot(donorAcross), -1, 1);
  return THREE.MathUtils.clamp(Math.atan2(sinA, cosA), -MAX_HAND_TWIST_RAD, MAX_HAND_TWIST_RAD);
}

function alignHandTwistForSide(
  donorBones: Map<string, THREE.Bone>,
  targetRoot: THREE.Object3D,
  targetBones: Map<string, THREE.Bone>,
  side: "left" | "right"
): void {
  const donorBasis = getHandBasis(donorBones, side);
  if (!donorBasis) return;

  targetRoot.updateMatrixWorld(true);
  const targetBasis = getHandBasis(targetBones, side);
  if (!targetBasis) return;

  const twistAngle = measureTwistAngle(targetBasis.across, donorBasis.across, donorBasis.fwd);
  if (Math.abs(twistAngle) < 0.01) return;

  const forearm = targetBones.get(`${side}forearm`);
  const hand = targetBones.get(`${side}hand`);
  const forearmDir = getWorldDirectionBetween(forearm, hand);
  if (forearm && forearmDir) {
    applyWorldDeltaToBone(forearm, new THREE.Quaternion().setFromAxisAngle(forearmDir, twistAngle * 0.5));
    targetRoot.updateMatrixWorld(true);
  }

  if (!hand) return;
  const updatedBasis = getHandBasis(targetBones, side);
  if (!updatedBasis) return;
  const remAngle = measureTwistAngle(updatedBasis.across, donorBasis.across, donorBasis.fwd);
  applyWorldDeltaToBone(hand, new THREE.Quaternion().setFromAxisAngle(donorBasis.fwd, remAngle));
}

/**
 * Aligns a target skeleton's arm chains and palm roll to match the donor's rest pose
 * (e.g., turning a Tripo T-pose into Botelinho's natural relaxed A-pose).
 */
export function alignTargetArmPoseToDonor(
  donorRoot: THREE.Object3D,
  donorBones: Map<string, THREE.Bone>,
  targetRoot: THREE.Object3D,
  targetBones: Map<string, THREE.Bone>
): void {
  donorRoot.updateMatrixWorld(true);
  const donorDirs = new Map<string, THREE.Vector3>();
  for (const [parentKey, childKey] of ARM_ALIGNMENT_PAIRS) {
    const dir = getWorldDirectionBetween(donorBones.get(parentKey), donorBones.get(childKey));
    if (dir) donorDirs.set(parentKey, dir);
  }

  for (const [parentKey, childKey] of ARM_ALIGNMENT_PAIRS) {
    const wantDir = donorDirs.get(parentKey);
    const bone = targetBones.get(parentKey);
    const child = targetBones.get(childKey);
    if (!wantDir || !bone || !child) continue;

    targetRoot.updateMatrixWorld(true);
    const curDir = getWorldDirectionBetween(bone, child);
    if (!curDir) continue;

    const delta = new THREE.Quaternion().setFromUnitVectors(curDir, wantDir);
    if (parentKey.includes("shoulder")) {
      const angle = 2 * Math.acos(THREE.MathUtils.clamp(Math.abs(delta.w), 0, 1));
      if (angle > MAX_SHOULDER_ALIGN_RAD) {
        delta.slerp(new THREE.Quaternion(), 1 - MAX_SHOULDER_ALIGN_RAD / angle);
      }
    }
    applyWorldDeltaToBone(bone, delta);
  }

  alignHandTwistForSide(donorBones, targetRoot, targetBones, "left");
  alignHandTwistForSide(donorBones, targetRoot, targetBones, "right");
  targetRoot.updateMatrixWorld(true);
}

function findSegmentIndex(times: ArrayLike<number>, t: number): number {
  let lo = 0;
  let hi = times.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function sampleQuaternionTrack(
  track: THREE.KeyframeTrack,
  t: number,
  out: THREE.Quaternion
): void {
  const { times, values } = track;
  const n = times.length;
  if (n === 0) return;
  if (n === 1 || t <= times[0]) {
    out.set(values[0], values[1], values[2], values[3]).normalize();
    return;
  }
  if (t >= times[n - 1]) {
    const o = (n - 1) * 4;
    out.set(values[o], values[o + 1], values[o + 2], values[o + 3]).normalize();
    return;
  }
  const lo = findSegmentIndex(times, t);
  const hi = lo + 1;
  const span = times[hi] - times[lo];
  const alpha = span > 1e-8 ? (t - times[lo]) / span : 0;
  const qa = new THREE.Quaternion(values[lo * 4], values[lo * 4 + 1], values[lo * 4 + 2], values[lo * 4 + 3]);
  const qb = new THREE.Quaternion(values[hi * 4], values[hi * 4 + 1], values[hi * 4 + 2], values[hi * 4 + 3]);
  out.copy(qa).slerp(qb, alpha).normalize();
}

export function sampleVectorTrack(track: THREE.KeyframeTrack, t: number, out: THREE.Vector3): void {
  const { times, values } = track;
  const n = times.length;
  if (n === 0) return;
  if (n === 1 || t <= times[0]) {
    out.set(values[0], values[1], values[2]);
    return;
  }
  if (t >= times[n - 1]) {
    const o = (n - 1) * 3;
    out.set(values[o], values[o + 1], values[o + 2]);
    return;
  }
  const lo = findSegmentIndex(times, t);
  const hi = lo + 1;
  const span = times[hi] - times[lo];
  const alpha = span > 1e-8 ? (t - times[lo]) / span : 0;
  out.set(
    values[lo * 3] + (values[hi * 3] - values[lo * 3]) * alpha,
    values[lo * 3 + 1] + (values[hi * 3 + 1] - values[lo * 3 + 1]) * alpha,
    values[lo * 3 + 2] + (values[hi * 3 + 2] - values[lo * 3 + 2]) * alpha
  );
}

export function collectClipTimes(tracks: readonly THREE.KeyframeTrack[]): number[] {
  const unique = new Set<number>();
  for (const track of tracks) {
    for (let i = 0; i < track.times.length; i++) {
      unique.add(Math.round(track.times[i] * 10000) / 10000);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function isConstantTrack(values: Float32Array, stride: number): boolean {
  const count = values.length / stride;
  if (count <= 2) return false;
  for (let i = 1; i < count; i++) {
    for (let c = 0; c < stride; c++) {
      if (Math.abs(values[i * stride + c] - values[c]) > CONSTANT_TRACK_EPS) return false;
    }
  }
  return true;
}

export function buildCompactVectorTrack(
  name: string,
  times: Float32Array,
  compactTimes: Float32Array,
  values: Float32Array
): THREE.VectorKeyframeTrack {
  if (!isConstantTrack(values, 3)) {
    return new THREE.VectorKeyframeTrack(name, times, values);
  }
  const compact = new Float32Array([values[0], values[1], values[2], values[0], values[1], values[2]]);
  return new THREE.VectorKeyframeTrack(name, compactTimes, compact);
}

export function buildCompactQuaternionTrack(
  name: string,
  times: Float32Array,
  compactTimes: Float32Array,
  values: Float32Array
): THREE.QuaternionKeyframeTrack {
  if (!isConstantTrack(values, 4)) {
    return new THREE.QuaternionKeyframeTrack(name, times, values);
  }
  const compact = new Float32Array([
    values[0], values[1], values[2], values[3],
    values[0], values[1], values[2], values[3],
  ]);
  return new THREE.QuaternionKeyframeTrack(name, compactTimes, compact);
}
