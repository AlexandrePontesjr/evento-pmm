import * as THREE from "three";

export interface MouthMorphBinding {
  influences: number[];
  indices: number[];
}

export interface AvatarBoneMaps {
  allBones: THREE.Bone[];
  restQuats: Map<THREE.Bone, THREE.Quaternion>;
  restWorldQuats: Map<THREE.Bone, THREE.Quaternion>;
  restPos: Map<THREE.Bone, THREE.Vector3>;
  canonicalNames: Map<THREE.Bone, string>;
  clipQuats: Map<THREE.Bone, THREE.Quaternion>;
  clipPos: Map<THREE.Bone, THREE.Vector3>;
}

const MOUTH_MORPH_NAMES = ["MouthOpen", "MouthO", "MouthWide", "MouthClose"] as const;

const _eIdle = new THREE.Euler();
const _qIdleDelta = new THREE.Quaternion();
const _qIdleTarget = new THREE.Quaternion();
const _qWorldInv = new THREE.Quaternion();

function applyWorldEulerDeltaToQuat(
  target: THREE.Quaternion,
  worldQuat: THREE.Quaternion | undefined,
  pitchX: number,
  yawY: number,
  rollZ: number
): void {
  _eIdle.set(pitchX, yawY, rollZ, "YXZ");
  _qIdleDelta.setFromEuler(_eIdle);
  if (worldQuat) {
    _qWorldInv.copy(worldQuat).invert();
    _qIdleDelta.premultiply(_qWorldInv).multiply(worldQuat);
  }
  target.multiply(_qIdleDelta);
}

/** Collect mouth morph target indices for meshes that support blendshapes. */
export function collectMouthMorphBindings(root: THREE.Object3D): MouthMorphBinding[] {
  const bindings: MouthMorphBinding[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const dict = obj.morphTargetDictionary;
    const influences = obj.morphTargetInfluences;
    if (!dict || !influences) return;
    const indices: number[] = [];
    for (const name of MOUTH_MORPH_NAMES) {
      const idx = dict[name];
      if (typeof idx === "number") indices.push(idx);
    }
    if (indices.length > 0) bindings.push({ influences, indices });
  });
  return bindings;
}

/** Smoothly damp mouth morph weights back to zero when not speaking. */
export function dampMouthMorphsToClosed(bindings: readonly MouthMorphBinding[], dt: number): void {
  const decay = Math.exp(-16 * dt);
  for (const { influences, indices } of bindings) {
    for (const idx of indices) {
      const current = influences[idx] ?? 0;
      influences[idx] = current <= 0.001 ? 0 : current * decay;
    }
  }
}

/** Compute look yaw/pitch angles pointing toward the lottery display stage. */
export function getGiftLookAngles(avatarEl: HTMLDivElement | null): { yaw: number; pitch: number } {
  if (!avatarEl) return { yaw: 0, pitch: 0 };

  const avatarRect = avatarEl.getBoundingClientRect();
  const avatarHeadX = avatarRect.left + avatarRect.width * 0.5;
  const avatarHeadY = avatarRect.top + avatarRect.height * 0.34;

  const stageEl = document.querySelector('[data-testid="lottery-display"]');
  let targetX = window.innerWidth * 0.5;
  let targetY = window.innerHeight * 0.42;

  if (stageEl) {
    const stageRect = stageEl.getBoundingClientRect();
    targetX = stageRect.left + stageRect.width * 0.5;
    targetY = stageRect.top + stageRect.height * 0.38;
  }

  return {
    yaw: THREE.MathUtils.clamp((targetX - avatarHeadX) / 560, -0.78, 0.78),
    pitch: THREE.MathUtils.clamp(-(targetY - avatarHeadY) / 560, -0.22, 0.28),
  };
}

/** Attach balanced warm key, cool rim, and soft fill lights for the mascot stage. */
export function setupSceneLights(scene: THREE.Scene): void {
  scene.add(new THREE.AmbientLight(0xffffff, 1.45));

  const keyLight = new THREE.DirectionalLight(0xfff9ef, 1.85);
  keyLight.position.set(2.5, 4, 3.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x5cc4c6, 1.15);
  rimLight.position.set(-3, 2, -2);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xffdf75, 0.75);
  fillLight.position.set(-2, 1, 2.5);
  scene.add(fillLight);
}

function applyProceduralBoneTarget(
  key: string | undefined,
  worldQuat: THREE.Quaternion | undefined,
  smoothedYaw: number,
  smoothedPitch: number,
  elapsed: number
): void {
  if (key === "head") {
    applyWorldEulerDeltaToQuat(
      _qIdleTarget,
      worldQuat,
      -smoothedPitch * 0.65 + Math.sin(elapsed * 1.5) * 0.025,
      smoothedYaw * 0.44 + Math.sin(elapsed * 0.85) * 0.035,
      Math.sin(elapsed * 1.1) * 0.025
    );
  } else if (key === "neck") {
    applyWorldEulerDeltaToQuat(_qIdleTarget, worldQuat, -smoothedPitch * 0.35, smoothedYaw * 0.22, 0);
  } else if (key === "spine" || key === "spine1") {
    applyWorldEulerDeltaToQuat(_qIdleTarget, worldQuat, Math.sin(elapsed * 2.1) * 0.015, smoothedYaw * 0.06, 0);
  }
}

function applyProceduralSpeechMotion(
  allBones: THREE.Bone[],
  canonicalNames: Map<THREE.Bone, string>,
  restWorldQuats: Map<THREE.Bone, THREE.Quaternion>,
  elapsed: number
): void {
  for (const bone of allBones) {
    const key = canonicalNames.get(bone);
    if (key === "head") {
      const pitchBeat = Math.sin(elapsed * 7.4) * 0.045 + Math.sin(elapsed * 11.8) * 0.02;
      applyWorldEulerDeltaToQuat(
        bone.quaternion,
        restWorldQuats.get(bone),
        pitchBeat,
        Math.sin(elapsed * 3.1) * 0.055,
        Math.sin(elapsed * 4.5) * 0.018
      );
    } else if (key === "jaw") {
      const jawOpen = Math.max(0, Math.sin(elapsed * 12.5) * 0.5 + 0.5) * 0.16;
      _eIdle.set(jawOpen, 0, 0);
      _qIdleDelta.setFromEuler(_eIdle);
      bone.quaternion.multiply(_qIdleDelta);
    }
  }
}

/** Blend animation clip transforms with procedural head/neck/jaw idle and speaking motion. */
export function applyIdleBlend(
  bones: AvatarBoneMaps,
  bodyClipBlend: number,
  smoothedYaw: number,
  smoothedPitch: number,
  elapsed: number,
  proceduralSpeechActive: boolean
): void {
  const { allBones, restQuats, restWorldQuats, restPos, canonicalNames, clipQuats, clipPos } = bones;
  if (bodyClipBlend > 0.001 && bodyClipBlend < 0.999) {
    for (const bone of allBones) {
      clipQuats.get(bone)!.copy(bone.quaternion);
      clipPos.get(bone)!.copy(bone.position);
    }
  }

  if (bodyClipBlend < 0.999) {
    for (const bone of allBones) {
      const rq = restQuats.get(bone)!;
      const rp = restPos.get(bone)!;
      _qIdleTarget.copy(rq);
      applyProceduralBoneTarget(canonicalNames.get(bone), restWorldQuats.get(bone), smoothedYaw, smoothedPitch, elapsed);
      if (bodyClipBlend <= 0.001) {
        bone.quaternion.copy(_qIdleTarget);
        bone.position.copy(rp);
      } else {
        bone.quaternion.copy(_qIdleTarget).slerp(clipQuats.get(bone)!, bodyClipBlend);
        bone.position.copy(rp).lerp(clipPos.get(bone)!, bodyClipBlend);
      }
    }
  }

  if (proceduralSpeechActive) {
    applyProceduralSpeechMotion(allBones, canonicalNames, restWorldQuats, elapsed);
  }
}
