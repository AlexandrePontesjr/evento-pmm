import * as THREE from "three";
import type { Participant } from "../FileUpload";
import {
  CONFETTI_COLORS,
  parseHexInt,
  type ConfettiPiece,
  type SparkleItem,
} from "../giftbox/giftBoxSpecs";
import {
  paintGlowTexture,
  paintLightBeamTexture,
  paintSparkleTexture,
  paintTicketTexture,
  type TicketTexturePalette,
} from "../giftbox/giftBoxTextures";
import {
  FLOATING_STAR_SPECS,
  GLOBE_CENTER_Y,
  GLOBE_RADIUS,
  PEDESTAL_TOP_Y,
  type FloatingStarItem,
  type SnowParticleItem,
} from "./crystalBallSpecs";

export interface CrystalResourceTracker {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
  disposeAll: () => void;
}

function buildSnowParticles(scene: THREE.Scene, tracker: CrystalResourceTracker): SnowParticleItem[] {
  const snowGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.042, 0));
  const snowMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
  return Array.from({ length: 84 }, (_, idx) => {
    const mesh = new THREE.Mesh(snowGeo, snowMat);
    scene.add(mesh);
    const angle = (idx / 84) * Math.PI * 2 * 5;
    const radius = 0.18 + (((idx * 37) % 100) / 100) * (GLOBE_RADIUS - 0.34);
    const heightNorm = ((idx * 53) % 100) / 100;
    const burstAngle = (idx / 84) * Math.PI * 2;
    return {
      mesh, angle, radius, heightNorm,
      angularSpeed: 0.45 + (idx % 5) * 0.14,
      fallSpeed: 0.14 + (idx % 4) * 0.05,
      burstDir: new THREE.Vector3(Math.cos(burstAngle) * (1.8 + (idx % 4) * 0.55), 0.9 + (idx % 5) * 0.42, Math.sin(burstAngle) * (1.4 + (idx % 3) * 0.45)),
      baseScale: 0.65 + (idx % 4) * 0.25,
    };
  });
}

function buildBeamAndFlash(scene: THREE.Scene, tracker: CrystalResourceTracker) {
  const beamGeo = tracker.trackGeo(new THREE.CylinderGeometry(2.85, 0.9, 4.6, 28, 1, true));
  beamGeo.translate(0, 2.3, 0);
  const beamMat = tracker.trackMat(new THREE.MeshBasicMaterial({
    map: tracker.trackTex(paintLightBeamTexture()), color: 0xffe48f, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
  }));
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, PEDESTAL_TOP_Y + 0.08, 0);
  beamMesh.visible = false;
  scene.add(beamMesh);

  const flashMat = tracker.trackMat(new THREE.SpriteMaterial({
    map: tracker.trackTex(paintGlowTexture()), color: 0xfff8dc, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const flashSprite = new THREE.Sprite(flashMat);
  flashSprite.position.set(0, GLOBE_CENTER_Y, 0.6);
  flashSprite.scale.set(0.5, 0.5, 1);
  flashSprite.visible = false;
  scene.add(flashSprite);
  return { beamMesh, beamMat, flashSprite, flashMat };
}

function buildStarsAndSparkles(scene: THREE.Scene, tracker: CrystalResourceTracker, starGeo: THREE.BufferGeometry) {
  const floatingStars: FloatingStarItem[] = FLOATING_STAR_SPECS.map((spec, idx) => {
    const mat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.5 }));
    const mesh = new THREE.Mesh(starGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, targetPos: new THREE.Vector3(...spec.target), targetScale: spec.scale, delayMs: spec.delayMs, bobSpeed: 2.3 + (idx % 4) * 0.35, bobPhase: idx * 0.95, spinSpeed: idx % 2 === 0 ? 2.1 : -2.1 };
  });
  const sparkleTex = tracker.trackTex(paintSparkleTexture());
  const sparkleGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.28, 0.28));
  const sparkles: SparkleItem[] = Array.from({ length: 32 }, (_, idx) => {
    const mat = tracker.trackMat(new THREE.MeshBasicMaterial({ map: sparkleTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const mesh = new THREE.Mesh(sparkleGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    const angle = (idx / 32) * Math.PI * 2 + (idx % 3) * 0.4;
    const radius = 0.28 + (idx % 5) * 0.35;
    return { mesh, mat, x: Math.cos(angle) * radius, z: Math.sin(angle) * radius * 0.7, yOffset: (idx / 32) * 3.6, speed: 1.0 + (idx % 5) * 0.22, maxHeight: 3.6 + (idx % 3) * 0.35, baseScale: 0.6 + (idx % 4) * 0.24, phase: idx * 0.72 };
  });
  return { floatingStars, sparkles };
}

function buildCrystalConfetti(scene: THREE.Scene, tracker: CrystalResourceTracker, prefersReducedMotion: boolean, confettiColorsHex?: string[]) {
  const confettiPieces: ConfettiPiece[] = [];
  const confettiGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.14, 0.085));
  const activeColors = confettiColorsHex && confettiColorsHex.length >= 2
    ? confettiColorsHex.map((h, i) => parseHexInt(h, CONFETTI_COLORS[i % CONFETTI_COLORS.length]))
    : CONFETTI_COLORS;
  const confettiMats = activeColors.map((c) => tracker.trackMat(new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })));

  const spawnConfetti = () => {
    confettiPieces.forEach((p) => scene.remove(p.mesh));
    confettiPieces.length = 0;
    if (prefersReducedMotion) return;
    for (let i = 0; i < 95; i++) {
      const mesh = new THREE.Mesh(confettiGeo, confettiMats[i % confettiMats.length]);
      mesh.position.set((Math.random() - 0.5) * 0.9, GLOBE_CENTER_Y + (Math.random() - 0.4) * 0.5, (Math.random() - 0.5) * 0.9);
      scene.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.04 + Math.random() * 0.1;
      confettiPieces.push({ mesh, vx: Math.cos(angle) * spread, vy: 0.12 + Math.random() * 0.15, vz: Math.sin(angle) * spread, rx: (Math.random() - 0.5) * 0.32, ry: (Math.random() - 0.5) * 0.32, rz: (Math.random() - 0.5) * 0.32 });
    }
  };
  return { confettiPieces, spawnConfetti };
}

export function buildSnowAndCelebrationEffects(
  scene: THREE.Scene,
  tracker: CrystalResourceTracker,
  starGeo: THREE.BufferGeometry,
  options: { initialWinner: Participant | null; maxAnisotropy: number; prefersReducedMotion: boolean; confettiColorsHex?: string[]; ticketPalette?: TicketTexturePalette }
) {
  const snowParticles = buildSnowParticles(scene, tracker);
  const beamAndFlash = buildBeamAndFlash(scene, tracker);
  const { floatingStars, sparkles } = buildStarsAndSparkles(scene, tracker, starGeo);
  const glowMesh = new THREE.Mesh(
    tracker.trackGeo(new THREE.PlaneGeometry(5.5, 3.1)),
    tracker.trackMat(new THREE.MeshBasicMaterial({ map: tracker.trackTex(paintGlowTexture()), transparent: true, depthWrite: false }))
  );
  glowMesh.visible = false;
  scene.add(glowMesh);

  const initialTicketTexture = paintTicketTexture(options.initialWinner, options.maxAnisotropy, options.ticketPalette);
  const sideMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0x6b111b, toneMapped: false }));
  const faceMat = tracker.trackMat(new THREE.MeshBasicMaterial({ map: initialTicketTexture, toneMapped: false }));
  const ticketMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.55, 1.5, 0.06)), [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]);
  ticketMesh.position.set(0, GLOBE_CENTER_Y, 0);
  ticketMesh.visible = false;
  scene.add(ticketMesh);

  const { confettiPieces, spawnConfetti } = buildCrystalConfetti(scene, tracker, options.prefersReducedMotion, options.confettiColorsHex);
  return { snowParticles, ...beamAndFlash, floatingStars, sparkles, glowMesh, ticketMesh, initialTicketTexture, confettiPieces, spawnConfetti };
}
