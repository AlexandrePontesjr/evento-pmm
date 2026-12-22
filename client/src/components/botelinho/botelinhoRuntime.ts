import type { MutableRefObject, RefObject } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { withBase } from "@/lib/basePath";
import {
  CLAP_ANIMATION_NAME,
  IDLE_RANDOM_INTERVAL_SEC,
  LEGACY_CLAP_ANIMATION_NAME,
  createIdleScheduler,
  getAvailableIdlePool,
  getCompanionBlinkName,
  resolveClipName,
  resolveSpeakingLayerState,
  resolveTalkClips,
  type IdleAnimationName,
  type TalkClipSet,
} from "@/lib/botelinhoAnimations";
import {
  DEFAULT_AVATAR_TARGET_HEIGHT,
  canonicalizeMixamoBoneName,
  hasRequiredAvatarClips,
  loadDonorClips,
  normalizeAvatarRoot,
  retargetClipsWithPose,
} from "@/lib/avatarRetarget";
import { attachAvatarFacialSpeechRig } from "@/lib/avatarSpeechRig";
import {
  applyIdleBlend,
  collectMouthMorphBindings,
  dampMouthMorphsToClosed,
  getGiftLookAngles,
  setupSceneLights,
  type AvatarBoneMaps,
  type MouthMorphBinding,
} from "./botelinhoSceneHelpers";

export interface BotelinhoRuntimeModelStatus {
  state: "loading" | "ready" | "error";
  usedDonorClips?: boolean;
  clipCount?: number;
  hasMorphTargets?: boolean;
}

export interface BotelinhoCanvasMountConfig {
  container: HTMLDivElement;
  wrapperRef: RefObject<HTMLDivElement | null>;
  modelPath: string;
  embedded: boolean;
  isClappingRef: MutableRefObject<boolean>;
  isSpeakingRef: MutableRefObject<boolean>;
  onModelStatusChangeRef: MutableRefObject<((status: BotelinhoRuntimeModelStatus) => void) | undefined>;
  onError: () => void;
}

interface ActionRuntime {
  mixer: THREE.AnimationMixer | null;
  scheduler: ReturnType<typeof createIdleScheduler> | null;
  actionsByName: Map<string, THREE.AnimationAction>;
  availableClipNames: string[];
  clapClipName: string | null;
  talkClips: TalkClipSet;
  mouthMorphBindings: MouthMorphBinding[];
  activeIdleAction: THREE.AnimationAction | null;
  activeIdleName: IdleAnimationName | null;
  activeBlinkAction: THREE.AnimationAction | null;
  isTalkBodyPlaying: boolean;
  isTalkMouthPlaying: boolean;
  speakingBlinkTimer: number;
}

function createActionRuntime(): ActionRuntime {
  return {
    mixer: null,
    scheduler: null,
    actionsByName: new Map(),
    availableClipNames: [],
    clapClipName: null,
    talkClips: { bodyClip: null, mouthClip: null, blinkClip: null },
    mouthMorphBindings: [],
    activeIdleAction: null,
    activeIdleName: null,
    activeBlinkAction: null,
    isTalkBodyPlaying: false,
    isTalkMouthPlaying: false,
    speakingBlinkTimer: 1.6,
  };
}

function stopCompanionBlink(rt: ActionRuntime): void {
  if (!rt.activeBlinkAction) return;
  rt.activeBlinkAction.fadeOut(0.12);
  rt.activeBlinkAction = null;
}

function playCompanionBlink(rt: ActionRuntime, clipName: string, loop: boolean): void {
  stopCompanionBlink(rt);
  const blinkName = getCompanionBlinkName(clipName, rt.availableClipNames);
  const blinkAction = blinkName ? rt.actionsByName.get(blinkName) : null;
  if (!blinkAction) return;
  blinkAction.reset();
  blinkAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
  blinkAction.clampWhenFinished = false;
  blinkAction.setEffectiveWeight(1);
  blinkAction.play();
  rt.activeBlinkAction = blinkAction;
}

function stopActiveIdle(rt: ActionRuntime, fadeSec = 0.2): void {
  if (rt.activeIdleAction) {
    rt.activeIdleAction.fadeOut(fadeSec);
    rt.activeIdleAction = null;
    rt.activeIdleName = null;
  }
  stopCompanionBlink(rt);
}

function toggleLoopAction(
  rt: ActionRuntime,
  clipName: string | null,
  start: boolean,
  fadeSec: number,
  withBlink = false
): boolean {
  const action = clipName ? rt.actionsByName.get(clipName) : null;
  if (!start) {
    action?.fadeOut(fadeSec);
    if (withBlink) stopCompanionBlink(rt);
    return false;
  }
  if (!action || !clipName) return false;
  action.reset();
  action.setLoop(THREE.LoopRepeat, Infinity);
  action.setEffectiveWeight(1);
  action.fadeIn(fadeSec).play();
  if (withBlink) playCompanionBlink(rt, clipName, true);
  return true;
}

function startIdleAnimation(rt: ActionRuntime, name: IdleAnimationName): void {
  stopActiveIdle(rt, 0.15);
  const resolved = resolveClipName(rt.availableClipNames, name);
  const action = resolved ? rt.actionsByName.get(resolved) : null;
  if (!action || !resolved) {
    rt.scheduler?.notifyClipFinished(name);
    return;
  }
  action.reset();
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = false;
  action.setEffectiveWeight(1);
  action.fadeIn(name === "piscar" ? 0.04 : 0.25).play();
  rt.activeIdleAction = action;
  rt.activeIdleName = name;
  if (name !== "piscar") playCompanionBlink(rt, resolved, false);
}

function bindClipsToMixer(rt: ActionRuntime, root: THREE.Object3D, clips: THREE.AnimationClip[]): void {
  if (clips.length === 0) return;
  rt.mixer = new THREE.AnimationMixer(root);
  rt.availableClipNames = clips.map((clip) => clip.name);
  for (const clip of clips) rt.actionsByName.set(clip.name, rt.mixer.clipAction(clip));

  rt.clapClipName = resolveClipName(rt.availableClipNames, CLAP_ANIMATION_NAME, [
    LEGACY_CLAP_ANIMATION_NAME,
    rt.availableClipNames[0],
  ]);
  rt.talkClips = resolveTalkClips(rt.availableClipNames);
  rt.scheduler = createIdleScheduler({
    intervalSec: IDLE_RANDOM_INTERVAL_SEC,
    pool: getAvailableIdlePool(rt.availableClipNames),
  });

  rt.mixer.addEventListener("finished", (event) => {
    if (!rt.activeIdleAction || event.action !== rt.activeIdleAction || !rt.activeIdleName) return;
    const finishedName = rt.activeIdleName;
    rt.activeIdleAction = null;
    rt.activeIdleName = null;
    stopCompanionBlink(rt);
    rt.scheduler?.notifyClipFinished(finishedName);
  });
}

function refreshBoneRestWorldQuats(root: THREE.Object3D, bones: AvatarBoneMaps): void {
  root.updateMatrixWorld(true);
  for (const bone of bones.allBones) {
    const wq = new THREE.Quaternion();
    bone.getWorldQuaternion(wq);
    bones.restWorldQuats.set(bone, wq);
  }
}

function indexAvatarBones(root: THREE.Object3D, bones: AvatarBoneMaps): void {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.frustumCulled = false;
    if (!(obj instanceof THREE.Bone)) return;
    bones.allBones.push(obj);
    bones.restQuats.set(obj, obj.quaternion.clone());
    bones.restPos.set(obj, obj.position.clone());
    bones.canonicalNames.set(obj, canonicalizeMixamoBoneName(obj.name));
    bones.clipQuats.set(obj, obj.quaternion.clone());
    bones.clipPos.set(obj, obj.position.clone());
  });
  refreshBoneRestWorldQuats(root, bones);
}

function applyAlignedRestPose(
  root: THREE.Object3D,
  bones: AvatarBoneMaps,
  alignedRestQuats: Map<THREE.Bone, THREE.Quaternion>
): void {
  if (alignedRestQuats.size === 0) return;
  alignedRestQuats.forEach((quat, bone) => {
    bones.restQuats.set(bone, quat.clone());
    bone.quaternion.copy(quat);
  });
  refreshBoneRestWorldQuats(root, bones);
}

async function resolveFinalAvatarClips(
  root: THREE.Object3D,
  embeddedClips: THREE.AnimationClip[],
  bones: AvatarBoneMaps,
  hasMorphTargets: boolean,
  isDisposed: () => boolean
): Promise<{ finalClips: THREE.AnimationClip[]; usedDonorClips: boolean }> {
  if (hasRequiredAvatarClips(embeddedClips) || bones.allBones.length === 0) {
    return { finalClips: embeddedClips, usedDonorClips: false };
  }
  try {
    const donor = await loadDonorClips();
    if (isDisposed()) return { finalClips: embeddedClips, usedDonorClips: false };
    const { clips: retargeted, alignedRestQuats } = retargetClipsWithPose(donor.clips, root, {
      donorHipsHeight: donor.hipsHeight,
      donorRoot: donor.donorRoot,
      includeMorphTracks: hasMorphTargets,
    });
    if (retargeted.length === 0) return { finalClips: embeddedClips, usedDonorClips: false };
    applyAlignedRestPose(root, bones, alignedRestQuats);
    const existingNames = new Set(embeddedClips.map((c) => c.name.toLowerCase()));
    return {
      finalClips: [...embeddedClips, ...retargeted.filter((c) => !existingNames.has(c.name.toLowerCase()))],
      usedDonorClips: true,
    };
  } catch {
    return { finalClips: embeddedClips, usedDonorClips: false };
  }
}

function stepSpeakingFallback(rt: ActionRuntime, dt: number): void {
  if (rt.activeIdleName && rt.activeIdleName !== "piscar") {
    const stopped = rt.activeIdleName;
    stopActiveIdle(rt, 0.25);
    rt.scheduler?.notifyClipFinished(stopped);
  }
  rt.speakingBlinkTimer -= dt;
  if (rt.speakingBlinkTimer <= 0 && !rt.activeIdleAction) {
    startIdleAnimation(rt, "piscar");
    rt.speakingBlinkTimer = 2.6;
  }
}

function stepIdleScheduler(rt: ActionRuntime, dt: number): void {
  if (rt.isTalkBodyPlaying) rt.isTalkBodyPlaying = toggleLoopAction(rt, rt.talkClips.bodyClip, false, 0.25, true);
  const event = rt.scheduler?.step(dt, false);
  if (!event) return;
  if (event.type === "start_clap") {
    stopActiveIdle(rt, 0.18);
    toggleLoopAction(rt, rt.clapClipName, true, 0.2, true);
  } else if (event.type === "stop_clap") {
    toggleLoopAction(rt, rt.clapClipName, false, 0.25, true);
  } else if (event.type === "start_idle") {
    startIdleAnimation(rt, event.name);
  }
}

function stepSchedulerMode(
  rt: ActionRuntime,
  dt: number,
  isClapping: boolean,
  isSpeaking: boolean,
  playTalkBody: boolean
): void {
  const scheduler = rt.scheduler;
  if (!scheduler) return;

  if (isClapping) {
    if (rt.isTalkBodyPlaying) rt.isTalkBodyPlaying = toggleLoopAction(rt, rt.talkClips.bodyClip, false, 0.18, true);
    if (scheduler.step(dt, true).type === "start_clap") {
      stopActiveIdle(rt, 0.18);
      toggleLoopAction(rt, rt.clapClipName, true, 0.2, true);
    }
    return;
  }

  if (!playTalkBody) {
    if (isSpeaking) stepSpeakingFallback(rt, dt);
    else stepIdleScheduler(rt, dt);
    return;
  }

  if (scheduler.getState().mode === "clap" && scheduler.step(dt, false).type === "stop_clap") {
    toggleLoopAction(rt, rt.clapClipName, false, 0.25, true);
  }
  if (rt.activeIdleName) {
    const stopped = rt.activeIdleName;
    stopActiveIdle(rt, 0.2);
    scheduler.notifyClipFinished(stopped);
  }
  if (!rt.isTalkBodyPlaying) {
    stopActiveIdle(rt, 0.2);
    rt.isTalkBodyPlaying = toggleLoopAction(rt, rt.talkClips.bodyClip, true, 0.25, true);
  }
}

function createBotelinhoRenderer(container: HTMLDivElement): THREE.WebGLRenderer | null {
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 235, container.clientHeight || 305);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);
    return renderer;
  } catch {
    return null;
  }
}

interface LoopContext {
  rt: ActionRuntime;
  bones: AvatarBoneMaps;
  pivot: THREE.Group;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  config: BotelinhoCanvasMountConfig;
  isDisposed: () => boolean;
}

interface BlendStepState {
  bodyClipBlend: number;
  smoothedYaw: number;
  smoothedPitch: number;
}

function advanceAvatarFrame(ctx: LoopContext, blend: BlendStepState, dt: number, t: number): void {
  const { rt, bones, pivot, config } = ctx;
  const isClapping = config.isClappingRef.current;
  const isSpeaking = config.isSpeakingRef.current;
  const speakingLayer = resolveSpeakingLayerState({
    isClapping, isSpeaking, hasTalkBodyClip: Boolean(rt.talkClips.bodyClip), hasTalkMouthClip: Boolean(rt.talkClips.mouthClip),
  });

  if (rt.mixer && speakingLayer.playTalkMouth !== rt.isTalkMouthPlaying) {
    rt.isTalkMouthPlaying = toggleLoopAction(rt, rt.talkClips.mouthClip, speakingLayer.playTalkMouth, speakingLayer.playTalkMouth ? 0.1 : 0.14);
  }
  stepSchedulerMode(rt, dt, isClapping, isSpeaking, speakingLayer.playTalkBody);

  const state = rt.scheduler?.getState();
  const targetBodyBlend = speakingLayer.useTalkBodyBlend || (state?.usesBodyClip ?? false) ? 1 : 0;
  blend.bodyClipBlend += (targetBodyBlend - blend.bodyClipBlend) * (1 - Math.exp(-(targetBodyBlend > blend.bodyClipBlend ? 7.5 : 5.5) * dt));
  if (Math.abs(targetBodyBlend - blend.bodyClipBlend) < 0.001) blend.bodyClipBlend = targetBodyBlend;

  const { yaw: rawYaw, pitch: rawPitch } = config.embedded ? { yaw: 0, pitch: 0 } : getGiftLookAngles(config.wrapperRef.current);
  const idleFactor = 1 - blend.bodyClipBlend;
  const lookEase = 1 - Math.exp(-6.5 * dt);
  const fallbackSpeakHead = isSpeaking && !isClapping && !speakingLayer.useTalkBodyBlend;
  blend.smoothedYaw += ((fallbackSpeakHead ? Math.sin(t * 1.6) * 0.14 : rawYaw) * idleFactor - blend.smoothedYaw) * lookEase;
  blend.smoothedPitch += ((fallbackSpeakHead ? Math.sin(t * 4.2) * 0.07 : rawPitch) * idleFactor - blend.smoothedPitch) * lookEase;

  rt.mixer?.update(dt);
  if (!rt.isTalkMouthPlaying && rt.mouthMorphBindings.length > 0) {
    const mouthAction = rt.talkClips.mouthClip ? rt.actionsByName.get(rt.talkClips.mouthClip) : null;
    if (!mouthAction || mouthAction.getEffectiveWeight() <= 0.005) dampMouthMorphsToClosed(rt.mouthMorphBindings, dt);
  }

  const proceduralSpeechActive = isSpeaking && rt.mouthMorphBindings.length === 0;
  if (bones.allBones.length > 0) applyIdleBlend(bones, blend.bodyClipBlend, blend.smoothedYaw, blend.smoothedPitch, t, proceduralSpeechActive);
  pivot.position.y = Math.sin(t * 2.1) * (0.012 * idleFactor) + (proceduralSpeechActive ? Math.abs(Math.sin(t * 7.4)) * 0.014 : 0);
  const clapSway = state?.mode === "clap" ? Math.sin(t * 1.4) * 0.08 * blend.bodyClipBlend : 0;
  const talkSway = speakingLayer.useTalkBodyBlend || proceduralSpeechActive ? Math.sin(t * 0.9) * 0.04 * Math.max(blend.bodyClipBlend, proceduralSpeechActive ? 0.8 : 0) : 0;
  pivot.rotation.y = blend.smoothedYaw * 0.34 + clapSway + talkSway + Math.sin(t * 0.7) * 0.03 * idleFactor;
}

function startBotelinhoRenderLoop(ctx: LoopContext): () => void {
  const clock = new THREE.Clock();
  let animFrame = 0;
  const blend: BlendStepState = { bodyClipBlend: ctx.config.isClappingRef.current ? 1 : 0, smoothedYaw: 0, smoothedPitch: 0 };
  const animate = () => {
    if (ctx.isDisposed()) return;
    animFrame = requestAnimationFrame(animate);
    advanceAvatarFrame(ctx, blend, Math.min(clock.getDelta(), 0.05), clock.elapsedTime);
    ctx.renderer.render(ctx.scene, ctx.camera);
  };
  animate();
  return () => cancelAnimationFrame(animFrame);
}

function loadBotelinhoGltf(
  config: BotelinhoCanvasMountConfig,
  rt: ActionRuntime,
  bones: AvatarBoneMaps,
  pivot: THREE.Group,
  isDisposed: () => boolean
): void {
  config.onModelStatusChangeRef.current?.({ state: "loading" });
  new GLTFLoader().load(
    withBase(config.modelPath),
    async (gltf) => {
      if (isDisposed()) return;
      const root = gltf.scene;
      normalizeAvatarRoot(root, DEFAULT_AVATAR_TARGET_HEIGHT);
      indexAvatarBones(root, bones);
      rt.mouthMorphBindings = collectMouthMorphBindings(root);
      if (rt.mouthMorphBindings.length === 0) {
        const headBone = bones.allBones.find((b) => bones.canonicalNames.get(b) === "head");
        if (attachAvatarFacialSpeechRig(root, { modelPath: config.modelPath, headBone }).attached) {
          rt.mouthMorphBindings = collectMouthMorphBindings(root);
        }
      }
      pivot.add(root);
      const { finalClips, usedDonorClips } = await resolveFinalAvatarClips(
        root, gltf.animations ?? [], bones, rt.mouthMorphBindings.length > 0, isDisposed
      );
      if (isDisposed()) return;
      bindClipsToMixer(rt, root, finalClips);
      config.onModelStatusChangeRef.current?.({
        state: "ready", usedDonorClips, clipCount: finalClips.length, hasMorphTargets: rt.mouthMorphBindings.length > 0,
      });
    },
    undefined,
    () => { if (!isDisposed()) { config.onError(); config.onModelStatusChangeRef.current?.({ state: "error" }); } }
  );
}

/** Mount Three.js mascot renderer, load GLTF/retargeted clips, and run animation loop. */
export function mountBotelinhoCanvas(config: BotelinhoCanvasMountConfig): (() => void) | null {
  const renderer = createBotelinhoRenderer(config.container);
  if (!renderer) { config.onError(); return null; }

  const width = config.container.clientWidth || 235;
  const height = config.container.clientHeight || 305;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
  camera.position.set(0, 0.8, 3.6);
  camera.lookAt(0, 0.78, 0);
  setupSceneLights(scene);

  const pivot = new THREE.Group();
  scene.add(pivot);
  const rt = createActionRuntime();
  const bones: AvatarBoneMaps = {
    allBones: [], restQuats: new Map(), restWorldQuats: new Map(), restPos: new Map(), canonicalNames: new Map(), clipQuats: new Map(), clipPos: new Map(),
  };

  let disposed = false;
  loadBotelinhoGltf(config, rt, bones, pivot, () => disposed);
  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const w = config.container.clientWidth || 235;
    const h = config.container.clientHeight || 305;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(config.container);
  const stopLoop = startBotelinhoRenderLoop({ rt, bones, pivot, scene, camera, renderer, config, isDisposed: () => disposed });
  return () => { disposed = true; stopLoop(); resizeObserver.disconnect(); rt.mixer?.stopAllAction(); renderer.dispose(); };
}
