import * as THREE from "three";
import { BLINK_MORPH_TARGET_NAME, SPEECH_MORPH_TARGET_NAMES } from "./avatarSpeechRig";

interface TargetMorphMeshInfo {
  safeName: string;
  dict: Record<string, number>;
  count: number;
}

function getOrderedMorphNames(dict: Record<string, number>): string[] {
  const names: string[] = [];
  for (const [name, idx] of Object.entries(dict)) {
    if (typeof idx === "number" && idx >= 0) names[idx] = name;
  }
  return names;
}

/** Collects ordered morph target name arrays per sanitized mesh node name from a donor root. */
export function collectDonorMorphNames(donorRoot?: THREE.Object3D): Map<string, string[]> {
  const map = new Map<string, string[]>();
  if (!donorRoot) return map;
  donorRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.morphTargetDictionary || !obj.name) return;
    const safeName = THREE.PropertyBinding.sanitizeNodeName(obj.name);
    const ordered = getOrderedMorphNames(obj.morphTargetDictionary);
    if (ordered.length > 0 && !map.has(safeName)) map.set(safeName, ordered);
  });
  return map;
}

/** Collects all meshes on a target avatar root that expose a morphTargetDictionary. */
export function collectTargetMorphMeshes(targetRoot: THREE.Object3D): TargetMorphMeshInfo[] {
  const list: TargetMorphMeshInfo[] = [];
  const seen = new Set<string>();
  targetRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.morphTargetDictionary || !obj.name) return;
    const count =
      obj.morphTargetInfluences?.length ?? Object.keys(obj.morphTargetDictionary).length;
    if (count <= 0) return;
    const safeName = THREE.PropertyBinding.sanitizeNodeName(obj.name);
    if (seen.has(safeName)) return;
    seen.add(safeName);
    list.push({ safeName, dict: obj.morphTargetDictionary, count });
  });
  return list;
}

function resolveDonorTrackMorphNames(
  nodeName: string,
  clipName: string,
  stride: number,
  donorMorphMap: Map<string, string[]>
): string[] | null {
  const safeName = THREE.PropertyBinding.sanitizeNodeName(nodeName);
  const direct = donorMorphMap.get(safeName) ?? donorMorphMap.get(nodeName);
  if (direct && direct.length === stride) return direct;

  if (stride === SPEECH_MORPH_TARGET_NAMES.length && /boca|mouth/i.test(clipName)) {
    return [...SPEECH_MORPH_TARGET_NAMES];
  }
  if (stride === 1 && /blink|piscar/i.test(clipName)) {
    return [BLINK_MORPH_TARGET_NAME];
  }
  return null;
}

function buildRemappedMorphTrack(
  track: THREE.KeyframeTrack,
  donorNames: readonly string[],
  target: TargetMorphMeshInfo
): THREE.NumberKeyframeTrack | null {
  const pairs: Array<[number, number]> = [];
  for (let dIdx = 0; dIdx < donorNames.length; dIdx++) {
    const tIdx = target.dict[donorNames[dIdx]];
    if (typeof tIdx === "number" && tIdx >= 0 && tIdx < target.count) {
      pairs.push([dIdx, tIdx]);
    }
  }
  if (pairs.length === 0) return null;

  const frameCount = track.times.length;
  const donorStride = donorNames.length;
  const out = new Float32Array(frameCount * target.count);
  for (let f = 0; f < frameCount; f++) {
    const srcBase = f * donorStride;
    const dstBase = f * target.count;
    for (let p = 0; p < pairs.length; p++) {
      out[dstBase + pairs[p][1]] = track.values[srcBase + pairs[p][0]];
    }
  }
  return new THREE.NumberKeyframeTrack(
    `${target.safeName}.morphTargetInfluences`,
    new Float32Array(track.times),
    out
  );
}

/**
 * Retargets donor `morphTargetInfluences` tracks (`falar_boca`, `falar_blink`, `piscar`, etc.)
 * onto every matching mesh in `targetRoot` by matching morph target names regardless of node naming.
 */
export function retargetMorphTracksForClip(
  clipName: string,
  donorMorphTracks: readonly { nodeName: string; track: THREE.KeyframeTrack }[],
  donorMorphMap: Map<string, string[]>,
  targetMeshes: readonly TargetMorphMeshInfo[]
): THREE.KeyframeTrack[] {
  if (donorMorphTracks.length === 0) return [];
  if (targetMeshes.length === 0) return donorMorphTracks.map((item) => item.track.clone());

  const emitted = new Set<string>();
  const remapped: THREE.KeyframeTrack[] = [];

  for (const { nodeName, track } of donorMorphTracks) {
    const frameCount = track.times.length;
    if (frameCount === 0) continue;
    const stride = Math.round(track.values.length / frameCount);
    const donorNames = resolveDonorTrackMorphNames(nodeName, clipName, stride, donorMorphMap);
    if (!donorNames) continue;

    for (const target of targetMeshes) {
      if (emitted.has(target.safeName)) continue;
      const mapped = buildRemappedMorphTrack(track, donorNames, target);
      if (!mapped) continue;
      emitted.add(target.safeName);
      remapped.push(mapped);
    }
  }

  return remapped;
}
