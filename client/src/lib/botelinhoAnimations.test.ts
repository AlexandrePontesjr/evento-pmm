import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CLAP_ANIMATION_NAME,
  IDLE_ANIMATION_NAMES,
  IDLE_RANDOM_INTERVAL_SEC,
  TALK_ANIMATION_NAME,
  TALK_MOUTH_ANIMATION_NAME,
  createIdleScheduler,
  getAvailableIdlePool,
  getCompanionBlinkName,
  pickRandomIdleAnimation,
  resolveClipName,
  resolveSpeakingLayerState,
  resolveTalkClips,
} from "./botelinhoAnimations";

const MODEL_CLIPS = [
  "Applauding loudly, clapping hands",
  "bater_palmas",
  "cocar_cabeca",
  "impaciente",
  "falar",
  "bater_palmas_blink",
  "cocar_cabeca_blink",
  "impaciente_blink",
  "falar_blink",
  "falar_boca",
  "piscar",
];

describe("botelinhoAnimations helpers", () => {
  it("resolves preferred clip and companion blink tracks from the exported GLB", () => {
    assert.equal(resolveClipName(MODEL_CLIPS, CLAP_ANIMATION_NAME), "bater_palmas");
    assert.equal(
      resolveClipName(["Applauding loudly, clapping hands"], CLAP_ANIMATION_NAME, [
        "Applauding loudly, clapping hands",
      ]),
      "Applauding loudly, clapping hands"
    );
    assert.equal(resolveClipName([], CLAP_ANIMATION_NAME), null);

    assert.equal(getCompanionBlinkName("bater_palmas", MODEL_CLIPS), "bater_palmas_blink");
    assert.equal(getCompanionBlinkName("impaciente", MODEL_CLIPS), "impaciente_blink");
    assert.equal(getCompanionBlinkName("piscar", MODEL_CLIPS), null);
  });

  it("filters available idle animations and avoids immediate repeats when pool has multiple items", () => {
    const pool = getAvailableIdlePool(MODEL_CLIPS);
    assert.deepEqual(pool, [...IDLE_ANIMATION_NAMES]);

    assert.equal(pickRandomIdleAnimation([], null), null);
    assert.equal(pickRandomIdleAnimation(["piscar"], "piscar"), "piscar");

    for (let i = 0; i < 10; i++) {
      const next = pickRandomIdleAnimation(pool, "impaciente", () => i / 10);
      assert.notEqual(next, "impaciente");
      assert.ok(next && pool.includes(next));
    }
  });
});

describe("createIdleScheduler", () => {
  it("triggers a random idle animation every 1 second when not clapping", () => {
    const rolls = [0.0, 0.9, 0.2];
    let idx = 0;
    const scheduler = createIdleScheduler({
      intervalSec: IDLE_RANDOM_INTERVAL_SEC,
      pool: [...IDLE_ANIMATION_NAMES],
      rng: () => rolls[idx++ % rolls.length],
    });

    assert.equal(scheduler.step(0.6, false).type, "none");
    const first = scheduler.step(0.45, false);
    assert.equal(first.type, "start_idle");
    assert.equal(first.name, "impaciente");
    assert.equal(scheduler.getState().usesBodyClip, true);

    // Does not interrupt the playing gesture before it finishes
    assert.equal(scheduler.step(2.0, false).type, "none");

    // Once finished, waits 1s before picking the next random animation
    scheduler.notifyClipFinished("impaciente");
    assert.equal(scheduler.getState().mode, "idle_wait");
    assert.equal(scheduler.step(0.9, false).type, "none");

    const second = scheduler.step(0.15, false);
    assert.equal(second.type, "start_idle");
    assert.notEqual(second.name, "impaciente");
  });

  it("marks piscar as not overriding body bones (usesBodyClip = false)", () => {
    const scheduler = createIdleScheduler({
      intervalSec: 1.0,
      pool: ["piscar"],
    });

    const ev = scheduler.step(1.0, false);
    assert.deepEqual(ev, { type: "start_idle", name: "piscar" });
    assert.equal(scheduler.getState().usesBodyClip, false);
  });

  it("immediately interrupts idle animations when a winner triggers clapping and resumes 1s after stopping", () => {
    const scheduler = createIdleScheduler({
      intervalSec: 1.0,
      pool: [...IDLE_ANIMATION_NAMES],
      rng: () => 0.0,
    });

    // Start an idle gesture first
    const idleEv = scheduler.step(1.0, false);
    assert.equal(idleEv.type, "start_idle");

    // Winner drawn -> immediate clap
    const clapStart = scheduler.step(0.016, true);
    assert.deepEqual(clapStart, { type: "start_clap" });
    assert.equal(scheduler.getState().mode, "clap");
    assert.equal(scheduler.getState().usesBodyClip, true);

    // Staying in clapping never starts idle animations
    assert.equal(scheduler.step(3.0, true).type, "none");

    // Clapping stops -> returns to idle wait and fires next random animation after 1s
    const clapStop = scheduler.step(0.016, false);
    assert.deepEqual(clapStop, { type: "stop_clap" });
    assert.equal(scheduler.step(0.5, false).type, "none");
    const nextIdle = scheduler.step(0.55, false);
    assert.equal(nextIdle.type, "start_idle");
  });

  it("handles empty idle pools and negative dt gracefully", () => {
    const scheduler = createIdleScheduler({ intervalSec: 1.0, pool: [] });
    assert.equal(scheduler.step(-5, false).type, "none");
    assert.equal(scheduler.step(10, false).type, "none");
    assert.equal(scheduler.getState().mode, "idle_wait");
  });
});

describe("speaking animation resolution and layering", () => {
  it("resolves falar, falar_boca, and companion falar_blink from the exported GLB clips", () => {
    assert.equal(TALK_ANIMATION_NAME, "falar");
    assert.equal(TALK_MOUTH_ANIMATION_NAME, "falar_boca");

    assert.deepEqual(resolveTalkClips(MODEL_CLIPS), {
      bodyClip: "falar",
      mouthClip: "falar_boca",
      blinkClip: "falar_blink",
    });

    assert.deepEqual(resolveTalkClips(["bater_palmas", "piscar"]), {
      bodyClip: null,
      mouthClip: null,
      blinkClip: null,
    });
  });

  it("coordinates body and mouth layers across idle, speaking, and clapping states", () => {
    assert.deepEqual(
      resolveSpeakingLayerState({
        isClapping: false,
        isSpeaking: false,
        hasTalkBodyClip: true,
        hasTalkMouthClip: true,
      }),
      { playTalkBody: false, playTalkMouth: false, useTalkBodyBlend: false }
    );

    // Speaking without clapping drives both arm gestures (falar) and mouth (falar_boca)
    assert.deepEqual(
      resolveSpeakingLayerState({
        isClapping: false,
        isSpeaking: true,
        hasTalkBodyClip: true,
        hasTalkMouthClip: true,
      }),
      { playTalkBody: true, playTalkMouth: true, useTalkBodyBlend: true }
    );

    // Clapping while announcing a winner keeps bater_palmas on the body while animating the mouth
    assert.deepEqual(
      resolveSpeakingLayerState({
        isClapping: true,
        isSpeaking: true,
        hasTalkBodyClip: true,
        hasTalkMouthClip: true,
      }),
      { playTalkBody: false, playTalkMouth: true, useTalkBodyBlend: false }
    );

    // Clapping silently turns off both speaking layers
    assert.deepEqual(
      resolveSpeakingLayerState({
        isClapping: true,
        isSpeaking: false,
        hasTalkBodyClip: true,
        hasTalkMouthClip: true,
      }),
      { playTalkBody: false, playTalkMouth: false, useTalkBodyBlend: false }
    );

    // Gracefully falls back when a GLB lacks speaking clips
    assert.deepEqual(
      resolveSpeakingLayerState({
        isClapping: false,
        isSpeaking: true,
        hasTalkBodyClip: false,
        hasTalkMouthClip: false,
      }),
      { playTalkBody: false, playTalkMouth: false, useTalkBodyBlend: false }
    );
  });

  it("ships botelinho-2.glb with all expected idle, clap, and speaking clips and mouth morph targets", () => {
    const glbPath = path.resolve(process.cwd(), "client/public/models/botelinho-2.glb");
    const buf = fs.readFileSync(glbPath);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")) as {
      animations?: Array<{ name: string; samplers: Array<{ input: number }> }>;
      accessors?: Array<{ count: number }>;
      meshes?: Array<{ extras?: { targetNames?: string[] } }>;
    };

    const anims = gltf.animations ?? [];
    const animNames = anims.map((a) => a.name);
    for (const required of [
      "bater_palmas",
      "bater_palmas_blink",
      "impaciente",
      "cocar_cabeca",
      "piscar",
      "falar",
      "falar_boca",
      "falar_blink",
    ]) {
      assert.ok(animNames.includes(required), `missing GLB animation clip: ${required}`);
    }

    const mouthAnim = anims.find((a) => a.name === "falar_boca")!;
    const mouthKeyframes = gltf.accessors?.[mouthAnim.samplers[0].input]?.count ?? 0;
    assert.ok(mouthKeyframes > 10, `falar_boca should have > 10 keyframes, got ${mouthKeyframes}`);

    const allTargets = new Set(
      (gltf.meshes ?? []).flatMap((mesh) => mesh.extras?.targetNames ?? [])
    );
    for (const target of ["Blink", "MouthOpen", "MouthO", "MouthWide"]) {
      assert.ok(allTargets.has(target), `missing GLB morph target: ${target}`);
    }
  });

  it("includes optional idle clips (comemorar, acenar) in the idle pool when present", () => {
    const secretClips = [
      ...MODEL_CLIPS,
      "comemorar",
      "comemorar_blink",
      "acenar",
      "acenar_blink",
    ];
    const pool = getAvailableIdlePool(secretClips);
    assert.ok(pool.includes("comemorar"));
    assert.ok(pool.includes("acenar"));
    assert.equal(getCompanionBlinkName("comemorar", secretClips), "comemorar_blink");
    assert.equal(getCompanionBlinkName("acenar", secretClips), "acenar_blink");
  });

  it("ships secret.glb with preserved Mixamo rig, all 14 clips, morph targets, and no scene clutter", () => {
    const glbPath = path.resolve(process.cwd(), "client/public/models/secret.glb");
    const buf = fs.readFileSync(glbPath);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")) as {
      nodes?: Array<{ name?: string }>;
      cameras?: unknown[];
      animations?: Array<{ name: string; samplers: Array<{ input: number }> }>;
      accessors?: Array<{ count: number }>;
      meshes?: Array<{ extras?: { targetNames?: string[] } }>;
    };

    const nodeNames = (gltf.nodes ?? []).map((n) => n.name ?? "");
    for (const forbidden of ["Camera", "Light", "Icosphere"]) {
      assert.ok(!nodeNames.includes(forbidden), `unexpected clutter node in secret.glb: ${forbidden}`);
    }
    assert.equal((gltf.cameras ?? []).length, 0);

    const mixamoNodes = nodeNames.filter((name) => name.startsWith("mixamorig:"));
    assert.ok(mixamoNodes.length >= 52, `expected >= 52 mixamorig:* nodes, got ${mixamoNodes.length}`);
    for (const keyBone of [
      "mixamorig:Hips",
      "mixamorig:Spine",
      "mixamorig:Spine1",
      "mixamorig:Neck",
      "mixamorig:Head",
    ]) {
      assert.ok(mixamoNodes.includes(keyBone), `missing required bone: ${keyBone}`);
    }

    const anims = gltf.animations ?? [];
    const animNames = anims.map((a) => a.name);
    for (const required of [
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
      "piscar",
      "falar",
      "falar_boca",
      "falar_blink",
    ]) {
      assert.ok(animNames.includes(required), `missing secret.glb animation clip: ${required}`);
    }

    const mouthAnim = anims.find((a) => a.name === "falar_boca")!;
    const mouthKeyframes = gltf.accessors?.[mouthAnim.samplers[0].input]?.count ?? 0;
    assert.ok(mouthKeyframes > 10, `falar_boca should have > 10 keyframes, got ${mouthKeyframes}`);

    const allTargets = new Set(
      (gltf.meshes ?? []).flatMap((mesh) => mesh.extras?.targetNames ?? [])
    );
    for (const target of ["Blink", "MouthOpen", "MouthO", "MouthWide", "MouthClose"]) {
      assert.ok(allTargets.has(target), `missing secret.glb morph target: ${target}`);
    }
  });
});
