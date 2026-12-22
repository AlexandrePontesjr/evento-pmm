import * as THREE from "three";
import type { Participant } from "../FileUpload";
import {
  ACCENT_PROP_SPECS,
  BOX_BASE_Y,
  CONFETTI_COLORS,
  LID_REST_Y,
  MINI_BOX_SPECS,
  parseHexInt,
  type AccentPropItem,
  type ConfettiPiece,
  type MiniBoxItem,
  type MiniBoxSpec,
  type SparkleItem,
} from "./giftBoxSpecs";
import {
  buildPlushBow,
  createHeartShape,
  createRibbonTailGeometry,
  createRoundedBoxGeometry,
  createSatinBowLoopGeometry,
  createStarShape,
} from "./giftBoxGeometries";
import {
  paintGlowTexture,
  paintInteriorGlowTexture,
  paintLightBeamTexture,
  paintSparkleTexture,
  paintTicketTexture,
  type TicketTexturePalette,
} from "./giftBoxTextures";

export interface GiftBoxSceneHandles {
  scene: THREE.Scene;
  innerGlow: THREE.PointLight;
  shadowDisc: THREE.Mesh;
  boxGroup: THREE.Group;
  frontWallPivot: THREE.Group;
  backWallPivot: THREE.Group;
  leftWallPivot: THREE.Group;
  rightWallPivot: THREE.Group;
  lidGroup: THREE.Group;
  interiorGlowMat: THREE.MeshBasicMaterial;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  innerBeamMesh: THREE.Mesh;
  innerBeamMat: THREE.MeshBasicMaterial;
  miniBoxes: MiniBoxItem[];
  accentProps: AccentPropItem[];
  sparkles: SparkleItem[];
  glowMesh: THREE.Mesh;
  ticketMesh: THREE.Mesh;
  initialTicketTexture: THREE.CanvasTexture;
  confettiPieces: ConfettiPiece[];
  spawnConfetti: () => void;
  disposeResources: () => void;
}

interface ResourceTracker {
  trackGeo: <T extends THREE.BufferGeometry>(geo: T) => T;
  trackMat: <T extends THREE.Material>(mat: T) => T;
  trackTex: <T extends THREE.Texture>(tex: T) => T;
  disposeAll: () => void;
}

function createResourceTracker(): ResourceTracker {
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

function setupStageLights(scene: THREE.Scene): THREE.PointLight {
  scene.add(new THREE.HemisphereLight(0xfff9f0, 0x3b6782, 1.35));

  const keyLight = new THREE.DirectionalLight(0xfff8eb, 1.55);
  keyLight.position.set(4.0, 6.8, 5.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xcbeeff, 0.65);
  fillLight.position.set(-5.0, 3.2, 3.5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffcf56, 0.95);
  rimLight.position.set(-3.5, 4.0, -4.5);
  scene.add(rimLight);

  const innerGlow = new THREE.PointLight(0xffd447, 0, 9.0);
  innerGlow.position.set(0, BOX_BASE_Y + 0.95, 0.25);
  scene.add(innerGlow);
  return innerGlow;
}

function createWallPivot(
  boxGroup: THREE.Group,
  pos: [number, number, number],
  wallGeo: THREE.BufferGeometry,
  liningGeo: THREE.BufferGeometry,
  ribbonGeo: THREE.BufferGeometry,
  mats: { wall: THREE.Material; lining: THREE.Material; ribbon: THREE.Material },
  offsets: { lining: [number, number, number]; ribbon: [number, number, number] }
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(...pos);
  boxGroup.add(pivot);

  const wall = new THREE.Mesh(wallGeo, mats.wall);
  wall.position.y = 0.69;
  wall.castShadow = true;
  wall.receiveShadow = true;
  pivot.add(wall);

  const lining = new THREE.Mesh(liningGeo, mats.lining);
  lining.position.set(...offsets.lining);
  pivot.add(lining);

  const ribbon = new THREE.Mesh(ribbonGeo, mats.ribbon);
  ribbon.position.set(...offsets.ribbon);
  pivot.add(ribbon);
  return pivot;
}

function createBoxMaterials(tracker: ResourceTracker, colors: { boxColorHex?: string; ribbonColorHex?: string }) {
  const wallColor = new THREE.Color(parseHexInt(colors.boxColorHex, 0x1e7d86));
  const ribbonMain = new THREE.Color(parseHexInt(colors.ribbonColorHex, 0xffc845));
  return {
    wall: tracker.trackMat(new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.3, metalness: 0.08 })),
    lid: tracker.trackMat(new THREE.MeshStandardMaterial({ color: wallColor.clone().offsetHSL(0, 0.02, 0.05), roughness: 0.28, metalness: 0.08 })),
    base: tracker.trackMat(new THREE.MeshStandardMaterial({ color: wallColor.clone().offsetHSL(0, 0, -0.07), roughness: 0.36, metalness: 0.08 })),
    lining: tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xffe9b0, roughness: 0.42, metalness: 0.06 })),
    ribbon: tracker.trackMat(new THREE.MeshStandardMaterial({ color: ribbonMain, roughness: 0.22, metalness: 0.24 })),
    ribbonAccent: tracker.trackMat(new THREE.MeshStandardMaterial({ color: ribbonMain.clone().offsetHSL(0, 0, 0.12), roughness: 0.2, metalness: 0.28 })),
    interiorGlow: tracker.trackMat(new THREE.MeshBasicMaterial({ map: tracker.trackTex(paintInteriorGlowTexture()), transparent: true, opacity: 0 })),
  };
}

function buildFourWalls(
  boxGroup: THREE.Group,
  tracker: ResourceTracker,
  mats: ReturnType<typeof createBoxMaterials>,
  emblemStarGeo: THREE.BufferGeometry
) {
  const wallFB = tracker.trackGeo(createRoundedBoxGeometry(1.96, 1.38, 0.14, 0.045, 2));
  const wallLR = tracker.trackGeo(createRoundedBoxGeometry(0.14, 1.38, 1.8, 0.045, 2));
  const linFB = tracker.trackGeo(new THREE.BoxGeometry(1.7, 1.2, 0.02));
  const linLR = tracker.trackGeo(new THREE.BoxGeometry(0.02, 1.2, 1.64));
  const ribFB = tracker.trackGeo(createRoundedBoxGeometry(0.34, 1.4, 0.16, 0.03, 2));
  const ribLR = tracker.trackGeo(createRoundedBoxGeometry(0.16, 1.4, 0.34, 0.03, 2));

  const frontWallPivot = createWallPivot(boxGroup, [0, -0.75, 0.91], wallFB, linFB, ribFB, mats, { lining: [0, 0.69, -0.072], ribbon: [0, 0.69, 0.01] });
  const badge = new THREE.Mesh(emblemStarGeo, mats.ribbonAccent);
  badge.scale.setScalar(0.24);
  badge.position.set(0, 0.69, 0.115);
  frontWallPivot.add(badge);

  return {
    frontWallPivot,
    backWallPivot: createWallPivot(boxGroup, [0, -0.75, -0.91], wallFB, linFB, ribFB, mats, { lining: [0, 0.69, 0.072], ribbon: [0, 0.69, -0.01] }),
    leftWallPivot: createWallPivot(boxGroup, [-0.91, -0.75, 0], wallLR, linLR, ribLR, mats, { lining: [0.072, 0.69, 0], ribbon: [-0.01, 0.69, 0] }),
    rightWallPivot: createWallPivot(boxGroup, [0.91, -0.75, 0], wallLR, linLR, ribLR, mats, { lining: [-0.072, 0.69, 0], ribbon: [0.01, 0.69, 0] }),
  };
}

function buildMainBoxAndLid(
  scene: THREE.Scene,
  tracker: ResourceTracker,
  bowGeos: { loopGeo: THREE.BufferGeometry; tailGeo: THREE.BufferGeometry; knotGeo: THREE.BufferGeometry },
  emblemStarGeo: THREE.BufferGeometry,
  colors: { boxColorHex?: string; ribbonColorHex?: string }
) {
  const mats = createBoxMaterials(tracker, colors);
  const boxGroup = new THREE.Group();
  boxGroup.position.y = BOX_BASE_Y;
  scene.add(boxGroup);

  const plinth = new THREE.Mesh(tracker.trackGeo(createRoundedBoxGeometry(2.0, 0.14, 2.0, 0.05, 2)), mats.base);
  plinth.position.y = -0.82;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  boxGroup.add(plinth);

  const interiorGeo = tracker.trackGeo(new THREE.PlaneGeometry(1.76, 1.76));
  const interior = new THREE.Mesh(interiorGeo, tracker.trackMat(new THREE.MeshStandardMaterial({ color: 0xf7d070, roughness: 0.45 })));
  interior.rotation.x = -Math.PI / 2;
  interior.position.y = -0.742;
  boxGroup.add(interior);

  const interiorGlow = new THREE.Mesh(interiorGeo, mats.interiorGlow);
  interiorGlow.rotation.x = -Math.PI / 2;
  interiorGlow.position.y = -0.735;
  boxGroup.add(interiorGlow);

  const walls = buildFourWalls(boxGroup, tracker, mats, emblemStarGeo);
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, LID_REST_Y, 0);
  boxGroup.add(lidGroup);
  const lidMesh = new THREE.Mesh(tracker.trackGeo(createRoundedBoxGeometry(2.14, 0.38, 2.14, 0.08, 3)), mats.lid);
  lidMesh.castShadow = true;
  lidGroup.add(lidMesh);
  lidGroup.add(new THREE.Mesh(tracker.trackGeo(createRoundedBoxGeometry(2.19, 0.41, 0.36, 0.04, 2)), mats.ribbon));
  lidGroup.add(new THREE.Mesh(tracker.trackGeo(createRoundedBoxGeometry(0.36, 0.41, 2.19, 0.04, 2)), mats.ribbon));
  const mainBow = buildPlushBow(bowGeos, mats.ribbon, mats.ribbonAccent, 1.08, true);
  mainBow.position.set(0, 0.22, 0);
  lidGroup.add(mainBow);

  return { boxGroup, ...walls, lidGroup, interiorGlowMat: mats.interiorGlow };
}

function buildLightBeams(scene: THREE.Scene, tracker: ResourceTracker) {
  const beamTex = tracker.trackTex(paintLightBeamTexture());
  const beamGeo = tracker.trackGeo(new THREE.CylinderGeometry(3.2, 0.85, 4.7, 28, 1, true));
  beamGeo.translate(0, 2.35, 0);
  const beamMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, BOX_BASE_Y - 0.72, 0);
  beamMesh.visible = false;
  scene.add(beamMesh);

  const innerBeamGeo = tracker.trackGeo(new THREE.CylinderGeometry(1.65, 0.58, 3.6, 20, 1, true));
  innerBeamGeo.translate(0, 1.8, 0);
  const innerBeamMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0xffe066,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const innerBeamMesh = new THREE.Mesh(innerBeamGeo, innerBeamMat);
  innerBeamMesh.position.set(0, BOX_BASE_Y - 0.72, 0);
  innerBeamMesh.visible = false;
  scene.add(innerBeamMesh);

  return { beamMesh, beamMat, innerBeamMesh, innerBeamMat };
}

function createMatGetter(tracker: ResourceTracker) {
  const cache = new Map<number, THREE.MeshStandardMaterial>();
  return (hex: number, metalness = 0.08, roughness = 0.34) => {
    const key = hex * 10 + Math.round(metalness * 10);
    let mat = cache.get(key);
    if (!mat) {
      mat = tracker.trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness }));
      cache.set(key, mat);
    }
    return mat;
  };
}

function createSingleMiniBoxMesh(
  spec: MiniBoxSpec,
  geos: {
    body: THREE.BufferGeometry;
    lid: THREE.BufferGeometry;
    ribX: THREE.BufferGeometry;
    ribZ: THREE.BufferGeometry;
    lidRibX: THREE.BufferGeometry;
    lidRibZ: THREE.BufferGeometry;
  },
  getStdMat: ReturnType<typeof createMatGetter>,
  bowGeos: { loopGeo: THREE.BufferGeometry; tailGeo: THREE.BufferGeometry; knotGeo: THREE.BufferGeometry },
  emblemStarGeo: THREE.BufferGeometry,
  emblemHeartGeo: THREE.BufferGeometry
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = getStdMat(spec.boxColor, 0.05, 0.36);
  const lidMat = getStdMat(spec.lidColor ?? spec.boxColor, 0.05, 0.32);
  const ribMat = getStdMat(spec.ribbonColor, 0.22, 0.24);
  for (const [geo, mat, y] of [
    [geos.body, bodyMat, -0.08], [geos.ribX, ribMat, -0.08], [geos.ribZ, ribMat, -0.08],
    [geos.lid, lidMat, 0.39], [geos.lidRibX, ribMat, 0.39], [geos.lidRibZ, ribMat, 0.39],
  ] as const) {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    group.add(m);
  }
  const bow = buildPlushBow(bowGeos, ribMat, null, 0.52, false);
  bow.position.y = 0.51;
  group.add(bow);
  if (spec.emblem) {
    const em = new THREE.Mesh(
      spec.emblem === "star" ? emblemStarGeo : emblemHeartGeo,
      getStdMat(spec.emblemColor ?? 0xffd447, 0.28, 0.22)
    );
    em.scale.setScalar(spec.emblem === "star" ? 0.22 : 0.21);
    em.position.set(0, -0.08, 0.5);
    group.add(em);
  }
  return group;
}

function buildMiniBoxes(
  scene: THREE.Scene,
  tracker: ResourceTracker,
  getStdMat: ReturnType<typeof createMatGetter>,
  bowGeos: { loopGeo: THREE.BufferGeometry; tailGeo: THREE.BufferGeometry; knotGeo: THREE.BufferGeometry },
  emblemStarGeo: THREE.BufferGeometry,
  emblemHeartGeo: THREE.BufferGeometry
): MiniBoxItem[] {
  const geos = {
    body: tracker.trackGeo(createRoundedBoxGeometry(0.92, 0.76, 0.92, 0.07, 2)),
    lid: tracker.trackGeo(createRoundedBoxGeometry(1.02, 0.24, 1.02, 0.06, 2)),
    ribX: tracker.trackGeo(createRoundedBoxGeometry(0.96, 0.78, 0.17, 0.025, 2)),
    ribZ: tracker.trackGeo(createRoundedBoxGeometry(0.17, 0.78, 0.96, 0.025, 2)),
    lidRibX: tracker.trackGeo(createRoundedBoxGeometry(1.05, 0.26, 0.18, 0.025, 2)),
    lidRibZ: tracker.trackGeo(createRoundedBoxGeometry(0.18, 0.26, 1.05, 0.025, 2)),
  };

  return MINI_BOX_SPECS.map((spec: MiniBoxSpec, idx) => {
    const group = createSingleMiniBoxMesh(spec, geos, getStdMat, bowGeos, emblemStarGeo, emblemHeartGeo);
    group.visible = false;
    scene.add(group);
    const dirSign = spec.target[0] >= 0 ? 1 : -1;
    return {
      group,
      targetPos: new THREE.Vector3(...spec.target),
      targetRot: new THREE.Euler(...spec.rot),
      targetScale: spec.scale,
      delayMs: spec.delayMs,
      durationMs: 760 + (idx % 4) * 75,
      arcLift: spec.arcLift,
      spinX: (idx % 2 === 0 ? 1 : -1) * (1.45 + (idx % 3) * 0.4),
      spinY: dirSign * (3.1 + (idx % 3) * 0.65),
      spinZ: -dirSign * (1.1 + (idx % 2) * 0.45),
      bobSpeed: 2.35 + (idx % 5) * 0.32,
      bobAmp: 0.145 + (idx % 3) * 0.032,
      bobPhase: idx * 0.85,
    };
  });
}

function buildSparkles(scene: THREE.Scene, tracker: ResourceTracker): SparkleItem[] {
  const sparkleTex = tracker.trackTex(paintSparkleTexture());
  const sparkleGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.28, 0.28));
  return Array.from({ length: 36 }, (_, idx) => {
    const mat = tracker.trackMat(
      new THREE.MeshBasicMaterial({ map: sparkleTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    const mesh = new THREE.Mesh(sparkleGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    const angle = (idx / 36) * Math.PI * 2 + (idx % 3) * 0.45;
    const radius = 0.25 + (idx % 6) * 0.34;
    return {
      mesh,
      mat,
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius * 0.72,
      yOffset: (idx / 36) * 3.8,
      speed: 1.05 + (idx % 5) * 0.22,
      maxHeight: 3.7 + (idx % 3) * 0.4,
      baseScale: 0.62 + (idx % 4) * 0.24,
      phase: idx * 0.65,
    };
  });
}

function buildSparklesAndProps(
  scene: THREE.Scene,
  tracker: ResourceTracker,
  getStdMat: ReturnType<typeof createMatGetter>,
  emblemStarGeo: THREE.BufferGeometry
) {
  const orbGeo = tracker.trackGeo(new THREE.SphereGeometry(1, 18, 18));
  const accentProps: AccentPropItem[] = ACCENT_PROP_SPECS.map((spec, idx) => {
    const mesh = new THREE.Mesh(
      spec.kind === "star" ? emblemStarGeo : orbGeo,
      getStdMat(spec.color, spec.kind === "star" ? 0.32 : 0.18, 0.22)
    );
    mesh.visible = false;
    scene.add(mesh);
    return {
      mesh,
      targetPos: new THREE.Vector3(...spec.target),
      targetScale: spec.scale,
      delayMs: spec.delayMs,
      durationMs: 720 + (idx % 3) * 80,
      arcLift: 0.55 + (idx % 3) * 0.14,
      bobSpeed: 2.75 + (idx % 4) * 0.35,
      bobPhase: idx * 1.1,
      spinSpeed: spec.kind === "star" ? (idx % 2 === 0 ? 2.5 : -2.5) : 0,
    };
  });

  return { accentProps, sparkles: buildSparkles(scene, tracker) };
}

function buildConfettiSystem(
  scene: THREE.Scene,
  tracker: ResourceTracker,
  prefersReducedMotion: boolean,
  confettiColorsHex?: string[]
) {
  const confettiPieces: ConfettiPiece[] = [];
  const confettiGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.14, 0.085));
  const activeColors =
    confettiColorsHex && confettiColorsHex.length >= 2
      ? confettiColorsHex.map((h, i) => parseHexInt(h, CONFETTI_COLORS[i % CONFETTI_COLORS.length]))
      : CONFETTI_COLORS;
  const confettiMats = activeColors.map((c) => tracker.trackMat(new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })));

  const spawnConfetti = () => {
    confettiPieces.forEach((p) => scene.remove(p.mesh));
    confettiPieces.length = 0;
    if (prefersReducedMotion) return;
    for (let i = 0; i < 95; i++) {
      const mesh = new THREE.Mesh(confettiGeo, confettiMats[i % confettiMats.length]);
      mesh.position.set((Math.random() - 0.5) * 0.95, BOX_BASE_Y + 0.65 + Math.random() * 0.25, (Math.random() - 0.5) * 0.95);
      scene.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.032 + Math.random() * 0.095;
      confettiPieces.push({
        mesh, vx: Math.cos(angle) * spread, vy: 0.13 + Math.random() * 0.15, vz: Math.sin(angle) * spread,
        rx: (Math.random() - 0.5) * 0.3, ry: (Math.random() - 0.5) * 0.3, rz: (Math.random() - 0.5) * 0.3,
      });
    }
  };

  return { confettiPieces, spawnConfetti };
}

function buildTicketAndConfetti(
  scene: THREE.Scene,
  tracker: ResourceTracker,
  options: {
    initialWinner: Participant | null;
    maxAnisotropy: number;
    prefersReducedMotion: boolean;
    confettiColorsHex?: string[];
    ticketPalette?: TicketTexturePalette;
  }
) {
  const glowMesh = new THREE.Mesh(
    tracker.trackGeo(new THREE.PlaneGeometry(5.6, 3.2)),
    tracker.trackMat(new THREE.MeshBasicMaterial({ map: tracker.trackTex(paintGlowTexture()), transparent: true, depthWrite: false }))
  );
  glowMesh.visible = false;
  scene.add(glowMesh);

  const initialTicketTexture = paintTicketTexture(options.initialWinner, options.maxAnisotropy, options.ticketPalette);
  const sideColor = parseHexInt(options.ticketPalette?.borderHex, 0x18364a);
  const sideMat = tracker.trackMat(new THREE.MeshBasicMaterial({ color: sideColor, toneMapped: false }));
  const faceMat = tracker.trackMat(new THREE.MeshBasicMaterial({ map: initialTicketTexture, toneMapped: false }));
  const ticketMesh = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(3.55, 1.5, 0.06)), [
    sideMat, sideMat, sideMat, sideMat, faceMat, faceMat,
  ]);
  ticketMesh.position.set(0, BOX_BASE_Y + 0.3, 0);
  ticketMesh.visible = false;
  scene.add(ticketMesh);

  const { confettiPieces, spawnConfetti } = buildConfettiSystem(scene, tracker, options.prefersReducedMotion, options.confettiColorsHex);
  return { glowMesh, ticketMesh, initialTicketTexture, confettiPieces, spawnConfetti };
}

/**
 * Constructs the full Three.js GiftBox stage scene and returns animated handles + teardown helper.
 */
export function buildGiftBoxScene(options: {
  initialWinner: Participant | null;
  maxAnisotropy: number;
  prefersReducedMotion: boolean;
  boxColorHex?: string;
  ribbonColorHex?: string;
  confettiColorsHex?: string[];
  ticketPalette?: TicketTexturePalette;
}): GiftBoxSceneHandles {
  const scene = new THREE.Scene();
  const tracker = createResourceTracker();
  const innerGlow = setupStageLights(scene);

  const shadowDisc = new THREE.Mesh(
    tracker.trackGeo(new THREE.CircleGeometry(1.92, 36)),
    tracker.trackMat(new THREE.MeshBasicMaterial({ color: 0x18364a, transparent: true, opacity: 0.14 }))
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = BOX_BASE_Y - 0.92;
  scene.add(shadowDisc);

  const bowGeos = {
    loopGeo: tracker.trackGeo(createSatinBowLoopGeometry()),
    tailGeo: tracker.trackGeo(createRibbonTailGeometry()),
    knotGeo: tracker.trackGeo(createRoundedBoxGeometry(0.24, 0.2, 0.24, 0.08, 3)),
  };
  const extrudeOpts = { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 };
  const emblemStarGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(createStarShape(1, 0.45, 5), extrudeOpts));
  emblemStarGeo.center();
  const emblemHeartGeo = tracker.trackGeo(new THREE.ExtrudeGeometry(createHeartShape(1), extrudeOpts));
  emblemHeartGeo.center();

  const getStdMat = createMatGetter(tracker);
  const mainBox = buildMainBoxAndLid(scene, tracker, bowGeos, emblemStarGeo, options);
  const beams = buildLightBeams(scene, tracker);
  const miniBoxes = buildMiniBoxes(scene, tracker, getStdMat, bowGeos, emblemStarGeo, emblemHeartGeo);
  const { accentProps, sparkles } = buildSparklesAndProps(scene, tracker, getStdMat, emblemStarGeo);
  const ticketAndConfetti = buildTicketAndConfetti(scene, tracker, options);

  return {
    scene, innerGlow, shadowDisc, ...mainBox, ...beams, miniBoxes, accentProps, sparkles, ...ticketAndConfetti,
    disposeResources: () => {
      ticketAndConfetti.confettiPieces.forEach((p) => scene.remove(p.mesh));
      tracker.disposeAll();
    },
  };
}
