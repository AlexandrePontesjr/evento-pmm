import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { resolveAvatarFacialProfile } from "./avatarFacialProfiles";
import {
  attachAvatarFacialSpeechRig,
  BLINK_MORPH_TARGET_NAME,
  SPEECH_MORPH_TARGET_NAMES,
} from "./avatarSpeechRig";
import {
  buildBoneLookup,
  DEFAULT_AVATAR_TARGET_HEIGHT,
  normalizeAvatarRoot,
  retargetClipsWithPose,
} from "./avatarRetarget";
import { resolveTalkClips } from "./botelinhoAnimations";

interface LoadedTestGlb {
  root: THREE.Group;
  clips: THREE.AnimationClip[];
}

function loadMeshRigAndClipsFromGlb(relPath: string): LoadedTestGlb {
  const buf = fs.readFileSync(path.resolve(process.cwd(), relPath));
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")) as {
    scenes?: Array<{ nodes?: number[] }>;
    nodes?: Array<{
      name?: string;
      children?: number[];
      matrix?: number[];
      translation?: number[];
      rotation?: number[];
      scale?: number[];
      mesh?: number;
    }>;
    meshes?: Array<{
      name?: string;
      extras?: { targetNames?: string[] };
      primitives: Array<{ attributes: { POSITION?: number } }>;
    }>;
    skins?: Array<{ joints?: number[] }>;
    accessors?: Array<{ bufferView?: number; byteOffset?: number; count: number; type: string }>;
    bufferViews?: Array<{ byteOffset?: number }>;
    animations?: Array<{
      name: string;
      samplers: Array<{ input: number; output: number }>;
      channels: Array<{ sampler: number; target: { node?: number; path: string } }>;
    }>;
  };
  const bin = buf.subarray(20 + jsonLen + 8);

  const readAcc = (idx: number): Float32Array => {
    const acc = gltf.accessors![idx];
    const comps = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[acc.type] ?? 1;
    if (acc.bufferView === undefined) return new Float32Array(acc.count * comps);
    const bv = gltf.bufferViews![acc.bufferView];
    const offset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    return new Float32Array(bin.buffer, bin.byteOffset + offset, acc.count * comps);
  };

  const jointSet = new Set((gltf.skins ?? []).flatMap((s) => s.joints ?? []));
  const objs = (gltf.nodes ?? []).map((n, idx) => {
    let obj: THREE.Object3D;
    if (jointSet.has(idx)) {
      obj = new THREE.Bone();
    } else if (n.mesh !== undefined && gltf.meshes?.[n.mesh]) {
      const mDef = gltf.meshes[n.mesh];
      const posIdx = mDef.primitives[0]?.attributes?.POSITION;
      const geom = new THREE.BufferGeometry();
      if (posIdx !== undefined) {
        geom.setAttribute("position", new THREE.Float32BufferAttribute(readAcc(posIdx), 3));
      }
      const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
      const targetNames = mDef.extras?.targetNames;
      if (targetNames && targetNames.length > 0) {
        const dict: Record<string, number> = {};
        targetNames.forEach((t, ti) => {
          dict[t] = ti;
        });
        mesh.morphTargetDictionary = dict;
        mesh.morphTargetInfluences = new Array(targetNames.length).fill(0);
      }
      obj = mesh;
    } else {
      obj = new THREE.Object3D();
    }
    obj.name = n.name ? THREE.PropertyBinding.sanitizeNodeName(n.name) : `node_${idx}`;
    if (n.matrix) {
      new THREE.Matrix4().fromArray(n.matrix).decompose(obj.position, obj.quaternion, obj.scale);
    } else {
      if (n.translation) obj.position.fromArray(n.translation);
      if (n.rotation) obj.quaternion.fromArray(n.rotation);
      if (n.scale) obj.scale.fromArray(n.scale);
    }
    return obj;
  });

  (gltf.nodes ?? []).forEach((n, idx) => {
    (n.children ?? []).forEach((c) => objs[idx].add(objs[c]));
  });
  const root = new THREE.Group();
  (gltf.scenes?.[0]?.nodes ?? []).forEach((i) => root.add(objs[i]));
  root.updateMatrixWorld(true);

  const clips = (gltf.animations ?? []).map((anim) => {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const ch of anim.channels) {
      if (ch.target.node === undefined) continue;
      const nodeName = gltf.nodes?.[ch.target.node]?.name;
      if (!nodeName) continue;
      const safe = THREE.PropertyBinding.sanitizeNodeName(nodeName);
      const s = anim.samplers[ch.sampler];
      const times = readAcc(s.input);
      const vals = readAcc(s.output);
      if (ch.target.path === "rotation") {
        tracks.push(new THREE.QuaternionKeyframeTrack(`${safe}.quaternion`, times, vals));
      } else if (ch.target.path === "translation") {
        tracks.push(new THREE.VectorKeyframeTrack(`${safe}.position`, times, vals));
      } else if (ch.target.path === "weights") {
        tracks.push(new THREE.NumberKeyframeTrack(`${safe}.morphTargetInfluences`, times, vals));
      }
    }
    return new THREE.AnimationClip(anim.name, -1, tracks);
  });

  return { root, clips };
}

describe("avatarSpeechRig & facial morph retargeting", () => {
  it("resolves calibrated facial profiles for Beatriz and RenatinhoJr only", () => {
    assert.equal(resolveAvatarFacialProfile("/models/beatriz.glb")?.id, "beatriz");
    assert.equal(resolveAvatarFacialProfile("/sorteio-pmm/models/beatriz.glb?v=2")?.id, "beatriz");
    assert.equal(resolveAvatarFacialProfile("/models/renatinho-jr.glb")?.id, "renatinho");
    assert.equal(resolveAvatarFacialProfile("/models/botelinho-2.glb"), null);
    assert.equal(resolveAvatarFacialProfile("/models/secret.glb"), null);
  });

  it("synthesizes Botelhinho-equivalent mouth morphs, cavity, eyelids, and all 14 speaking/blink clips for Beatriz and RenatinhoJr", () => {
    const donor = loadMeshRigAndClipsFromGlb("client/public/models/botelinho-2.glb");
    normalizeAvatarRoot(donor.root, DEFAULT_AVATAR_TARGET_HEIGHT);

    for (const [modelPath, relPath, prefix] of [
      ["/models/beatriz.glb", "client/public/models/beatriz.glb", "beatriz"],
      ["/models/renatinho-jr.glb", "client/public/models/renatinho-jr.glb", "renatinho"],
    ] as const) {
      const target = loadMeshRigAndClipsFromGlb(relPath);
      normalizeAvatarRoot(target.root, DEFAULT_AVATAR_TARGET_HEIGHT);
      const bones = buildBoneLookup(target.root);
      const headBone = bones.get("head");
      assert.ok(headBone, `${prefix} missing head bone`);

      const attached = attachAvatarFacialSpeechRig(target.root, { modelPath, headBone });
      assert.deepEqual(attached, { attached: true, mouthMeshCount: 2, hasBlink: true });

      const mouthMeshes: THREE.Mesh[] = [];
      let eyelidMesh: THREE.Mesh | null = null;
      target.root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.morphTargetDictionary) return;
        if (obj.morphTargetDictionary.MouthOpen !== undefined) mouthMeshes.push(obj);
        if (obj.morphTargetDictionary[BLINK_MORPH_TARGET_NAME] !== undefined) eyelidMesh = obj;
      });

      assert.equal(mouthMeshes.length, 2, `${prefix} should have face + cavity mouth meshes`);
      assert.ok(eyelidMesh, `${prefix} should have eyelid blink mesh`);
      assert.equal(eyelidMesh!.parent, headBone, `${prefix} eyelids must be parented to head bone`);

      const cavityMesh = mouthMeshes.find((m) => m.name === `${prefix}_Mouth_Mesh`);
      assert.ok(cavityMesh, `${prefix} missing conformal mouth cavity mesh`);
      assert.equal(cavityMesh!.parent, headBone, `${prefix} mouth cavity must be parented to head bone`);

      const faceMesh = mouthMeshes.find((m) => m !== cavityMesh)!;
      const morphAttrs = faceMesh.geometry.morphAttributes.position;
      assert.equal(morphAttrs.length, SPEECH_MORPH_TARGET_NAMES.length);
      for (let t = 0; t < SPEECH_MORPH_TARGET_NAMES.length; t++) {
        const arr = morphAttrs[t].array;
        let nonZero = 0;
        let maxMag = 0;
        for (let i = 0; i < arr.length; i += 3) {
          const mag = Math.hypot(arr[i], arr[i + 1], arr[i + 2]);
          assert.ok(Number.isFinite(mag), `${prefix} non-finite morph delta`);
          if (mag <= 1e-4) continue;
          nonZero++;
          if (mag > maxMag) maxMag = mag;
        }
        assert.ok(nonZero > 40, `${prefix} ${SPEECH_MORPH_TARGET_NAMES[t]} affected too few vertices: ${nonZero}`);
        assert.ok(maxMag > 0.001, `${prefix} ${SPEECH_MORPH_TARGET_NAMES[t]} max displacement too small: ${maxMag}`);
      }

      // Cavity sits tucked back at rest and advances forward (+Z world) on MouthOpen
      const cavBaseAttr = cavityMesh!.geometry.getAttribute("position");
      const cavOpenDelta = cavityMesh!.geometry.morphAttributes.position[0];
      const pBaseW = new THREE.Vector3().fromBufferAttribute(cavBaseAttr, 0).applyMatrix4(cavityMesh!.matrixWorld);
      const pOpenW = new THREE.Vector3(
        cavBaseAttr.getX(0) + cavOpenDelta.getX(0),
        cavBaseAttr.getY(0) + cavOpenDelta.getY(0),
        cavBaseAttr.getZ(0) + cavOpenDelta.getZ(0)
      ).applyMatrix4(cavityMesh!.matrixWorld);
      assert.ok(
        pOpenW.z > pBaseW.z + 0.012,
        `${prefix} cavity should advance forward on MouthOpen: baseZ=${pBaseW.z}, openZ=${pOpenW.z}`
      );

      // Retarget all 14 clips including falar_boca and *_blink
      const { clips } = retargetClipsWithPose(donor.clips, target.root, {
        donorRoot: donor.root,
        includeMorphTracks: true,
      });
      const clipNames = clips.map((c) => c.name);
      for (const expected of [
        "falar",
        "falar_boca",
        "falar_blink",
        "piscar",
        "bater_palmas",
        "bater_palmas_blink",
        "impaciente",
        "impaciente_blink",
        "cocar_cabeca",
        "cocar_cabeca_blink",
        "comemorar",
        "comemorar_blink",
        "acenar",
        "acenar_blink",
      ]) {
        assert.ok(clipNames.includes(expected), `${prefix} missing retargeted clip: ${expected}`);
      }

      const talkClips = resolveTalkClips(clipNames);
      assert.deepEqual(talkClips, {
        bodyClip: "falar",
        mouthClip: "falar_boca",
        blinkClip: "falar_blink",
      });

      // Verify AnimationMixer actually animates mouth & eyelid weights on Beatriz/RenatinhoJr
      const mixer = new THREE.AnimationMixer(target.root);
      const mouthAction = mixer.clipAction(clips.find((c) => c.name === "falar_boca")!);
      const blinkAction = mixer.clipAction(clips.find((c) => c.name === "falar_blink")!);
      mouthAction.play();
      blinkAction.play();

      let maxFaceOpen = 0;
      let maxCavityOpen = 0;
      let maxBlink = 0;
      for (let step = 0; step <= 60; step++) {
        mixer.setTime(step * 0.1);
        maxFaceOpen = Math.max(maxFaceOpen, faceMesh.morphTargetInfluences?.[0] ?? 0);
        maxCavityOpen = Math.max(maxCavityOpen, cavityMesh!.morphTargetInfluences?.[0] ?? 0);
        maxBlink = Math.max(maxBlink, eyelidMesh!.morphTargetInfluences?.[0] ?? 0);
      }

      assert.ok(maxFaceOpen > 0.75, `${prefix} face MouthOpen did not animate: ${maxFaceOpen}`);
      assert.ok(maxCavityOpen > 0.75, `${prefix} cavity MouthOpen did not animate: ${maxCavityOpen}`);
      assert.ok(maxBlink > 0.8, `${prefix} eyelid Blink did not animate: ${maxBlink}`);
    }
  });

  it("keeps mouth cavity, lip morphs, and eyelids centered even when attached under a rotated/translated pivot", () => {
    for (const [modelPath, relPath, prefix] of [
      ["/models/beatriz.glb", "client/public/models/beatriz.glb", "beatriz"],
      ["/models/renatinho-jr.glb", "client/public/models/renatinho-jr.glb", "renatinho"],
    ] as const) {
      const clean = loadMeshRigAndClipsFromGlb(relPath);
      normalizeAvatarRoot(clean.root, DEFAULT_AVATAR_TARGET_HEIGHT);
      const cleanHead = buildBoneLookup(clean.root).get("head")!;
      attachAvatarFacialSpeechRig(clean.root, { modelPath, headBone: cleanHead });

      const rotated = loadMeshRigAndClipsFromGlb(relPath);
      normalizeAvatarRoot(rotated.root, DEFAULT_AVATAR_TARGET_HEIGHT);
      const pivot = new THREE.Group();
      pivot.rotation.y = -0.32;
      pivot.position.set(0.15, 0.08, -0.1);
      pivot.add(rotated.root);
      pivot.updateMatrixWorld(true);

      const rotHead = buildBoneLookup(rotated.root).get("head")!;
      attachAvatarFacialSpeechRig(rotated.root, { modelPath, headBone: rotHead });
      assert.equal(rotated.root.parent, pivot, `${prefix} root must remain attached to pivot`);

      // Reset pivot to identity and verify cavity & eyelid vertices match clean reference
      pivot.rotation.set(0, 0, 0);
      pivot.position.set(0, 0, 0);
      pivot.updateMatrixWorld(true);

      for (const meshName of [`${prefix}_Mouth_Mesh`, `${prefix}_Eyelids_Mesh`]) {
        const cleanMesh = clean.root.getObjectByName(meshName) as THREE.Mesh;
        const rotMesh = rotated.root.getObjectByName(meshName) as THREE.Mesh;
        assert.ok(cleanMesh && rotMesh, `${prefix} missing ${meshName}`);

        const aPos = cleanMesh.geometry.getAttribute("position");
        const bPos = rotMesh.geometry.getAttribute("position");
        assert.equal(aPos.count, bPos.count);
        for (let i = 0; i < aPos.count; i++) {
          assert.ok(Math.abs(aPos.getX(i) - bPos.getX(i)) < 1e-5, `${meshName} X mismatch at ${i}`);
          assert.ok(Math.abs(aPos.getY(i) - bPos.getY(i)) < 1e-5, `${meshName} Y mismatch at ${i}`);
          assert.ok(Math.abs(aPos.getZ(i) - bPos.getZ(i)) < 1e-5, `${meshName} Z mismatch at ${i}`);
        }
      }
    }
  });
});
