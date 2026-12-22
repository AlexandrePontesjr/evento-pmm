import * as THREE from "three";
import {
  ANTICIPATION_MS,
  BOX_BASE_Y,
  LID_REST_Y,
  easeOutBack,
  easeOutCubic,
  easeOutQuart,
  easeOutWallDrop,
  type GiftBoxState,
} from "./giftBoxSpecs";
import type { GiftBoxSceneHandles } from "./giftBoxScene";

export interface GiftBoxAnimState {
  wallOpenAngle: number;
  shadowScale: number;
  glowIntensity: number;
}

const UNIT_SCALE = new THREE.Vector3(1, 1, 1);

function applyWallAngle(handles: GiftBoxSceneHandles, angle: number) {
  handles.frontWallPivot.rotation.x = angle;
  handles.backWallPivot.rotation.x = -angle;
  handles.leftWallPivot.rotation.z = angle;
  handles.rightWallPivot.rotation.z = -angle;
}

function resetLidClosed(handles: GiftBoxSceneHandles) {
  handles.lidGroup.visible = true;
  handles.lidGroup.position.set(0, LID_REST_Y, 0);
  handles.lidGroup.rotation.set(0, 0, 0);
  handles.lidGroup.scale.set(1, 1, 1);
}

function hideBurstElements(handles: GiftBoxSceneHandles) {
  handles.miniBoxes.forEach((item) => {
    item.group.visible = false;
  });
  handles.accentProps.forEach((item) => {
    item.mesh.visible = false;
  });
  handles.sparkles.forEach((s) => {
    s.mesh.visible = false;
  });
  handles.beamMesh.visible = false;
  handles.innerBeamMesh.visible = false;
  handles.interiorGlowMat.opacity = 0;
}

function animateIdleOrSpinning(
  handles: GiftBoxSceneHandles,
  anim: GiftBoxAnimState,
  opts: { state: "idle" | "spinning"; t: number; elapsedInState: number; reduced: boolean }
) {
  const { boxGroup, shadowDisc, ticketMesh, glowMesh, innerGlow } = handles;
  if (opts.state === "idle") {
    boxGroup.position.y = BOX_BASE_Y + (opts.reduced ? 0 : Math.sin(opts.t * 2.1) * 0.07);
    boxGroup.rotation.set(0, opts.reduced ? 0.32 : Math.sin(opts.t * 0.72) * 0.42, 0);
    boxGroup.scale.set(1, 1, 1);
    anim.wallOpenAngle += (0 - anim.wallOpenAngle) * 0.2;
    anim.glowIntensity += (0 - anim.glowIntensity) * 0.12;
  } else {
    if (opts.reduced) {
      boxGroup.rotation.y = 0.25;
      boxGroup.position.y = BOX_BASE_Y;
      boxGroup.scale.set(1, 1, 1);
    } else {
      const tension = Math.min(opts.elapsedInState / 3500, 1);
      const intensity = 1 + tension * 0.45;
      boxGroup.position.y = BOX_BASE_Y + Math.abs(Math.sin(opts.t * (14 + tension * 6))) * 0.18 * intensity;
      boxGroup.rotation.set(
        Math.cos(opts.t * 22) * 0.08 * intensity,
        Math.sin(opts.t * 7) * 0.45,
        Math.sin(opts.t * 26) * 0.13 * intensity
      );
      const squash = 1 + Math.sin(opts.t * 14) * 0.06 * intensity;
      boxGroup.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    }
    anim.wallOpenAngle += (0 - anim.wallOpenAngle) * 0.25;
    anim.glowIntensity += (0.55 - anim.glowIntensity) * 0.1;
  }
  applyWallAngle(handles, anim.wallOpenAngle);
  resetLidClosed(handles);
  anim.shadowScale += (1 - anim.shadowScale) * 0.18;
  shadowDisc.scale.setScalar(anim.shadowScale);
  ticketMesh.visible = false;
  glowMesh.visible = false;
  hideBurstElements(handles);
  innerGlow.intensity = anim.glowIntensity;
}

function animateLidFly(lidGroup: THREE.Group, postBurstMs: number, reduced: boolean) {
  const lidFlyDuration = reduced ? 220 : 860;
  const lidP = Math.min(postBurstMs / lidFlyDuration, 1);
  if (lidP >= 1) {
    lidGroup.visible = false;
    return;
  }
  lidGroup.visible = true;
  if (reduced) {
    const e = easeOutCubic(lidP);
    lidGroup.position.set(0, LID_REST_Y + e * 1.6, -e * 0.8);
    lidGroup.rotation.set(-e * 0.3, 0, 0);
    lidGroup.scale.setScalar(Math.max(1 - e * 0.65, 0.1));
    return;
  }
  const flyY = easeOutCubic(lidP);
  const flyDrift = easeOutQuart(lidP);
  lidGroup.position.set(flyDrift * 1.75, LID_REST_Y + flyY * 5.2, -flyDrift * 1.45);
  lidGroup.rotation.set(-lidP * Math.PI * 1.45, lidP * Math.PI * 1.9, -lidP * Math.PI * 0.75);
  const shrinkStart = Math.max(0, (lidP - 0.55) / 0.45);
  lidGroup.scale.setScalar(Math.max(1 - shrinkStart * 0.72, 0.1));
}

function animateMiniBoxes(handles: GiftBoxSceneHandles, postBurstMs: number, t: number, reduced: boolean) {
  const originY = BOX_BASE_Y - 0.1;
  for (const item of handles.miniBoxes) {
    if (reduced) {
      const p = Math.min(postBurstMs / 240, 1);
      item.group.visible = true;
      item.group.position.copy(item.targetPos);
      item.group.rotation.copy(item.targetRot);
      item.group.scale.setScalar(item.targetScale * (0.9 + 0.1 * easeOutCubic(p)));
      continue;
    }
    const localElapsed = postBurstMs - item.delayMs;
    if (localElapsed <= 0) {
      item.group.visible = false;
      continue;
    }
    item.group.visible = true;
    const rawP = Math.min(localElapsed / item.durationMs, 1);
    const posXZ = easeOutQuart(rawP);
    const posY = easeOutBack(rawP, 1.15);
    const scaleEase = easeOutBack(rawP, 1.4);
    const spinRem = 1 - easeOutCubic(rawP);
    const settle = rawP >= 1 ? 1 : Math.max(0, (rawP - 0.65) / 0.35);

    item.group.position.set(
      item.targetPos.x * posXZ + Math.cos(t * (item.bobSpeed * 0.65) + item.bobPhase) * 0.12 * settle,
      originY + (item.targetPos.y - originY) * posY + Math.sin(rawP * Math.PI) * item.arcLift + Math.sin(t * item.bobSpeed + item.bobPhase) * item.bobAmp * settle,
      item.targetPos.z * posXZ + Math.sin(t * (item.bobSpeed * 0.55) + item.bobPhase * 1.3) * 0.1 * settle
    );
    item.group.rotation.set(
      item.targetRot.x + item.spinX * spinRem + Math.sin(t * (item.bobSpeed * 0.85) + item.bobPhase) * 0.18 * settle,
      item.targetRot.y + item.spinY * spinRem + Math.sin(t * (item.bobSpeed * 0.7) + item.bobPhase * 0.9) * 0.38 * settle,
      item.targetRot.z + item.spinZ * spinRem + Math.cos(t * (item.bobSpeed * 0.8) + item.bobPhase) * 0.19 * settle
    );
    const breathe = 1 + Math.sin(t * (item.bobSpeed * 1.1) + item.bobPhase) * 0.055 * settle;
    item.group.scale.setScalar(Math.max(item.targetScale * (0.2 + 0.8 * scaleEase) * breathe, 0.08));
  }
}

function animateAccentPropsAndSparkles(
  handles: GiftBoxSceneHandles,
  postBurstMs: number,
  t: number,
  dt: number,
  beamEased: number,
  reduced: boolean
) {
  const originY = BOX_BASE_Y - 0.1;
  for (const prop of handles.accentProps) {
    if (reduced) {
      prop.mesh.visible = true;
      prop.mesh.position.copy(prop.targetPos);
      prop.mesh.scale.setScalar(prop.targetScale);
      continue;
    }
    const localElapsed = postBurstMs - prop.delayMs;
    if (localElapsed <= 0) {
      prop.mesh.visible = false;
      continue;
    }
    prop.mesh.visible = true;
    const rawP = Math.min(localElapsed / prop.durationMs, 1);
    const settle = rawP >= 1 ? 1 : Math.max(0, (rawP - 0.65) / 0.35);
    prop.mesh.position.set(
      prop.targetPos.x * easeOutQuart(rawP) + Math.cos(t * (prop.bobSpeed * 0.72) + prop.bobPhase) * 0.14 * settle,
      originY + (prop.targetPos.y - originY) * easeOutBack(rawP, 1.25) + Math.sin(rawP * Math.PI) * prop.arcLift + Math.sin(t * prop.bobSpeed + prop.bobPhase) * 0.16 * settle,
      prop.targetPos.z * easeOutQuart(rawP)
    );
    const pulse = 1 + Math.sin(t * (prop.bobSpeed * 1.45) + prop.bobPhase) * 0.14 * settle;
    prop.mesh.scale.setScalar(Math.max(prop.targetScale * (0.22 + 0.78 * easeOutBack(rawP, 1.5)) * pulse, 0.03));
    if (prop.spinSpeed !== 0) {
      prop.mesh.rotation.y = t * prop.spinSpeed + prop.bobPhase;
      prop.mesh.rotation.z = Math.sin(t * 2.4 + prop.bobPhase) * 0.35;
    }
  }

  if (reduced) return;
  for (const s of handles.sparkles) {
    s.mesh.visible = true;
    s.yOffset += dt * s.speed;
    if (s.yOffset > s.maxHeight) s.yOffset -= s.maxHeight;
    const life = s.yOffset / s.maxHeight;
    const fade = Math.sin(life * Math.PI);
    const spread = 1 + life * 1.45;
    s.mesh.position.set(s.x * spread + Math.sin(t * 2 + s.phase) * 0.08, BOX_BASE_Y + 0.62 + s.yOffset, s.z * spread + 0.2);
    s.mesh.scale.setScalar(s.baseScale * (0.75 + Math.sin(t * 6 + s.phase) * 0.25) * (0.65 + fade * 0.45));
    s.mat.opacity = fade * beamEased * 0.9;
  }
}

function animateTicketRise(handles: GiftBoxSceneHandles, postBurstMs: number, t: number, reduced: boolean) {
  const { ticketMesh, glowMesh } = handles;
  const ticketLocalMs = Math.max(0, postBurstMs - (reduced ? 0 : 120));
  if (ticketLocalMs <= 0 && !reduced) {
    ticketMesh.visible = false;
    glowMesh.visible = false;
    return;
  }
  const rawP = Math.min(ticketLocalMs / (reduced ? 220 : 980), 1);
  const riseEase = reduced ? easeOutCubic(rawP) : easeOutBack(rawP, 0.95);
  const zEase = easeOutCubic(rawP);
  const settle = rawP >= 1 ? 1 : Math.max(0, (rawP - 0.8) / 0.2);

  ticketMesh.visible = true;
  ticketMesh.position.y = BOX_BASE_Y + 0.42 + (1.48 - (BOX_BASE_Y + 0.42)) * riseEase + (reduced ? 0 : Math.sin(t * 2.3) * 0.042 * settle);
  ticketMesh.position.z = zEase * 1.62;
  ticketMesh.rotation.set(
    reduced ? 0 : -(1 - easeOutCubic(rawP)) * 0.22,
    reduced ? 0 : Math.sin(t * 1.15) * 0.032 * settle,
    reduced ? 0 : Math.sin(rawP * Math.PI) * -0.045
  );
  const scale = reduced ? 0.92 + 0.08 * easeOutCubic(rawP) : 0.26 + 0.74 * easeOutBack(rawP, 0.85);
  ticketMesh.scale.setScalar(scale);

  glowMesh.visible = true;
  glowMesh.position.set(0, ticketMesh.position.y, ticketMesh.position.z - 0.18);
  const glowPulse = reduced ? 1 : 1 + Math.sin(t * 3.2) * 0.04 * settle;
  glowMesh.scale.setScalar((0.45 + zEase * 0.65) * glowPulse);
}

function animateOpenedBox(
  handles: GiftBoxSceneHandles,
  anim: GiftBoxAnimState,
  opts: { postBurstMs: number; t: number; dt: number; reduced: boolean }
) {
  const { boxGroup, shadowDisc, innerGlow, interiorGlowMat, beamMesh, beamMat, innerBeamMesh, innerBeamMat } = handles;
  boxGroup.position.y += (BOX_BASE_Y - boxGroup.position.y) * 0.18;
  boxGroup.rotation.z += (0 - boxGroup.rotation.z) * 0.16;
  boxGroup.rotation.x += (0 - boxGroup.rotation.x) * 0.16;
  boxGroup.rotation.y += (0.28 - boxGroup.rotation.y) * 0.1;
  boxGroup.scale.lerp(UNIT_SCALE, 0.2);

  animateLidFly(handles.lidGroup, opts.postBurstMs, opts.reduced);

  const wallP = Math.min(Math.max(opts.postBurstMs - (opts.reduced ? 0 : 45), 0) / (opts.reduced ? 240 : 560), 1);
  const wallCurve = opts.reduced ? easeOutCubic(wallP) : easeOutWallDrop(wallP);
  anim.wallOpenAngle = wallCurve * 1.46;
  applyWallAngle(handles, anim.wallOpenAngle);

  anim.shadowScale += (1 + wallCurve * 0.48 - anim.shadowScale) * 0.18;
  shadowDisc.scale.setScalar(anim.shadowScale);

  const flashPeak = opts.reduced ? 0 : Math.exp(-opts.postBurstMs / 420) * 1.4;
  anim.glowIntensity += (3.8 + flashPeak - anim.glowIntensity) * 0.18;
  innerGlow.intensity = anim.glowIntensity;

  const beamEased = easeOutCubic(Math.min(opts.postBurstMs / (opts.reduced ? 160 : 420), 1));
  interiorGlowMat.opacity = Math.min(beamEased, 0.98);
  const beamPulse = opts.reduced ? 1 : 1 + Math.sin(opts.t * 3.4) * 0.07;

  beamMesh.visible = true;
  beamMesh.scale.set((0.45 + beamEased * 0.55) * beamPulse, 0.25 + beamEased * 0.75, (0.45 + beamEased * 0.55) * beamPulse);
  beamMat.opacity = beamEased * (0.5 + flashPeak * 0.16);
  innerBeamMesh.visible = true;
  innerBeamMesh.scale.set((0.5 + beamEased * 0.5) * beamPulse, 0.3 + beamEased * 0.7, (0.5 + beamEased * 0.5) * beamPulse);
  innerBeamMat.opacity = beamEased * (0.58 + flashPeak * 0.22);
  if (!opts.reduced) {
    beamMesh.rotation.y = opts.t * 0.42;
    innerBeamMesh.rotation.y = -opts.t * 0.62;
  }

  animateMiniBoxes(handles, opts.postBurstMs, opts.t, opts.reduced);
  animateAccentPropsAndSparkles(handles, opts.postBurstMs, opts.t, opts.dt, beamEased, opts.reduced);
  animateTicketRise(handles, opts.postBurstMs, opts.t, opts.reduced);
}

function animateAnticipationState(
  handles: GiftBoxSceneHandles,
  anim: GiftBoxAnimState,
  progress: number
) {
  const expandXZ = 1 + progress * 0.11;
  handles.boxGroup.position.y = BOX_BASE_Y - progress * 0.11;
  handles.boxGroup.rotation.set(0, handles.boxGroup.rotation.y * 0.85, 0);
  handles.boxGroup.scale.set(expandXZ, 1 - progress * 0.17, expandXZ);
  anim.wallOpenAngle += (0 - anim.wallOpenAngle) * 0.25;
  applyWallAngle(handles, anim.wallOpenAngle);
  resetLidClosed(handles);
  handles.lidGroup.position.y = LID_REST_Y + Math.sin(progress * Math.PI * 5) * 0.025 * progress;
  handles.ticketMesh.visible = false;
  handles.glowMesh.visible = false;
  hideBurstElements(handles);
  anim.glowIntensity += (1.5 - anim.glowIntensity) * 0.18;
  handles.innerGlow.intensity = anim.glowIntensity;
}

function stepConfettiPieces(handles: GiftBoxSceneHandles) {
  for (let i = handles.confettiPieces.length - 1; i >= 0; i--) {
    const p = handles.confettiPieces[i];
    p.vx *= 0.985;
    p.vz *= 0.985;
    p.vy -= 0.0042;
    p.mesh.position.set(p.mesh.position.x + p.vx, p.mesh.position.y + p.vy, p.mesh.position.z + p.vz);
    p.mesh.rotation.set(p.mesh.rotation.x + p.rx, p.mesh.rotation.y + p.ry, p.mesh.rotation.z + p.rz);
    if (p.mesh.position.y < -2.6) {
      handles.scene.remove(p.mesh);
      handles.confettiPieces.splice(i, 1);
    }
  }
}

/**
 * Advances one animation frame of the 3D gift box, burst items, ticket, and confetti.
 */
export function stepGiftBoxFrame(
  handles: GiftBoxSceneHandles,
  anim: GiftBoxAnimState,
  ctx: {
    curState: GiftBoxState;
    now: number;
    dt: number;
    stateEnteredAt: number;
    burstStartedAt: number | null;
    confettiFired: boolean;
    onFireConfetti: () => void;
    prefersReducedMotion: boolean;
  }
) {
  const t = ctx.now * 0.001;
  const elapsedInState = ctx.now - ctx.stateEnteredAt;

  if (ctx.curState === "idle" || ctx.curState === "spinning") {
    animateIdleOrSpinning(handles, anim, {
      state: ctx.curState,
      t,
      elapsedInState,
      reduced: ctx.prefersReducedMotion,
    });
  } else {
    const burstTotalElapsed = ctx.now - (ctx.burstStartedAt ?? ctx.stateEnteredAt);
    const anticipationMs = ctx.prefersReducedMotion ? 0 : ANTICIPATION_MS;
    if (ctx.curState === "opening" && burstTotalElapsed < anticipationMs) {
      animateAnticipationState(handles, anim, burstTotalElapsed / anticipationMs);
    } else {
      if (!ctx.confettiFired && ctx.curState === "opening") ctx.onFireConfetti();
      animateOpenedBox(handles, anim, {
        postBurstMs: Math.max(0, burstTotalElapsed - anticipationMs),
        t,
        dt: ctx.dt,
        reduced: ctx.prefersReducedMotion,
      });
    }
  }

  stepConfettiPieces(handles);
}
