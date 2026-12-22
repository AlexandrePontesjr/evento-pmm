import * as THREE from "three";
import { withBase } from "./basePath";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  CLAP_ANIMATION_NAME,
  LEGACY_CLAP_ANIMATION_NAME,
  TALK_ANIMATION_NAME,
  resolveClipName,
} from "./botelinhoAnimations";
import {
  alignTargetArmPoseToDonor,
  buildCompactQuaternionTrack,
  buildCompactVectorTrack,
  collectClipTimes,
  restoreBoneTransforms,
  sampleQuaternionTrack,
  sampleVectorTrack,
  saveBoneTransforms,
} from "./avatarRetargetMath";
import { calibrateClapClipBuffers } from "./avatarClapCalibration";
import {
  collectDonorMorphNames,
  collectTargetMorphMeshes,
  retargetMorphTracksForClip,
} from "./avatarMorphRetarget";

export const DONOR_MODEL_PATH = withBase("/models/botelinho-2.glb");
export const DEFAULT_AVATAR_TARGET_HEIGHT = 1.55;

export interface DonorRigData {
  clips: THREE.AnimationClip[];
  hipsHeight: number | null;
  donorRoot?: THREE.Object3D;
}

export interface RetargetOptions {
  donorHipsHeight?: number | null;
  targetHipsHeight?: number | null;
  includeMorphTracks?: boolean;
  donorRoot?: THREE.Object3D;
}

export interface RetargetResult {
  clips: THREE.AnimationClip[];
  alignedRestQuats: Map<THREE.Bone, THREE.Quaternion>;
}

const BONE_ALIAS_MAP: Record<string, string> = {
  pelvis: "hips",
  root: "hips",
  bip01pelvis: "hips",
  spine01: "spine1",
  spine02: "spine2",
  chest: "spine2",
  upperchest: "spine2",
  lclavicle: "leftshoulder",
  rclavicle: "rightshoulder",
  leftclavicle: "leftshoulder",
  rightclavicle: "rightshoulder",
  lupperarm: "leftarm",
  rupperarm: "rightarm",
  leftupperarm: "leftarm",
  rightupperarm: "rightarm",
  lforearm: "leftforearm",
  rforearm: "rightforearm",
  leftlowerarm: "leftforearm",
  rightlowerarm: "rightforearm",
  lhand: "lefthand",
  rhand: "righthand",
  lthigh: "leftupleg",
  rthigh: "rightupleg",
  leftthigh: "leftupleg",
  rightthigh: "rightupleg",
  lcalf: "leftleg",
  rcalf: "rightleg",
  leftshin: "leftleg",
  rightshin: "rightleg",
  leftlowerleg: "leftleg",
  rightlowerleg: "rightleg",
  lfoot: "leftfoot",
  rfoot: "rightfoot",
  ltoe: "lefttoebase",
  rtoe: "righttoebase",
};

/**
 * Normalizes Mixamo and common humanoid bone names to a canonical lowercase key.
 */
export function canonicalizeMixamoBoneName(name: string): string {
  const leaf = name.split("/").pop() ?? name;
  const withoutPrefix = leaf
    .replace(/^mixamorig\d*[:_.-]?/i, "")
    .replace(/^(armature|rig|character1?|bip01)[:_.-]/i, "");
  const compact = withoutPrefix.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  return BONE_ALIAS_MAP[compact] ?? compact;
}

/**
 * Parses a Three.js KeyframeTrack name into its target bone/node name and property.
 */
export function parseTrackTarget(
  trackName: string
): { nodeName: string; property: string } | null {
  const dotIdx = trackName.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx >= trackName.length - 1) return null;
  const rawNode = trackName.slice(0, dotIdx);
  const property = trackName.slice(dotIdx + 1);
  const nodeName = rawNode.split("/").pop() ?? rawNode;
  if (!nodeName) return null;
  return { nodeName, property };
}

/**
 * Builds a lookup table mapping canonical Mixamo bone keys to the target skeleton's Bones.
 */
export function buildBoneLookup(root: THREE.Object3D): Map<string, THREE.Bone> {
  const map = new Map<string, THREE.Bone>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Bone)) return;
    const key = canonicalizeMixamoBoneName(obj.name);
    if (key && !map.has(key)) map.set(key, obj);
  });
  return map;
}

/**
 * Computes the height of the Hips bone above the model's base (min.y) in world space.
 */
export function computeHipsHeight(
  root: THREE.Object3D,
  boneLookup?: Map<string, THREE.Bone>
): number | null {
  const lookup = boneLookup ?? buildBoneLookup(root);
  const hips = lookup.get("hips");
  if (!hips) return null;

  root.updateMatrixWorld(true);
  const hipsWorld = new THREE.Vector3();
  hips.getWorldPosition(hipsWorld);

  const box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty()) {
    const relativeY = hipsWorld.y - box.min.y;
    if (Number.isFinite(relativeY) && relativeY > 0.01) return relativeY;
  }

  if (Number.isFinite(hipsWorld.y) && Math.abs(hipsWorld.y) > 0.001) {
    return Math.abs(hipsWorld.y);
  }
  return Math.abs(hips.position.y) > 0.001 ? Math.abs(hips.position.y) : null;
}

/**
 * Normalizes a loaded GLTF scene root so its height matches `targetHeight`,
 * its feet rest on y = 0, and its horizontal center sits at x = 0, z = 0.
 */
export function normalizeAvatarRoot(
  root: THREE.Object3D,
  targetHeight = DEFAULT_AVATAR_TARGET_HEIGHT
): { scale: number; size: THREE.Vector3 } {
  root.scale.setScalar(1);
  root.position.set(0, 0, 0);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const scale = size.y > 0.0001 ? targetHeight / size.y : 1;
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  if (!scaledBox.isEmpty()) {
    root.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
    root.updateMatrixWorld(true);
  }

  return { scale, size };
}

/**
 * Checks whether a model already ships its own core Botelinho/Secret stage animations
 * (clap + speaking) so native avatars bypass donor retargeting.
 */
export function hasRequiredAvatarClips(
  clips: readonly THREE.AnimationClip[] | undefined
): boolean {
  if (!clips || clips.length === 0) return false;
  const names = clips.map((c) => c.name);
  const hasClap =
    resolveClipName(names, CLAP_ANIMATION_NAME, [LEGACY_CLAP_ANIMATION_NAME]) !== null;
  const hasTalk = resolveClipName(names, TALK_ANIMATION_NAME) !== null;
  return hasClap && hasTalk;
}

function computeHipsScaleRatio(
  donorHipsHeight: number | null,
  targetHipsHeight: number | null
): number {
  if (donorHipsHeight && targetHipsHeight && donorHipsHeight > 0.01 && targetHipsHeight > 0.01) {
    return THREE.MathUtils.clamp(targetHipsHeight / donorHipsHeight, 0.25, 4.0);
  }
  return 1;
}

function retargetTracksFallback(
  donorClips: readonly THREE.AnimationClip[],
  targetRoot: THREE.Object3D,
  boneLookup: Map<string, THREE.Bone>,
  hipsScaleRatio: number,
  includeMorphTracks: boolean
): THREE.AnimationClip[] {
  const retargeted: THREE.AnimationClip[] = [];
  const donorMorphMap = new Map<string, string[]>();
  const targetMorphMeshes = includeMorphTracks ? collectTargetMorphMeshes(targetRoot) : [];

  for (const clip of donorClips) {
    const tracks: THREE.KeyframeTrack[] = [];
    const donorMorphEntries: Array<{ nodeName: string; track: THREE.KeyframeTrack }> = [];

    for (const track of clip.tracks) {
      const parsed = parseTrackTarget(track.name);
      if (!parsed) continue;

      if (parsed.property === "morphTargetInfluences") {
        if (includeMorphTracks) donorMorphEntries.push({ nodeName: parsed.nodeName, track });
        continue;
      }

      const canonical = canonicalizeMixamoBoneName(parsed.nodeName);
      const targetBone = boneLookup.get(canonical);
      if (!targetBone) continue;

      const safeTargetName = THREE.PropertyBinding.sanitizeNodeName(targetBone.name);
      if (parsed.property === "quaternion") {
        const cloned = track.clone();
        cloned.name = `${safeTargetName}.quaternion`;
        tracks.push(cloned);
      } else if (parsed.property === "position" && canonical === "hips") {
        const cloned = track.clone();
        cloned.name = `${safeTargetName}.position`;
        if (Math.abs(hipsScaleRatio - 1) > 0.001) {
          const scaledValues = new Float32Array(cloned.values.length);
          for (let i = 0; i < cloned.values.length; i++) {
            scaledValues[i] = cloned.values[i] * hipsScaleRatio;
          }
          cloned.values = scaledValues;
        }
        tracks.push(cloned);
      }
    }

    if (donorMorphEntries.length > 0) {
      tracks.push(
        ...retargetMorphTracksForClip(clip.name, donorMorphEntries, donorMorphMap, targetMorphMeshes)
      );
    }

    if (tracks.length > 0) {
      retargeted.push(new THREE.AnimationClip(clip.name, clip.duration, tracks));
    }
  }

  return retargeted;
}

/**
 * Full world-space skeleton retargeting from a donor scene (`botelinho-2.glb`) onto any
 * Mixamo/Tripo humanoid avatar:
 * 1. Aligns target arm chains + palm twist to donor's rest A-pose (eliminates T-pose stiffness).
 * 2. Computes world-space rotation deltas from donor rest pose per keyframe and maps them
 *    through each target bone's exact parent/rest coordinate frame (handles Z-up Tripo armatures
 *    and arbitrary bone roll differences with zero collapse or limb twisting).
 * 3. Maps Hips world translation deltas into target Armature local space scaled by hips height.
 */
export function retargetClipsWithPose(
  donorClips: readonly THREE.AnimationClip[],
  targetRoot: THREE.Object3D,
  options: RetargetOptions = {}
): RetargetResult {
  const targetBones = buildBoneLookup(targetRoot);
  const alignedRestQuats = new Map<THREE.Bone, THREE.Quaternion>();
  if (targetBones.size === 0) return { clips: [], alignedRestQuats };

  const targetHipsHeight =
    options.targetHipsHeight !== undefined
      ? options.targetHipsHeight
      : computeHipsHeight(targetRoot, targetBones);
  const donorHipsHeight =
    options.donorHipsHeight !== undefined
      ? options.donorHipsHeight
      : options.donorRoot
        ? computeHipsHeight(options.donorRoot)
        : null;
  const hipsScaleRatio = computeHipsScaleRatio(donorHipsHeight, targetHipsHeight);

  if (!options.donorRoot) {
    return {
      clips: retargetTracksFallback(
        donorClips,
        targetRoot,
        targetBones,
        hipsScaleRatio,
        Boolean(options.includeMorphTracks)
      ),
      alignedRestQuats,
    };
  }

  const donorRoot = options.donorRoot;
  const donorBones = buildBoneLookup(donorRoot);
  if (donorBones.size === 0) {
    return {
      clips: retargetTracksFallback(
        donorClips,
        targetRoot,
        targetBones,
        hipsScaleRatio,
        Boolean(options.includeMorphTracks)
      ),
      alignedRestQuats,
    };
  }

  const savedDonor = saveBoneTransforms(donorBones);
  const savedTarget = saveBoneTransforms(targetBones);

  try {
    donorRoot.updateMatrixWorld(true);
    targetRoot.updateMatrixWorld(true);

    const donorRestWorldQuats = new Map<string, THREE.Quaternion>();
    donorBones.forEach((bone, key) => {
      const q = new THREE.Quaternion();
      bone.getWorldQuaternion(q);
      donorRestWorldQuats.set(key, q);
    });
    const donorHipsBone = donorBones.get("hips");
    const donorHipsRestWorldPos = new THREE.Vector3();
    donorHipsBone?.getWorldPosition(donorHipsRestWorldPos);

    alignTargetArmPoseToDonor(donorRoot, donorBones, targetRoot, targetBones);

    const targetAlignedWorldQuats = new Map<THREE.Bone, THREE.Quaternion>();
    const targetParentRestWorldQuats = new Map<THREE.Bone, THREE.Quaternion>();
    const orderedTargetBones: Array<{ key: string; bone: THREE.Bone }> = [];

    targetRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Bone)) return;
      const key = canonicalizeMixamoBoneName(obj.name);
      if (targetBones.get(key) !== obj) return;
      const wq = new THREE.Quaternion();
      obj.getWorldQuaternion(wq);
      targetAlignedWorldQuats.set(obj, wq);
      alignedRestQuats.set(obj, obj.quaternion.clone());

      const pwq = new THREE.Quaternion();
      if (obj.parent) obj.parent.getWorldQuaternion(pwq);
      targetParentRestWorldQuats.set(obj, pwq);

      if (donorBones.has(key)) orderedTargetBones.push({ key, bone: obj });
    });

    const targetHipsBone = targetBones.get("hips");
    const targetHipsRestLocalPos = targetHipsBone ? targetHipsBone.position.clone() : new THREE.Vector3();
    const targetHipsParentInvLinear = new THREE.Matrix3();
    if (targetHipsBone?.parent) {
      targetHipsBone.parent.updateMatrixWorld(true);
      targetHipsParentInvLinear.setFromMatrix4(targetHipsBone.parent.matrixWorld.clone().invert());
    }

    const retargetedClips: THREE.AnimationClip[] = [];
    const tmpQuat = new THREE.Quaternion();
    const tmpDonorW = new THREE.Quaternion();
    const tmpDeltaW = new THREE.Quaternion();
    const tmpWantW = new THREE.Quaternion();
    const tmpParentInv = new THREE.Quaternion();
    const tmpLocalQ = new THREE.Quaternion();
    const tmpVec = new THREE.Vector3();
    const tmpHipsWorld = new THREE.Vector3();

    const donorMorphMap = options.includeMorphTracks ? collectDonorMorphNames(donorRoot) : new Map<string, string[]>();
    const targetMorphMeshes = options.includeMorphTracks ? collectTargetMorphMeshes(targetRoot) : [];

    for (const clip of donorClips) {
      const donorRotTracks = new Map<string, THREE.KeyframeTrack>();
      let donorHipsPosTrack: THREE.KeyframeTrack | null = null;
      const donorMorphEntries: Array<{ nodeName: string; track: THREE.KeyframeTrack }> = [];

      for (const track of clip.tracks) {
        const parsed = parseTrackTarget(track.name);
        if (!parsed) continue;
        if (parsed.property === "morphTargetInfluences") {
          if (options.includeMorphTracks) donorMorphEntries.push({ nodeName: parsed.nodeName, track });
          continue;
        }
        const key = canonicalizeMixamoBoneName(parsed.nodeName);
        if (!donorBones.has(key)) continue;
        if (parsed.property === "quaternion") donorRotTracks.set(key, track);
        else if (parsed.property === "position" && key === "hips") donorHipsPosTrack = track;
      }

      const morphTracks = retargetMorphTracksForClip(
        clip.name,
        donorMorphEntries,
        donorMorphMap,
        targetMorphMeshes
      );

      const activeTracks: THREE.KeyframeTrack[] = Array.from(donorRotTracks.values());
      if (donorHipsPosTrack) activeTracks.push(donorHipsPosTrack);
      if (activeTracks.length === 0) {
        if (morphTracks.length > 0) retargetedClips.push(new THREE.AnimationClip(clip.name, clip.duration, morphTracks));
        continue;
      }

      const times = collectClipTimes(activeTracks);
      const frameCount = times.length;
      if (frameCount === 0) continue;

      const rotBuffers = new Map<THREE.Bone, Float32Array>();
      for (const { key, bone } of orderedTargetBones) {
        if (donorRotTracks.has(key)) rotBuffers.set(bone, new Float32Array(frameCount * 4));
      }
      const hipsPosBuffer = donorHipsPosTrack && targetHipsBone ? new Float32Array(frameCount * 3) : null;
      const animWorldQuats = new Map<THREE.Bone, THREE.Quaternion>();

      for (let f = 0; f < frameCount; f++) {
        const t = times[f];
        restoreBoneTransforms(savedDonor);
        donorRotTracks.forEach((track, key) => {
          const dBone = donorBones.get(key);
          if (!dBone) return;
          sampleQuaternionTrack(track, t, tmpQuat);
          dBone.quaternion.copy(tmpQuat);
        });
        if (donorHipsPosTrack && donorHipsBone) {
          sampleVectorTrack(donorHipsPosTrack, t, tmpVec);
          donorHipsBone.position.copy(tmpVec);
        }
        donorRoot.updateMatrixWorld(true);
        animWorldQuats.clear();

        for (const { key, bone } of orderedTargetBones) {
          const dBone = donorBones.get(key)!;
          dBone.getWorldQuaternion(tmpDonorW);
          tmpDeltaW.copy(tmpDonorW).multiply(tmpQuat.copy(donorRestWorldQuats.get(key)!).invert());
          tmpWantW.copy(tmpDeltaW).multiply(targetAlignedWorldQuats.get(bone)!).normalize();

          const parentBone = bone.parent instanceof THREE.Bone ? bone.parent : null;
          const parentW =
            (parentBone ? animWorldQuats.get(parentBone) : undefined) ??
            targetParentRestWorldQuats.get(bone)!;
          tmpLocalQ.copy(tmpParentInv.copy(parentW).invert()).multiply(tmpWantW).normalize();
          animWorldQuats.set(bone, tmpWantW.clone());

          const buf = rotBuffers.get(bone);
          if (buf) {
            const o = f * 4;
            if (f > 0) {
              const prevDot =
                buf[o - 4] * tmpLocalQ.x +
                buf[o - 3] * tmpLocalQ.y +
                buf[o - 2] * tmpLocalQ.z +
                buf[o - 1] * tmpLocalQ.w;
              if (prevDot < 0) tmpLocalQ.set(-tmpLocalQ.x, -tmpLocalQ.y, -tmpLocalQ.z, -tmpLocalQ.w);
            }
            buf[o] = tmpLocalQ.x;
            buf[o + 1] = tmpLocalQ.y;
            buf[o + 2] = tmpLocalQ.z;
            buf[o + 3] = tmpLocalQ.w;
          }
        }

        if (hipsPosBuffer && donorHipsBone && targetHipsBone) {
          donorHipsBone.getWorldPosition(tmpHipsWorld);
          tmpHipsWorld.sub(donorHipsRestWorldPos).multiplyScalar(hipsScaleRatio);
          tmpHipsWorld.applyMatrix3(targetHipsParentInvLinear).add(targetHipsRestLocalPos);
          hipsPosBuffer[f * 3] = tmpHipsWorld.x;
          hipsPosBuffer[f * 3 + 1] = tmpHipsWorld.y;
          hipsPosBuffer[f * 3 + 2] = tmpHipsWorld.z;
        }
      }

      if (resolveClipName([clip.name], CLAP_ANIMATION_NAME, [LEGACY_CLAP_ANIMATION_NAME]) !== null) {
        calibrateClapClipBuffers({
          targetRoot,
          targetBones,
          orderedTargetBones,
          rotBuffers,
          hipsPosBuffer,
          targetHipsBone,
          frameCount,
        });
        alignedRestQuats.forEach((q, b) => b.quaternion.copy(q));
        targetHipsBone?.position.copy(targetHipsRestLocalPos);
        targetRoot.updateMatrixWorld(true);
      }

      const finalTracks: THREE.KeyframeTrack[] = [...morphTracks];
      const timesArr = new Float32Array(times);
      const compactTimes = new Float32Array([times[0], times[frameCount - 1]]);

      if (hipsPosBuffer && targetHipsBone) {
        const safeName = THREE.PropertyBinding.sanitizeNodeName(targetHipsBone.name);
        finalTracks.push(buildCompactVectorTrack(`${safeName}.position`, timesArr, compactTimes, hipsPosBuffer));
      }
      rotBuffers.forEach((buf, bone) => {
        const safeName = THREE.PropertyBinding.sanitizeNodeName(bone.name);
        finalTracks.push(buildCompactQuaternionTrack(`${safeName}.quaternion`, timesArr, compactTimes, buf));
      });

      if (finalTracks.length > 0) {
        retargetedClips.push(new THREE.AnimationClip(clip.name, clip.duration, finalTracks));
      }
    }

    return { clips: retargetedClips, alignedRestQuats };
  } finally {
    restoreBoneTransforms(savedDonor);
    donorRoot.updateMatrixWorld(true);
    restoreBoneTransforms(savedTarget);
    targetRoot.updateMatrixWorld(true);
  }
}

/**
 * Retargets donor Mixamo animation clips onto a target avatar root.
 */
export function retargetClipsToAvatar(
  donorClips: readonly THREE.AnimationClip[],
  targetRoot: THREE.Object3D,
  options: RetargetOptions = {}
): THREE.AnimationClip[] {
  return retargetClipsWithPose(donorClips, targetRoot, options).clips;
}

const donorCache = new Map<string, Promise<DonorRigData>>();

/**
 * Loads and caches the Mixamo donor clips and normalized rig from `/models/botelinho-2.glb`.
 */
export function loadDonorClips(donorPath = DONOR_MODEL_PATH): Promise<DonorRigData> {
  const existing = donorCache.get(donorPath);
  if (existing) return existing;

  const promise = new Promise<DonorRigData>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      donorPath,
      (gltf) => {
        normalizeAvatarRoot(gltf.scene, DEFAULT_AVATAR_TARGET_HEIGHT);
        const hipsHeight = computeHipsHeight(gltf.scene);
        resolve({
          clips: gltf.animations ?? [],
          hipsHeight,
          donorRoot: gltf.scene,
        });
      },
      undefined,
      (err) => {
        donorCache.delete(donorPath);
        reject(err);
      }
    );
  });

  donorCache.set(donorPath, promise);
  return promise;
}

export function clearDonorCache(): void {
  donorCache.clear();
}
