import * as THREE from "three";
import { easeOutBack, easeOutCubic, easeOutQuart, type GiftBoxState } from "../giftbox/giftBoxSpecs";
import {
  GLOBE_CENTER_Y,
  GLOBE_RADIUS,
  PEDESTAL_TOP_Y,
  SHARD_LIFETIME_MS,
  SHATTER_ANTICIPATION_MS,
  easeOutExpo,
  type CrystalBallAnimState,
} from "./crystalBallSpecs";
import type { CrystalBallSceneHandles } from "./crystalBallScene";

function resetIntactGlobe(handles: CrystalBallSceneHandles) {
  handles.intactDome.visible = true;
  handles.rimHalo.visible = true;
  handles.dioramaGroup.visible = true;
  handles.dioramaGroup.scale.setScalar(1);
  handles.beamMesh.visible = false;
  handles.flashSprite.visible = false;
  handles.ticketMesh.visible = false;
  handles.glowMesh.visible = false;
  for (const s of handles.glassShards) {
    s.mesh.visible = false;
    s.mesh.position.copy(s.origin);
    s.mesh.rotation.set(0, 0, 0);
    s.mesh.scale.setScalar(1);
    s.mat.opacity = 0.92;
  }
  for (const st of handles.floatingStars) st.mesh.visible = false;
  for (const sp of handles.sparkles) sp.mesh.visible = false;
}

function stepInnerSnowSwirl(
  handles: CrystalBallSceneHandles,
  dt: number,
  speedMult: number,
  reduced: boolean
) {
  const maxR = GLOBE_RADIUS - 0.26;
  for (const p of handles.snowParticles) {
    p.mesh.visible = true;
    if (!reduced) {
      p.angle += dt * p.angularSpeed * speedMult;
      p.heightNorm -= dt * p.fallSpeed * (0.85 + speedMult * 0.25);
      if (p.heightNorm < 0) p.heightNorm += 1;
    }
    const yRel = (p.heightNorm - 0.5) * (GLOBE_RADIUS * 1.48);
    const sliceMaxR = Math.sqrt(Math.max(0.04, maxR * maxR - yRel * yRel));
    const r = Math.min(p.radius, sliceMaxR * 0.92);
    p.mesh.position.set(
      Math.cos(p.angle) * r,
      GLOBE_CENTER_Y + yRel,
      Math.sin(p.angle) * r
    );
    p.mesh.scale.setScalar(p.baseScale);
  }
}

function animateShatterShards(
  handles: CrystalBallSceneHandles,
  postShatterMs: number,
  reduced: boolean
) {
  if (reduced) {
    for (const shard of handles.glassShards) shard.mesh.visible = false;
    return;
  }
  for (const shard of handles.glassShards) {
    const localMs = postShatterMs - shard.delayMs;
    if (localMs < 0 || localMs > SHARD_LIFETIME_MS) {
      shard.mesh.visible = false;
      continue;
    }
    const p = localMs / SHARD_LIFETIME_MS;
    const sec = localMs * 0.001;
    const drag = 1 - p * 0.25;
    shard.mesh.visible = true;
    shard.mesh.position.set(
      shard.origin.x + shard.velocity.x * sec * drag,
      shard.origin.y + shard.velocity.y * sec - 3.4 * sec * sec,
      shard.origin.z + shard.velocity.z * sec * drag
    );
    shard.mesh.rotation.set(shard.spin.x * sec, shard.spin.y * sec, shard.spin.z * sec);
    const fade = 1 - easeOutCubic(Math.max(0, (p - 0.35) / 0.65));
    shard.mat.opacity = fade * 0.94;
    shard.mesh.scale.setScalar(Math.max(0.25, 1 - p * 0.55));
  }
}

function stepFloatingStars(handles: CrystalBallSceneHandles, postShatterMs: number, t: number, reduced: boolean) {
  for (const st of handles.floatingStars) {
    if (reduced) { st.mesh.visible = true; st.mesh.position.copy(st.targetPos); st.mesh.scale.setScalar(st.targetScale); continue; }
    const localMs = postShatterMs - st.delayMs;
    if (localMs <= 0) { st.mesh.visible = false; continue; }
    st.mesh.visible = true;
    const rawP = Math.min(localMs / 760, 1);
    const settle = rawP >= 1 ? 1 : Math.max(0, (rawP - 0.65) / 0.35);
    st.mesh.position.set(
      st.targetPos.x * easeOutQuart(rawP) + Math.cos(t * st.bobSpeed * 0.7 + st.bobPhase) * 0.14 * settle,
      GLOBE_CENTER_Y + (st.targetPos.y - GLOBE_CENTER_Y) * easeOutBack(rawP, 1.25) + Math.sin(t * st.bobSpeed + st.bobPhase) * 0.15 * settle,
      st.targetPos.z * easeOutQuart(rawP)
    );
    st.mesh.scale.setScalar(Math.max(0.04, st.targetScale * (0.2 + 0.8 * easeOutBack(rawP, 1.35))));
    st.mesh.rotation.y = t * st.spinSpeed + st.bobPhase;
    st.mesh.rotation.z = Math.sin(t * 2.2 + st.bobPhase) * 0.28;
  }
}

function animateBurstSnowAndStars(
  handles: CrystalBallSceneHandles, postShatterMs: number, t: number, dt: number, beamEased: number, reduced: boolean
) {
  const burstSec = Math.min(postShatterMs * 0.001, 2.2);
  for (const p of handles.snowParticles) {
    if (reduced) { p.mesh.visible = false; continue; }
    p.mesh.visible = true;
    const spread = easeOutExpo(Math.min(postShatterMs / 1100, 1));
    p.mesh.position.set(
      p.burstDir.x * spread * 1.45 + Math.cos(t * 0.9 + p.angle) * 0.2,
      GLOBE_CENTER_Y + p.burstDir.y * spread * 0.95 + Math.sin(t * 1.8 + p.angle) * 0.25 - burstSec * 0.32,
      p.burstDir.z * spread * 1.15
    );
    p.mesh.scale.setScalar(p.baseScale * (0.75 + 0.3 * Math.sin(t * 4 + p.angle)));
  }
  stepFloatingStars(handles, postShatterMs, t, reduced);
  if (reduced) return;
  for (const s of handles.sparkles) {
    s.mesh.visible = true;
    s.yOffset += dt * s.speed;
    if (s.yOffset > s.maxHeight) s.yOffset -= s.maxHeight;
    const life = s.yOffset / s.maxHeight;
    const fade = Math.sin(life * Math.PI);
    const spread = 1 + life * 1.3;
    s.mesh.position.set(s.x * spread + Math.sin(t * 2 + s.phase) * 0.08, PEDESTAL_TOP_Y + 0.2 + s.yOffset, s.z * spread + 0.2);
    s.mesh.scale.setScalar(s.baseScale * (0.75 + Math.sin(t * 6 + s.phase) * 0.25) * (0.65 + fade * 0.45));
    s.mat.opacity = fade * beamEased * 0.92;
  }
}

function animateCrystalTicketRise(
  handles: CrystalBallSceneHandles,
  postShatterMs: number,
  t: number,
  reduced: boolean
) {
  const { ticketMesh, glowMesh } = handles;
  const ticketLocalMs = Math.max(0, postShatterMs - (reduced ? 0 : 90));
  if (ticketLocalMs <= 0 && !reduced) {
    ticketMesh.visible = false;
    glowMesh.visible = false;
    return;
  }
  const rawP = Math.min(ticketLocalMs / (reduced ? 220 : 920), 1);
  const riseEase = reduced ? easeOutCubic(rawP) : easeOutBack(rawP, 0.95);
  const zEase = easeOutCubic(rawP);
  const settle = rawP >= 1 ? 1 : Math.max(0, (rawP - 0.8) / 0.2);

  ticketMesh.visible = true;
  ticketMesh.position.y =
    GLOBE_CENTER_Y - 0.35 + (1.42 - (GLOBE_CENTER_Y - 0.35)) * riseEase +
    (reduced ? 0 : Math.sin(t * 2.3) * 0.045 * settle);
  ticketMesh.position.z = zEase * 1.65;
  ticketMesh.rotation.set(
    reduced ? 0 : -(1 - easeOutCubic(rawP)) * 0.2,
    reduced ? 0 : Math.sin(t * 1.2) * 0.035 * settle,
    reduced ? 0 : Math.sin(rawP * Math.PI) * -0.04
  );
  const scale = reduced ? 0.92 + 0.08 * easeOutCubic(rawP) : 0.24 + 0.76 * easeOutBack(rawP, 0.85);
  ticketMesh.scale.setScalar(scale);

  glowMesh.visible = true;
  glowMesh.position.set(0, ticketMesh.position.y, ticketMesh.position.z - 0.18);
  const pulse = reduced ? 1 : 1 + Math.sin(t * 3.1) * 0.045 * settle;
  glowMesh.scale.setScalar((0.48 + zEase * 0.65) * pulse);
}

function stepConfetti(handles: CrystalBallSceneHandles) {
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

function stepIntactPhase(handles: CrystalBallSceneHandles, anim: CrystalBallAnimState, curState: GiftBoxState, t: number, dt: number, elapsedInState: number, reduced: boolean) {
  anim.shattered = false;
  resetIntactGlobe(handles);
  if (curState === "idle") {
    handles.globeAssembly.position.set(0, reduced ? 0 : Math.sin(t * 1.9) * 0.06, 0);
    handles.globeAssembly.rotation.set(0, reduced ? 0.14 : Math.sin(t * 0.55) * 0.24, 0);
    handles.globeAssembly.scale.setScalar(1);
    handles.crackLines.visible = false; handles.crackMat.opacity = 0;
    handles.rimHaloMat.opacity = 0.78 + (reduced ? 0 : Math.sin(t * 2.4) * 0.08);
    anim.glowIntensity += (0.85 - anim.glowIntensity) * 0.12;
    anim.swirlSpeed += (1.0 - anim.swirlSpeed) * 0.1;
  } else {
    const tension = Math.min(elapsedInState / 3200, 1);
    if (reduced) { handles.globeAssembly.position.set(0, 0, 0); handles.globeAssembly.rotation.set(0, 0.18, 0); }
    else {
      const shake = 0.035 + tension * 0.06;
      handles.globeAssembly.position.set(Math.sin(t * 34) * shake, Math.abs(Math.sin(t * 14)) * 0.08 * (1 + tension * 0.5), 0);
      handles.globeAssembly.rotation.set(Math.cos(t * 24) * 0.045 * (1 + tension), Math.sin(t * 5.2) * 0.34, Math.sin(t * 28) * 0.06 * (1 + tension));
    }
    handles.crackLines.visible = tension > 0.35;
    handles.crackMat.opacity = Math.max(0, (tension - 0.35) / 0.65) * 0.62;
    handles.rimHaloMat.opacity = 0.85 + tension * 0.15;
    anim.glowIntensity += (2.4 + tension * 2.2 - anim.glowIntensity) * 0.14;
    anim.swirlSpeed += (6.2 + tension * 4.5 - anim.swirlSpeed) * 0.12;
  }
  handles.coreLight.intensity = anim.glowIntensity;
  stepInnerSnowSwirl(handles, dt, anim.swirlSpeed, reduced);
}

function stepShatterBurstPhase(
  handles: CrystalBallSceneHandles, anim: CrystalBallAnimState,
  ctx: { curState: GiftBoxState; dt: number; burstTotalMs: number; anticipationMs: number; confettiFired: boolean; onFireConfetti: () => void; t: number; reduced: boolean }
) {
  const { dt, burstTotalMs, anticipationMs, t, reduced } = ctx;
  if (ctx.curState === "opening" && burstTotalMs < anticipationMs) {
    const p = burstTotalMs / anticipationMs;
    handles.intactDome.visible = true; handles.rimHalo.visible = true; handles.crackLines.visible = true;
    handles.crackMat.opacity = 0.45 + p * 0.55;
    handles.globeAssembly.scale.setScalar(1 + p * 0.085);
    handles.globeAssembly.position.set(Math.sin(p * Math.PI * 10) * 0.06, 0, 0);
    handles.coreLight.intensity = 4.5 + p * 4.5;
    stepInnerSnowSwirl(handles, dt, 11.5, reduced);
    return;
  }
  if (!ctx.confettiFired && ctx.curState === "opening") ctx.onFireConfetti();
  anim.shattered = true;
  const postShatterMs = Math.max(0, burstTotalMs - anticipationMs);
  handles.globeAssembly.position.set(0, 0, 0);
  handles.globeAssembly.scale.lerp(new THREE.Vector3(1, 1, 1), 0.22);
  handles.globeAssembly.rotation.set(0, handles.globeAssembly.rotation.y * 0.88, 0);
  handles.intactDome.visible = false; handles.rimHalo.visible = false; handles.crackLines.visible = false;
  const dioramaFade = Math.max(0, 1 - easeOutCubic(Math.min(postShatterMs / 320, 1)));
  handles.dioramaGroup.visible = dioramaFade > 0.04;
  handles.dioramaGroup.scale.setScalar(0.35 + dioramaFade * 0.65);
  const flashP = Math.min(postShatterMs / 460, 1);
  handles.flashSprite.visible = !reduced && flashP < 1;
  if (handles.flashSprite.visible) {
    const flashScale = 1.8 + easeOutExpo(flashP) * 6.5;
    handles.flashSprite.scale.set(flashScale, flashScale, 1);
    handles.flashMat.opacity = (1 - flashP) * 0.92;
  }
  const beamEased = easeOutCubic(Math.min(postShatterMs / (reduced ? 160 : 380), 1));
  const beamPulse = reduced ? 1 : 1 + Math.sin(t * 3.2) * 0.06;
  handles.beamMesh.visible = true;
  handles.beamMesh.scale.set((0.48 + beamEased * 0.52) * beamPulse, 0.25 + beamEased * 0.75, (0.48 + beamEased * 0.52) * beamPulse);
  handles.beamMat.opacity = beamEased * 0.58;
  if (!reduced) handles.beamMesh.rotation.y = t * 0.45;
  handles.coreLight.intensity = 3.2 + (reduced ? 0 : Math.exp(-postShatterMs / 360) * 3.2);
  animateShatterShards(handles, postShatterMs, reduced);
  animateBurstSnowAndStars(handles, postShatterMs, t, dt, beamEased, reduced);
  animateCrystalTicketRise(handles, postShatterMs, t, reduced);
}

/**
 * Advances one animation frame of the 3D Crystal Ball stage (idle, snowstorm spin,
 * glass shatter burst, and floating winner ticket reveal).
 */
export function stepCrystalBallFrame(
  handles: CrystalBallSceneHandles, anim: CrystalBallAnimState,
  ctx: {
    curState: GiftBoxState; now: number; dt: number; stateEnteredAt: number;
    burstStartedAt: number | null; confettiFired: boolean; onFireConfetti: () => void; prefersReducedMotion: boolean;
  }
) {
  const t = ctx.now * 0.001;
  const elapsedInState = ctx.now - ctx.stateEnteredAt;
  if (ctx.curState === "idle" || ctx.curState === "spinning") {
    stepIntactPhase(handles, anim, ctx.curState, t, ctx.dt, elapsedInState, ctx.prefersReducedMotion);
  } else {
    stepShatterBurstPhase(handles, anim, {
      curState: ctx.curState, dt: ctx.dt, burstTotalMs: ctx.now - (ctx.burstStartedAt ?? ctx.stateEnteredAt),
      anticipationMs: ctx.prefersReducedMotion ? 0 : SHATTER_ANTICIPATION_MS,
      confettiFired: ctx.confettiFired, onFireConfetti: ctx.onFireConfetti, t, reduced: ctx.prefersReducedMotion,
    });
  }
  stepConfetti(handles);
}
