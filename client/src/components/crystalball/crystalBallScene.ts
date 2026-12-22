import * as THREE from "three";
import type { Participant } from "../FileUpload";
import { createStarShape } from "../giftbox/giftBoxGeometries";
import { parseHexInt, type ConfettiPiece, type SparkleItem } from "../giftbox/giftBoxSpecs";
import type { TicketTexturePalette } from "../giftbox/giftBoxTextures";
import {
  GLOBE_CENTER_Y,
  GLOBE_RADIUS,
  PEDESTAL_TOP_Y,
  buildSphereShardBlueprints,
  type FloatingStarItem,
  type GlassShardItem,
  type SnowParticleItem,
} from "./crystalBallSpecs";
import { buildSnowAndCelebrationEffects, type CrystalResourceTracker } from "./crystalBallEffects";

export interface CrystalBallSceneHandles {
  scene: THREE.Scene;
  globeAssembly: THREE.Group;
  pedestalGroup: THREE.Group;
  dioramaGroup: THREE.Group;
  intactDome: THREE.Mesh;
  intactDomeMat: THREE.MeshPhysicalMaterial;
  rimHalo: THREE.Sprite;
  rimHaloMat: THREE.SpriteMaterial;
  crackLines: THREE.LineSegments;
  crackMat: THREE.LineBasicMaterial;
  coreLight: THREE.PointLight;
  flashSprite: THREE.Sprite;
  flashMat: THREE.SpriteMaterial;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  glassShards: GlassShardItem[];
  snowParticles: SnowParticleItem[];
  floatingStars: FloatingStarItem[];
  sparkles: SparkleItem[];
  glowMesh: THREE.Mesh;
  ticketMesh: THREE.Mesh;
  initialTicketTexture: THREE.CanvasTexture;
  confettiPieces: ConfettiPiece[];
  spawnConfetti: () => void;
  disposeResources: () => void;
}

function createResourceTracker(): CrystalResourceTracker {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  return {
    trackGeo: <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g),
    trackMat: <T extends THREE.Material>(m: T) => (mats.push(m), m),
    trackTex: <T extends THREE.Texture>(t: T) => (texs.push(t), t),
    disposeAll: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}

function paintRimHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, c * 0.62, c, c, c);
    grad.addColorStop(0, "rgba(142, 214, 255, 0)"); grad.addColorStop(0.55, "rgba(142, 214, 255, 0.24)");
    grad.addColorStop(0.76, "rgba(230, 248, 255, 0.72)"); grad.addColorStop(0.86, "rgba(126, 200, 248, 0.42)");
    grad.addColorStop(1, "rgba(126, 200, 248, 0)");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintNightSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#10285a"); grad.addColorStop(0.55, "#1f4f94"); grad.addColorStop(1, "#4a84c6");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 3 === 0 ? "rgba(255, 240, 180, 0.85)" : "rgba(255, 255, 255, 0.8)";
      ctx.beginPath(); ctx.arc(((i * 97) % 500) + 6, ((i * 53) % 190) + 10, i % 5 === 0 ? 2.4 : 1.3, 0, Math.PI * 2); ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintSemadFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f4f7fb"; ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = "#dce6f0"; ctx.fillRect(0, 0, 512, 18);
    ctx.fillStyle = "#d4a034"; ctx.fillRect(0, 18, 512, 6);
    ctx.fillStyle = "#1a5c3c"; ctx.fillRect(112, 114, 72, 78); ctx.fillRect(328, 114, 72, 78);
    ctx.fillStyle = "#2b4257"; ctx.fillRect(122, 124, 52, 68); ctx.fillRect(338, 124, 52, 68);
    ctx.fillStyle = "#9ec0da"; ctx.fillRect(28, 52, 64, 48); ctx.fillRect(420, 52, 64, 48);
    ctx.fillStyle = "#18364a"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "900 58px Nunito, sans-serif"; ctx.fillText("SEMAD", 256, 74);
    ctx.fillStyle = "#1f6b41"; ctx.font = "800 18px Nunito, sans-serif"; ctx.fillText("PREFEITURA DE MANAUS", 256, 116);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPedestal(parent: THREE.Group, tracker: CrystalResourceTracker, starGeo: THREE.BufferGeometry, accentHex: number) {
  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.y = PEDESTAL_TOP_Y;
  parent.add(pedestalGroup);
  const woodMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x6b111b, roughness: 0.24, metalness: 0.16, clearcoat: 0.85, clearcoatRoughness: 0.15 }));
  const goldMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.22, metalness: 0.78, emissive: 0x5c3c08, emissiveIntensity: 0.15 }));
  const snowMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.52, metalness: 0.04 }));
  const body = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(1.18, 1.48, 0.56, 40)), woodMat);
  body.position.y = -0.32;
  const footRing = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(1.5, 1.56, 0.11, 40)), goldMat);
  footRing.position.y = -0.62;
  const topGoldRing = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(1.17, 0.065, 16, 48)), goldMat);
  topGoldRing.rotation.x = Math.PI / 2; topGoldRing.position.y = -0.02;
  const snowBase = new THREE.Mesh(tracker.trackGeo(new THREE.CylinderGeometry(1.14, 1.16, 0.14, 36)), snowMat);
  snowBase.position.y = 0.05;
  pedestalGroup.add(body, footRing, topGoldRing, snowBase);
  for (let i = 0; i < 8; i++) {
    const theta = (i / 8) * Math.PI * 2;
    const emblem = new THREE.Mesh(starGeo, goldMat);
    emblem.scale.setScalar(0.14);
    emblem.position.set(Math.sin(theta) * 1.34, -0.32, Math.cos(theta) * 1.34);
    emblem.rotation.y = theta;
    pedestalGroup.add(emblem);
  }
  return pedestalGroup;
}

function buildDioramaTreeAndGifts(dioramaGroup: THREE.Group, tracker: CrystalResourceTracker, starGeo: THREE.BufferGeometry) {
  const treeMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf6cf63, emissive: 0xd99b26, emissiveIntensity: 0.55, roughness: 0.28, metalness: 0.45 }));
  const pineMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e6b41, roughness: 0.48 }));
  const cone1 = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(0.32, 0.42, 8)), treeMat); cone1.position.set(0, 0.84, -0.05);
  const cone2 = new THREE.Mesh(tracker.trackGeo(new THREE.ConeGeometry(0.22, 0.34, 8)), treeMat); cone2.position.set(0, 1.08, -0.05);
  const wreath = new THREE.Mesh(tracker.trackGeo(new THREE.TorusGeometry(0.11, 0.036, 10, 20)), pineMat); wreath.position.set(0, 0.82, 0.16);
  const topper = new THREE.Mesh(starGeo, tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xfff0a8, emissive: 0xffd24d, emissiveIntensity: 0.9, roughness: 0.2 })));
  topper.scale.setScalar(0.13); topper.position.set(0, 1.32, -0.05);
  const miniGiftGeo = tracker.trackGeo(new THREE.BoxGeometry(0.16, 0.14, 0.16));
  const giftL = new THREE.Mesh(miniGiftGeo, tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xc92232, roughness: 0.35 })));
  giftL.position.set(-0.62, 0.18, 0.38); giftL.rotation.y = 0.3;
  const giftR = new THREE.Mesh(miniGiftGeo, pineMat);
  giftR.position.set(0.64, 0.18, 0.35); giftR.rotation.y = -0.35;
  dioramaGroup.add(cone1, cone2, wreath, topper, giftL, giftR);
}

function buildMiniatureDiorama(parent: THREE.Group, tracker: CrystalResourceTracker, starGeo: THREE.BufferGeometry) {
  const dioramaGroup = new THREE.Group();
  dioramaGroup.position.y = PEDESTAL_TOP_Y + 0.1;
  parent.add(dioramaGroup);
  const skyMesh = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS - 0.11, 28, 20, Math.PI * 1.05, Math.PI * 0.9, 0.12, Math.PI * 0.62)),
    tracker.trackMat(new THREE.MeshBasicMaterial({ map: tracker.trackTex(paintNightSkyTexture()), side: THREE.BackSide, transparent: true, opacity: 0.72 }))
  );
  skyMesh.position.y = GLOBE_CENTER_Y - (PEDESTAL_TOP_Y + 0.1);
  const snowFloor = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(1.06, 1.12, 0.16, 32)),
    tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.6 }))
  );
  snowFloor.position.y = 0.04;
  const sideMat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.5 }));
  const frontMat = tracker.trackMat(new THREE.MeshStandardMaterial({ map: tracker.trackTex(paintSemadFacadeTexture()), roughness: 0.45 }));
  const building = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.42, 0.54, 0.46)), [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]);
  building.position.set(0, 0.38, -0.05);
  dioramaGroup.add(skyMesh, snowFloor, building);
  buildDioramaTreeAndGifts(dioramaGroup, tracker, starGeo);
  return dioramaGroup;
}

function buildGlassShards(parent: THREE.Group, tracker: CrystalResourceTracker): GlassShardItem[] {
  const ico = new THREE.IcosahedronGeometry(GLOBE_RADIUS, 1);
  const blueprints = buildSphereShardBlueprints(ico.getAttribute("position").array, -0.92);
  ico.dispose();
  return blueprints.map((bp, idx) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...bp.localVertices[0], ...bp.localVertices[1], ...bp.localVertices[2]]), 3));
    geo.computeVertexNormals();
    tracker.trackGeo(geo);
    const isGold = idx % 4 === 0;
    const mat = tracker.trackMat(new THREE.MeshPhysicalMaterial({
      color: isGold ? 0xfff1c4 : 0xd6f3ff, emissive: isGold ? 0xf5c147 : 0x7ec8f8, emissiveIntensity: 0.42,
      roughness: 0.06, metalness: 0.18, clearcoat: 1.0, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
    }));
    const mesh = new THREE.Mesh(geo, mat);
    const origin = new THREE.Vector3(bp.centroid[0], GLOBE_CENTER_Y + bp.centroid[1], bp.centroid[2]);
    mesh.position.copy(origin); mesh.visible = false; parent.add(mesh);
    return {
      mesh, mat, origin,
      velocity: new THREE.Vector3(bp.normal[0] * bp.speed, bp.normal[1] * bp.speed + bp.lift, bp.normal[2] * bp.speed),
      spin: new THREE.Vector3(...bp.spin), delayMs: bp.delayMs,
    };
  });
}

function buildGlassDomeAndShards(parent: THREE.Group, tracker: CrystalResourceTracker) {
  const intactDomeMat = tracker.trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xdff4ff, emissive: 0x4aa8e8, emissiveIntensity: 0.12, transparent: true, opacity: 0.34,
    roughness: 0.05, metalness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.04, reflectivity: 1.0, depthWrite: false,
  }));
  const intactDome = new THREE.Mesh(tracker.trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS, 44, 32)), intactDomeMat);
  intactDome.position.y = GLOBE_CENTER_Y;
  const rimHaloMat = tracker.trackMat(new THREE.SpriteMaterial({ map: tracker.trackTex(paintRimHaloTexture()), transparent: true, opacity: 0.82, depthWrite: false }));
  const rimHalo = new THREE.Sprite(rimHaloMat);
  rimHalo.position.set(0, GLOBE_CENTER_Y, 0.05);
  rimHalo.scale.set(GLOBE_RADIUS * 2.24, GLOBE_RADIUS * 2.24, 1);
  const crackSource = new THREE.IcosahedronGeometry(GLOBE_RADIUS + 0.018, 1);
  const crackEdges = tracker.trackGeo(new THREE.EdgesGeometry(crackSource));
  crackSource.dispose();
  const crackMat = tracker.trackMat(new THREE.LineBasicMaterial({ color: 0xfff2b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const crackLines = new THREE.LineSegments(crackEdges, crackMat);
  crackLines.position.y = GLOBE_CENTER_Y; crackLines.visible = false;
  parent.add(intactDome, rimHalo, crackLines);
  const glassShards = buildGlassShards(parent, tracker);
  return { intactDome, intactDomeMat, rimHalo, rimHaloMat, crackLines, crackMat, glassShards };
}

/**
 * Constructs the 3D Crystal Ball / Snow Globe stage scene with shatterable glass shards.
 */
export function buildCrystalBallScene(options: {
  initialWinner: Participant | null; maxAnisotropy: number; prefersReducedMotion: boolean;
  primaryHex?: string; accentHex?: string; confettiColorsHex?: string[]; ticketPalette?: TicketTexturePalette;
}): CrystalBallSceneHandles {
  const scene = new THREE.Scene();
  const tracker = createResourceTracker();
  scene.add(new THREE.HemisphereLight(0xfff9f0, 0x3a1019, 1.35));
  const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.85); keyLight.position.set(4.2, 6.4, 5.6); scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x9bdcff, 1.25); rimLight.position.set(-4.5, 4.2, 3.2); scene.add(rimLight);
  const warmBackLight = new THREE.DirectionalLight(0xffcf56, 0.95); warmBackLight.position.set(2.5, 3.0, -4.5); scene.add(warmBackLight);
  const coreLight = new THREE.PointLight(0xffe28a, 0.8, 9.5); coreLight.position.set(0, GLOBE_CENTER_Y, 0.4); scene.add(coreLight);

  const starGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(createStarShape(1, 0.45, 5), { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 }));
  starGeo.center();
  const globeAssembly = new THREE.Group(); scene.add(globeAssembly);
  const pedestalGroup = buildPedestal(globeAssembly, tracker, starGeo, parseHexInt(options.primaryHex, 0xe4b444));
  const dioramaGroup = buildMiniatureDiorama(globeAssembly, tracker, starGeo);
  const domeParts = buildGlassDomeAndShards(globeAssembly, tracker);
  const effects = buildSnowAndCelebrationEffects(scene, tracker, starGeo, options);

  return {
    scene, globeAssembly, pedestalGroup, dioramaGroup, coreLight, ...domeParts, ...effects,
    disposeResources: () => { effects.confettiPieces.forEach((p) => scene.remove(p.mesh)); tracker.disposeAll(); },
  };
}
