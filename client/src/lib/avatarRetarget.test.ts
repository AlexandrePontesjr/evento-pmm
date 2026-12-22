import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import {
  DEFAULT_AVATAR_TARGET_HEIGHT,
  DONOR_MODEL_PATH,
  buildBoneLookup,
  canonicalizeMixamoBoneName,
  hasRequiredAvatarClips,
  normalizeAvatarRoot,
  parseTrackTarget,
  retargetClipsToAvatar,
  retargetClipsWithPose,
} from "./avatarRetarget";
import { resolveStageAvatarConfig } from "./avatarCatalog";

function buildMockMixamoSkeleton(namingStyle: "colon" | "sanitized" | "bare"): THREE.Group {
  const root = new THREE.Group();
  const fmt = (bone: string) => {
    if (namingStyle === "colon") return `mixamorig:${bone}`;
    if (namingStyle === "sanitized") return `mixamorig${bone}`;
    return bone;
  };

  const hips = new THREE.Bone();
  hips.name = fmt("Hips");
  hips.position.set(0, 0.9, 0);

  const spine = new THREE.Bone();
  spine.name = fmt("Spine");
  spine.position.set(0, 0.15, 0);
  hips.add(spine);

  const spine1 = new THREE.Bone();
  spine1.name = fmt("Spine1");
  spine1.position.set(0, 0.15, 0);
  spine.add(spine1);

  const neck = new THREE.Bone();
  neck.name = fmt("Neck");
  neck.position.set(0, 0.2, 0);
  spine1.add(neck);

  const head = new THREE.Bone();
  head.name = fmt("Head");
  head.position.set(0, 0.12, 0);
  neck.add(head);

  const leftArm = new THREE.Bone();
  leftArm.name = fmt("LeftArm");
  spine1.add(leftArm);

  const rightArm = new THREE.Bone();
  rightArm.name = fmt("RightArm");
  spine1.add(rightArm);

  root.add(hips);
  return root;
}

describe("avatarRetarget", () => {
  it("canonicalizes Mixamo bone names across colon, sanitized, underscore, and bare formats", () => {
    assert.equal(canonicalizeMixamoBoneName("mixamorig:Hips"), "hips");
    assert.equal(canonicalizeMixamoBoneName("mixamorigHips"), "hips");
    assert.equal(canonicalizeMixamoBoneName("mixamorig_Hips"), "hips");
    assert.equal(canonicalizeMixamoBoneName("Hips"), "hips");
    assert.equal(canonicalizeMixamoBoneName("Pelvis"), "hips");
    assert.equal(canonicalizeMixamoBoneName("mixamorig:LeftForeArm"), "leftforearm");
    assert.equal(canonicalizeMixamoBoneName("mixamorigLeftForeArm"), "leftforearm");
    assert.equal(canonicalizeMixamoBoneName("Armature/mixamorig:Head"), "head");
  });

  it("parses Three.js KeyframeTrack names with or without colons and path prefixes", () => {
    assert.deepEqual(parseTrackTarget("mixamorigHips.quaternion"), {
      nodeName: "mixamorigHips",
      property: "quaternion",
    });
    assert.deepEqual(parseTrackTarget("mixamorig:Hips.position"), {
      nodeName: "mixamorig:Hips",
      property: "position",
    });
    assert.deepEqual(parseTrackTarget("Armature/mixamorig:Head.quaternion"), {
      nodeName: "mixamorig:Head",
      property: "quaternion",
    });
    assert.equal(parseTrackTarget("invalidTrackName"), null);
  });

  it("normalizes avatar height to 1.55 units and grounds feet at y = 0 centered on X/Z", () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 3.1, 1));
    mesh.position.set(2, 5, -3);
    root.add(mesh);

    const { scale } = normalizeAvatarRoot(root, DEFAULT_AVATAR_TARGET_HEIGHT);
    assert.ok(Math.abs(scale - 0.5) < 0.001, `expected scale ~0.5, got ${scale}`);

    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    assert.ok(Math.abs(size.y - DEFAULT_AVATAR_TARGET_HEIGHT) < 0.001);
    assert.ok(Math.abs(box.min.y) < 0.001, `expected feet on y=0, got ${box.min.y}`);
    assert.ok(Math.abs(center.x) < 0.001);
    assert.ok(Math.abs(center.z) < 0.001);
  });

  it("retargets donor quaternion tracks, scales Hips position proportionally, and strips bone scale/non-Hips positions", () => {
    const target = buildMockMixamoSkeleton("bare");
    const donorClip = new THREE.AnimationClip("bater_palmas", 2.0, [
      new THREE.VectorKeyframeTrack("mixamorig:Hips.position", [0, 1], [0, 1.0, 0, 0, 1.2, 0]),
      new THREE.QuaternionKeyframeTrack("mixamorig:Hips.quaternion", [0, 1], [0, 0, 0, 1, 0, 0.1, 0, 0.99]),
      new THREE.VectorKeyframeTrack("mixamorig:Hips.scale", [0, 1], [1, 1, 1, 1, 1, 1]),
      new THREE.VectorKeyframeTrack("mixamorig:LeftArm.position", [0, 1], [1, 2, 3, 1, 2, 3]),
      new THREE.QuaternionKeyframeTrack("mixamorig:LeftArm.quaternion", [0, 1], [0, 0, 0, 1, 0.2, 0, 0, 0.98]),
      new THREE.QuaternionKeyframeTrack("mixamorig:UnmatchedBone.quaternion", [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      new THREE.NumberKeyframeTrack("HeadMesh.morphTargetInfluences", [0, 1], [0, 1]),
    ]);

    const retargeted = retargetClipsToAvatar([donorClip], target, {
      donorHipsHeight: 1.0,
      targetHipsHeight: 0.5,
      includeMorphTracks: false,
    });

    assert.equal(retargeted.length, 1);
    const clip = retargeted[0];
    assert.equal(clip.name, "bater_palmas");

    const trackNames = clip.tracks.map((t) => t.name);
    assert.deepEqual(trackNames, ["Hips.position", "Hips.quaternion", "LeftArm.quaternion"]);

    const hipsPosTrack = clip.tracks[0];
    assert.ok(Math.abs(hipsPosTrack.values[1] - 0.5) < 0.001);
    assert.ok(Math.abs(hipsPosTrack.values[4] - 0.6) < 0.001);
  });

  it("preserves all 6 skeletal clips from secret.glb when retargeted onto a sanitized Mixamo avatar", () => {
    const glbPath = path.resolve(process.cwd(), "client/public/models/secret.glb");
    const buf = fs.readFileSync(glbPath);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")) as {
      nodes: Array<{ name?: string }>;
      animations: Array<{
        name: string;
        channels: Array<{ target: { node?: number; path: string } }>;
      }>;
    };

    assert.equal(gltf.animations.length, 14);

    // Synthesize Three.js AnimationClips mirroring secret.glb's actual track targets
    const donorClips = gltf.animations.map((anim) => {
      const tracks: THREE.KeyframeTrack[] = [];
      for (const ch of anim.channels) {
        const nodeName = ch.target.node !== undefined ? gltf.nodes[ch.target.node]?.name : undefined;
        if (!nodeName) continue;
        const safeName = THREE.PropertyBinding.sanitizeNodeName(nodeName);
        if (ch.target.path === "rotation") {
          tracks.push(
            new THREE.QuaternionKeyframeTrack(`${safeName}.quaternion`, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])
          );
        } else if (ch.target.path === "translation") {
          tracks.push(
            new THREE.VectorKeyframeTrack(`${safeName}.position`, [0, 1], [0, 1, 0, 0, 1, 0])
          );
        } else if (ch.target.path === "scale") {
          tracks.push(
            new THREE.VectorKeyframeTrack(`${safeName}.scale`, [0, 1], [1, 1, 1, 1, 1, 1])
          );
        } else if (ch.target.path === "weights") {
          tracks.push(new THREE.NumberKeyframeTrack(`${safeName}.morphTargetInfluences`, [0, 1], [0, 1]));
        }
      }
      return new THREE.AnimationClip(anim.name, 1.5, tracks);
    });

    const target = buildMockMixamoSkeleton("sanitized");
    const boneLookup = buildBoneLookup(target);
    assert.ok(boneLookup.has("hips"));
    assert.ok(boneLookup.has("head"));

    const retargeted = retargetClipsToAvatar(donorClips, target, {
      includeMorphTracks: false,
    });

    const names = retargeted.map((c) => c.name);
    for (const bodyClip of [
      "bater_palmas",
      "falar",
      "impaciente",
      "cocar_cabeca",
      "comemorar",
      "acenar",
    ]) {
      assert.ok(names.includes(bodyClip), `expected retargeted clip: ${bodyClip}`);
    }
    assert.equal(hasRequiredAvatarClips(retargeted), true);
  });

  it("resolves custom avatars in avatarCatalog without breaking default/secret modes", () => {
    const customList = [
      {
        id: "av-maria",
        displayName: "Maria SEMAD",
        modelPath: "/uploads/avatars/av-maria.glb",
        voiceSlot: "default" as const,
        customVoiceId: "voice-123",
        hasEmbeddedAnimations: false,
        hasMixamoRig: true,
        source: "glb_upload" as const,
        createdAt: "2026-12-14T00:00:00.000Z",
      },
    ];

    const resolvedCustom = resolveStageAvatarConfig("default", "custom", "av-maria", customList);
    assert.equal(resolvedCustom.id, "av-maria");
    assert.equal(resolvedCustom.modelPath, "/uploads/avatars/av-maria.glb");
    assert.equal(resolvedCustom.customVoiceId, "voice-123");
    assert.equal(resolvedCustom.isCustom, true);

    const fallback = resolveStageAvatarConfig("secret", "rotating", undefined, customList);
    assert.equal(fallback.id, "secret");
    assert.equal(fallback.modelPath, "/models/secret.glb");
    assert.equal(fallback.isCustom, false);

    const builtinBeatriz = resolveStageAvatarConfig("default", "custom", "beatriz", customList);
    assert.equal(builtinBeatriz.id, "beatriz");
    assert.equal(builtinBeatriz.modelPath, "/models/beatriz.glb");
    assert.equal(builtinBeatriz.isCustom, false);
  });

  it("uses botelinho-2.glb as donor and retargets beatriz.glb and renatinho-jr.glb upright with aligned A-pose and converging clap", () => {
    assert.equal(DONOR_MODEL_PATH, "/models/botelinho-2.glb");

    function loadRigAndClipsFromGlb(relPath: string) {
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
        }>;
        skins?: Array<{ joints?: number[] }>;
        accessors?: Array<{ bufferView: number; byteOffset?: number; count: number; type: string }>;
        bufferViews?: Array<{ byteOffset?: number }>;
        animations?: Array<{
          name: string;
          samplers: Array<{ input: number; output: number }>;
          channels: Array<{ sampler: number; target: { node?: number; path: string } }>;
        }>;
      };
      const bin = buf.subarray(20 + jsonLen + 8);
      const jointSet = new Set((gltf.skins ?? []).flatMap((s) => s.joints ?? []));
      const objs = (gltf.nodes ?? []).map((n, idx) => {
        const obj = jointSet.has(idx) ? new THREE.Bone() : new THREE.Object3D();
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

      const readAcc = (idx: number) => {
        const acc = gltf.accessors![idx];
        const bv = gltf.bufferViews![acc.bufferView];
        const offset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
        const comps = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[acc.type] ?? 1;
        return new Float32Array(bin.buffer, bin.byteOffset + offset, acc.count * comps);
      };

      const clips = (gltf.animations ?? []).map((anim) => {
        const tracks: THREE.KeyframeTrack[] = [];
        for (const ch of anim.channels) {
          if (ch.target.node === undefined || ch.target.path === "weights") continue;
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
          }
        }
        return new THREE.AnimationClip(anim.name, -1, tracks);
      });

      return { root, clips };
    }

    const donor = loadRigAndClipsFromGlb("client/public/models/botelinho-2.glb");

    for (const modelRelPath of [
      "client/public/models/beatriz.glb",
      "client/public/models/renatinho-jr.glb",
    ]) {
      const target = loadRigAndClipsFromGlb(modelRelPath);
      const { clips, alignedRestQuats } = retargetClipsWithPose(donor.clips, target.root, {
        donorRoot: donor.root,
        includeMorphTracks: false,
      });

      const clipNames = clips.map((c) => c.name);
      for (const req of ["bater_palmas", "falar", "impaciente", "cocar_cabeca", "comemorar", "acenar"]) {
        assert.ok(clipNames.includes(req), `${modelRelPath} missing retargeted clip: ${req}`);
      }
      assert.ok(alignedRestQuats.size >= 52, `${modelRelPath} should align all Mixamo bones`);

      // Verify aligned rest pose relaxes arms downward (not T-pose)
      const lookup = buildBoneLookup(target.root);
      alignedRestQuats.forEach((q, b) => b.quaternion.copy(q));
      target.root.updateMatrixWorld(true);
      const pArm = new THREE.Vector3();
      const pFore = new THREE.Vector3();
      lookup.get("leftarm")!.getWorldPosition(pArm);
      lookup.get("leftforearm")!.getWorldPosition(pFore);
      const armDir = pFore.clone().sub(pArm).normalize();
      assert.ok(armDir.y < -0.7, `${modelRelPath} aligned idle LeftArm should hang down, got y=${armDir.y}`);

      // Verify bater_palmas keeps avatar upright and claps palm-to-palm without crossing
      const clapClip = clips.find((c) => c.name === "bater_palmas")!;
      const mixer = new THREE.AnimationMixer(target.root);
      const action = mixer.clipAction(clapClip);
      action.play();

      mixer.setTime(0.0);
      target.root.updateMatrixWorld(true);
      const pHips = new THREE.Vector3();
      const pHead = new THREE.Vector3();
      const pLH = new THREE.Vector3();
      const pRH = new THREE.Vector3();
      const pLM1 = new THREE.Vector3();
      const pRM1 = new THREE.Vector3();
      const pLM3 = new THREE.Vector3();
      const pRM3 = new THREE.Vector3();
      const pLI1 = new THREE.Vector3();
      const pLP1 = new THREE.Vector3();
      const pRI1 = new THREE.Vector3();
      const pRP1 = new THREE.Vector3();
      lookup.get("hips")!.getWorldPosition(pHips);
      lookup.get("head")!.getWorldPosition(pHead);
      lookup.get("lefthand")!.getWorldPosition(pLH);
      lookup.get("righthand")!.getWorldPosition(pRH);
      lookup.get("lefthandmiddle1")!.getWorldPosition(pLM1);
      lookup.get("righthandmiddle1")!.getWorldPosition(pRM1);
      lookup.get("lefthandmiddle3")!.getWorldPosition(pLM3);
      lookup.get("righthandmiddle3")!.getWorldPosition(pRM3);
      lookup.get("lefthandindex1")!.getWorldPosition(pLI1);
      lookup.get("lefthandpinky1")!.getWorldPosition(pLP1);
      lookup.get("righthandindex1")!.getWorldPosition(pRI1);
      lookup.get("righthandpinky1")!.getWorldPosition(pRP1);

      assert.ok(pHead.y - pHips.y > 0.25, `${modelRelPath} fell over during clap! headY=${pHead.y}, hipsY=${pHips.y}`);
      assert.ok(pLH.z > 0.08 && pRH.z > 0.08, `${modelRelPath} hands not in front of chest during clap`);
      assert.ok(pLH.x > pRH.x, `${modelRelPath} wrists crossed during clap: L=${pLH.x}, R=${pRH.x}`);
      assert.ok(pLM1.x > pRM1.x, `${modelRelPath} palms crossed during clap: L=${pLM1.x}, R=${pRM1.x}`);
      assert.ok(pLM3.x > pRM3.x, `${modelRelPath} fingertips crossed during clap: L=${pLM3.x}, R=${pRM3.x}`);

      const leftPalmN = new THREE.Vector3()
        .crossVectors(pLM1.clone().sub(pLH).normalize(), pLI1.clone().sub(pLP1).normalize())
        .normalize();
      const rightPalmN = new THREE.Vector3()
        .crossVectors(pRM1.clone().sub(pRH).normalize(), pRI1.clone().sub(pRP1).normalize())
        .normalize()
        .negate();
      const palmDot = leftPalmN.dot(rightPalmN);
      assert.ok(palmDot < -0.75, `${modelRelPath} palms should face each other (dot < -0.75), got ${palmDot}`);

      const closedDist = pLM1.distanceTo(pRM1);

      mixer.setTime(0.25);
      target.root.updateMatrixWorld(true);
      lookup.get("lefthandmiddle1")!.getWorldPosition(pLM1);
      lookup.get("righthandmiddle1")!.getWorldPosition(pRM1);
      const openDist = pLM1.distanceTo(pRM1);

      assert.ok(closedDist < 0.09, `${modelRelPath} clap closed palms too far: ${closedDist}`);
      assert.ok(openDist > closedDist + 0.08, `${modelRelPath} clap hands did not open: open=${openDist}, closed=${closedDist}`);
    }
  });

  it("remaps donor morph target tracks by morph dictionary signature across different node names and target orders", () => {
    const donorRoot = buildMockMixamoSkeleton("colon");
    const donorMouth = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    donorMouth.name = "Botelhinho_Mouth_Mesh";
    donorMouth.morphTargetDictionary = { MouthOpen: 0, MouthO: 1, MouthWide: 2, MouthClose: 3 };
    donorMouth.morphTargetInfluences = [0, 0, 0, 0];
    donorRoot.add(donorMouth);

    const targetRoot = buildMockMixamoSkeleton("sanitized");
    const targetFace = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    targetFace.name = "CustomAvatar_Face";
    // Deliberately reversed morph target order
    targetFace.morphTargetDictionary = { MouthClose: 0, MouthWide: 1, MouthO: 2, MouthOpen: 3 };
    targetFace.morphTargetInfluences = [0, 0, 0, 0];
    targetRoot.add(targetFace);

    const donorBocaClip = new THREE.AnimationClip("falar_boca", 1.0, [
      new THREE.NumberKeyframeTrack(
        "Botelhinho_Mouth_Mesh.morphTargetInfluences",
        [0, 0.5, 1.0],
        [0, 0, 0, 0, 0.85, 0.2, 0.1, 0.0, 0, 0, 0, 0.9]
      ),
    ]);

    const { clips } = retargetClipsWithPose([donorBocaClip], targetRoot, {
      donorRoot,
      includeMorphTracks: true,
    });

    assert.equal(clips.length, 1);
    assert.equal(clips[0].name, "falar_boca");
    assert.equal(clips[0].tracks.length, 1);
    assert.equal(clips[0].tracks[0].name, "CustomAvatar_Face.morphTargetInfluences");

    const vals = clips[0].tracks[0].values;
    // Frame 1 (t=0.5): donor [0.85, 0.2, 0.1, 0.0] -> target [Close:0.0, Wide:0.1, O:0.2, Open:0.85]
    assert.ok(Math.abs(vals[4] - 0.0) < 1e-4);
    assert.ok(Math.abs(vals[5] - 0.1) < 1e-4);
    assert.ok(Math.abs(vals[6] - 0.2) < 1e-4);
    assert.ok(Math.abs(vals[7] - 0.85) < 1e-4);
  });
});
