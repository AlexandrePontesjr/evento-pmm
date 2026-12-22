import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createStarShape } from "../giftbox/giftBoxGeometries";

export type AmbientOrnamentVariant = "gala" | "natal" | "champagne";

interface FloatingMeshSpec {
  mesh: THREE.Object3D;
  baseX: number; baseY: number; baseZ: number;
  bobAmp: number; bobSpeed: number; rotSpeedX: number; rotSpeedY: number;
  swayAmp?: number; phase: number;
}

interface DriftParticle {
  mesh: THREE.Mesh; x: number; y: number; z: number;
  speedY: number; driftX: number; phase: number; direction: 1 | -1;
}

interface SceneTracker {
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
  texs: THREE.Texture[];
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
  dispose: () => void;
}

function createSceneTracker(): SceneTracker {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  return {
    geos, mats, texs,
    trackGeo: (g) => { geos.push(g); return g; },
    trackMat: (m) => { mats.push(m); return m; },
    trackTex: (t) => { texs.push(t); return t; },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}

function createFiligreeBaubleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, "#f8df8c"); grad.addColorStop(0.5, "#d8a234"); grad.addColorStop(1, "#a67016");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "rgba(255, 248, 214, 0.72)"; ctx.lineWidth = 2.4;
    for (let x = 16; x < 256; x += 32) {
      ctx.beginPath(); ctx.arc(x, 64, 15, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 12, 34); ctx.quadraticCurveTo(x, 18, x + 12, 34);
      ctx.moveTo(x - 12, 94); ctx.quadraticCurveTo(x, 110, x + 12, 94); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(115, 68, 8, 0.45)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 44); ctx.lineTo(256, 44); ctx.moveTo(0, 84); ctx.lineTo(256, 84); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildHangingBauble(sphereGeo: THREE.BufferGeometry, capGeo: THREE.BufferGeometry, threadGeo: THREE.BufferGeometry, bodyMat: THREE.Material, goldMat: THREE.Material, scale: number): THREE.Group {
  const pivot = new THREE.Group();
  const thread = new THREE.Mesh(threadGeo, goldMat); thread.position.y = -0.65; pivot.add(thread);
  const cap = new THREE.Mesh(capGeo, goldMat); cap.position.y = -1.25; cap.scale.setScalar(scale); pivot.add(cap);
  const ball = new THREE.Mesh(sphereGeo, bodyMat); ball.position.y = -1.25 - 0.56 * scale; ball.scale.setScalar(scale); pivot.add(ball);
  return pivot;
}

function populateOrnaments(
  scene: THREE.Scene, variant: AmbientOrnamentVariant, tracker: SceneTracker,
  geos: { sphereGeo: THREE.BufferGeometry; octaGeo: THREE.BufferGeometry; starGeo: THREE.BufferGeometry },
  mats: { goldMat: THREE.Material; champagneMat: THREE.Material; rubyMat: THREE.Material }
): FloatingMeshSpec[] {
  const items: FloatingMeshSpec[] = [];
  if (variant === "natal") {
    const filigreeMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({ map: tracker.trackTex(createFiligreeBaubleTexture()), roughness: 0.24, metalness: 0.72, clearcoat: 0.65 }));
    const capGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.16, 16));
    const threadGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 6));
    const placements = [
      { x: 6.35, y: 3.75, z: 0.3, scale: 1.0, mat: filigreeMat, phase: 0.2 },
      { x: 5.35, y: 4.35, z: -0.4, scale: 0.72, mat: mats.rubyMat, phase: 1.7 },
      { x: 6.65, y: 1.45, z: -0.6, scale: 0.82, mat: filigreeMat, phase: 2.8 },
      { x: -6.35, y: 3.85, z: 0.2, scale: 0.94, mat: filigreeMat, phase: 0.9 },
      { x: -5.35, y: 4.45, z: -0.5, scale: 0.7, mat: mats.rubyMat, phase: 2.4 },
    ];
    for (const b of placements) {
      const group = buildHangingBauble(geos.sphereGeo, capGeo, threadGeo, b.mat, mats.goldMat, b.scale);
      group.position.set(b.x, b.y, b.z); scene.add(group);
      items.push({ mesh: group, baseX: b.x, baseY: b.y, baseZ: b.z, bobAmp: 0.04, bobSpeed: 1.1, rotSpeedX: 0, rotSpeedY: 0.35, swayAmp: 0.065, phase: b.phase });
    }
    return items;
  }
  const crystalMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xfff6dc, roughness: 0.08, metalness: 0.25, clearcoat: 1.0, transparent: true, opacity: 0.88 }));
  const placements = variant === "gala"
    ? [
        { geo: geos.starGeo, mat: mats.goldMat, x: -6.55, y: 2.3, z: 0.1, scale: 0.96, phase: 0.3 },
        { geo: geos.sphereGeo, mat: mats.champagneMat, x: -6.25, y: -1.65, z: -0.5, scale: 0.58, phase: 1.5 },
        { geo: geos.octaGeo, mat: mats.goldMat, x: -6.85, y: 0.25, z: -0.7, scale: 0.68, phase: 2.9 },
        { geo: geos.starGeo, mat: mats.goldMat, x: 6.55, y: 2.25, z: 0.1, scale: 0.94, phase: 1.1 },
        { geo: geos.sphereGeo, mat: mats.rubyMat, x: 6.3, y: -1.5, z: -0.4, scale: 0.62, phase: 2.2 },
        { geo: geos.octaGeo, mat: mats.champagneMat, x: 6.85, y: 0.35, z: -0.6, scale: 0.7, phase: 3.7 },
      ]
    : [
        { geo: geos.octaGeo, mat: crystalMat, x: -6.55, y: 2.15, z: 0.1, scale: 0.95, phase: 0.4 },
        { geo: geos.sphereGeo, mat: mats.goldMat, x: -6.25, y: -1.7, z: -0.4, scale: 0.56, phase: 1.8 },
        { geo: geos.starGeo, mat: mats.rubyMat, x: -6.85, y: -0.05, z: -0.8, scale: 0.72, phase: 3.1 },
        { geo: geos.octaGeo, mat: mats.goldMat, x: 6.55, y: 2.1, z: 0.1, scale: 0.95, phase: 1.2 },
        { geo: geos.sphereGeo, mat: mats.rubyMat, x: 6.3, y: -1.55, z: -0.4, scale: 0.56, phase: 2.5 },
        { geo: geos.starGeo, mat: mats.champagneMat, x: 6.85, y: 0.1, z: -0.7, scale: 0.78, phase: 3.9 },
      ];
  const bobAmp = variant === "gala" ? 0.22 : 0.2;
  const bobSpeed = variant === "gala" ? 1.05 : 0.95;
  for (const p of placements) {
    const mesh = new THREE.Mesh(p.geo, p.mat); mesh.position.set(p.x, p.y, p.z); mesh.scale.setScalar(p.scale); scene.add(mesh);
    items.push({ mesh, baseX: p.x, baseY: p.y, baseZ: p.z, bobAmp, bobSpeed, rotSpeedX: variant === "gala" ? 0.28 : 0.22, rotSpeedY: variant === "gala" ? 0.55 : 0.48, phase: p.phase });
  }
  return items;
}

function populateDriftParticles(scene: THREE.Scene, variant: AmbientOrnamentVariant, tracker: SceneTracker): DriftParticle[] {
  const particleGeo = tracker.trackGeo(new THREE.OctahedronGeometry(0.055, 0));
  const particleMat = tracker.trackMat(new THREE.MeshBasicMaterial({
    color: variant === "natal" ? 0xf5fbff : variant === "gala" ? 0xffe28a : 0xd4a034,
    transparent: true, opacity: variant === "champagne" ? 0.55 : 0.78,
  }));
  const direction: 1 | -1 = variant === "natal" ? -1 : 1;
  return Array.from({ length: 34 }, (_, i) => {
    const mesh = new THREE.Mesh(particleGeo, particleMat);
    const x = (i % 2 === 0 ? -1 : 1) * (3.2 + (((i * 29) % 100) / 100) * 4.4);
    const y = (((i * 47) % 100) / 100 - 0.5) * 8.4;
    const z = -1.5 + (((i * 19) % 100) / 100) * 2.2;
    mesh.position.set(x, y, z); mesh.scale.setScalar(0.55 + (i % 4) * 0.25); scene.add(mesh);
    return { mesh, x, y, z, speedY: 0.35 + (i % 5) * 0.14, driftX: 0.22 + (i % 3) * 0.12, phase: i * 0.85, direction };
  });
}

function createAmbientLights(scene: THREE.Scene, variant: AmbientOrnamentVariant) {
  scene.add(new THREE.AmbientLight(0xfff7e6, 1.25));
  const keyLight = new THREE.DirectionalLight(0xfff5db, 1.85);
  keyLight.position.set(5, 7, 8);
  const fillLight = new THREE.DirectionalLight(variant === "natal" ? 0xa3ddff : 0xffd36e, 0.9);
  fillLight.position.set(-6, -3, 5);
  scene.add(keyLight, fillLight);
}

function stepAmbientFrame(floatingItems: FloatingMeshSpec[], particles: DriftParticle[], t: number, dt: number) {
  for (const item of floatingItems) {
    if (item.swayAmp) {
      item.mesh.rotation.z = Math.sin(t * item.bobSpeed + item.phase) * item.swayAmp;
      item.mesh.rotation.y = t * item.rotSpeedY + item.phase;
    } else {
      item.mesh.position.y = item.baseY + Math.sin(t * item.bobSpeed + item.phase) * item.bobAmp;
      item.mesh.rotation.x = t * item.rotSpeedX + item.phase;
      item.mesh.rotation.y = t * item.rotSpeedY + item.phase;
    }
  }
  for (const p of particles) {
    p.y += dt * p.speedY * p.direction;
    if (p.direction === -1 && p.y < -4.5) p.y = 4.5;
    if (p.direction === 1 && p.y > 4.5) p.y = -4.5;
    p.mesh.position.set(p.x + Math.sin(t * 0.8 + p.phase) * p.driftX, p.y, p.z);
    p.mesh.rotation.y = t * 1.1 + p.phase;
  }
}

function mountAmbientScene(container: HTMLDivElement, variant: AmbientOrnamentVariant): (() => void) | null {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.domElement.style.cssText = "width:100%;height:100%;display:block;";
  container.innerHTML = ""; container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 40);
  camera.position.set(0, 0, 12.5);
  createAmbientLights(scene, variant);

  const tracker = createSceneTracker();
  const goldMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xe8bc4e, emissive: 0x70490a, emissiveIntensity: 0.2, roughness: 0.22, metalness: 0.78, clearcoat: 0.7 }));
  const champagneMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xfff0c4, emissive: 0x99701a, emissiveIntensity: 0.18, roughness: 0.2, metalness: 0.65, clearcoat: 0.85 }));
  const rubyMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xb01524, emissive: 0x45050b, emissiveIntensity: 0.25, roughness: 0.14, metalness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.08 }));
  const starGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(createStarShape(0.46, 0.2, 5), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 }));
  starGeo.center();
  const floatingItems = populateOrnaments(scene, variant, tracker, { sphereGeo: tracker.trackGeo(new THREE.SphereGeometry(0.54, 28, 22)), octaGeo: tracker.trackGeo(new THREE.OctahedronGeometry(0.42, 0)), starGeo }, { goldMat, champagneMat, rubyMat });
  const particles = populateDriftParticles(scene, variant, tracker);

  const handleResize = () => {
    const w = Math.max(container.clientWidth, 1); const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h; camera.position.z = w < 900 ? 15.8 : 12.5;
    camera.updateProjectionMatrix(); renderer.setSize(w, h, false);
  };
  handleResize();
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let rafId = 0; let lastNow = performance.now();
  const renderFrame = (now: number) => {
    const dt = Math.min((now - lastNow) * 0.001, 0.05); lastNow = now;
    stepAmbientFrame(floatingItems, particles, now * 0.001, dt);
    renderer.render(scene, camera);
    if (!reduced) rafId = requestAnimationFrame(renderFrame);
  };
  if (reduced) renderer.render(scene, camera); else rafId = requestAnimationFrame(renderFrame);
  return () => { cancelAnimationFrame(rafId); resizeObserver.disconnect(); tracker.dispose(); renderer.dispose(); };
}

/**
 * Single lightweight non-interactive Three.js decorative layer framing the outer
 * edges of the raffle stage with theme-matched 3D metallic ornaments & particles.
 */
export default function AmbientOrnaments3D({ variant }: { variant: AmbientOrnamentVariant }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    return mountAmbientScene(container, variant) ?? undefined;
  }, [variant]);
  return <div ref={containerRef} aria-hidden="true" className="pointer-events-none select-none fixed inset-0 z-0 opacity-90" />;
}
