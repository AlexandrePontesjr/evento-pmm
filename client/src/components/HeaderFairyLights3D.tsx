import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

interface HeaderFairyLights3DProps {
  isDrawing?: boolean;
  colorsHex?: string[];
  className?: string;
}

interface BulbPalette {
  base: number;
  lit: number;
  emissive: number;
  glowCss: string;
  coreCss: string;
}

const BULB_PALETTES: BulbPalette[] = [
  {
    base: 0x185c66,
    lit: 0x4ae0ee,
    emissive: 0x1fc0d2,
    glowCss: "rgba(24, 168, 184, 0.94)",
    coreCss: "rgba(225, 253, 255, 1)",
  },
  {
    base: 0xd0961e,
    lit: 0xfff08a,
    emissive: 0xffc633,
    glowCss: "rgba(246, 184, 34, 0.96)",
    coreCss: "rgba(255, 253, 224, 1)",
  },
  {
    base: 0xcc465c,
    lit: 0xff8da2,
    emissive: 0xf74e6c,
    glowCss: "rgba(240, 76, 106, 0.94)",
    coreCss: "rgba(255, 232, 238, 1)",
  },
  {
    base: 0x3b9aa3,
    lit: 0x8ef3fa,
    emissive: 0x4cd4df,
    glowCss: "rgba(74, 204, 216, 0.94)",
    coreCss: "rgba(232, 254, 255, 1)",
  },
];

function createGlowTexture(glowCss: string, coreCss: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, coreCss);
    grad.addColorStop(0.24, glowCss);
    grad.addColorStop(0.58, glowCss.replace(/[\d.]+\)$/, "0.28)"));
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createSparkleTexture(): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);

    const drawRay = (rx: number, ry: number) => {
      ctx.beginPath();
      ctx.moveTo(c, c - ry);
      ctx.quadraticCurveTo(c + rx * 0.2, c - ry * 0.2, c + rx, c);
      ctx.quadraticCurveTo(c + rx * 0.2, c + ry * 0.2, c, c + ry);
      ctx.quadraticCurveTo(c - rx * 0.2, c + ry * 0.2, c - rx, c);
      ctx.quadraticCurveTo(c - rx * 0.2, c - ry * 0.2, c, c - ry);
      ctx.closePath();
      ctx.fill();
    };

    const grad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.9);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.45, "rgba(255, 250, 220, 0.85)");
    grad.addColorStop(1, "rgba(255, 250, 220, 0)");
    ctx.fillStyle = grad;
    drawRay(c * 0.88, c * 0.88);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createBulbLatheGeometry(): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.08, 0.018),
    new THREE.Vector2(0.135, 0.075),
    new THREE.Vector2(0.182, 0.168),
    new THREE.Vector2(0.178, 0.26),
    new THREE.Vector2(0.128, 0.34),
    new THREE.Vector2(0.056, 0.398),
    new THREE.Vector2(0.0, 0.422),
  ];
  return new THREE.LatheGeometry(points, 18);
}

interface BulbInstance {
  group: THREE.Group;
  bulbMesh: THREE.Mesh;
  bulbMat: THREE.MeshPhysicalMaterial;
  coreMat: THREE.MeshBasicMaterial;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  sparkleSprite: THREE.Sprite;
  sparkleMat: THREE.SpriteMaterial;
  baseColor: THREE.Color;
  litColor: THREE.Color;
  baseRotZ: number;
  index: number;
  phaseOffset: number;
}

const DEFAULT_FAIRY_KEY = "#1fc0d2,#ffc633,#f74e6c,#4cd4df";

function buildBulbPalettesFromHex(colorsHex?: string[]): BulbPalette[] {
  if (!colorsHex || colorsHex.length < 2) return BULB_PALETTES;
  const valid = colorsHex.filter((c) => /^#[0-9a-fA-F]{6}$/.test(c));
  if (valid.length < 2) return BULB_PALETTES;
  if (valid.map((c) => c.toLowerCase()).join(",") === DEFAULT_FAIRY_KEY) {
    return BULB_PALETTES;
  }

  return valid.map((hex) => {
    const emissiveCol = new THREE.Color(hex);
    const baseCol = emissiveCol.clone().multiplyScalar(0.55);
    const litCol = emissiveCol.clone().lerp(new THREE.Color(0xffffff), 0.42);
    const r = Math.round(emissiveCol.r * 255);
    const g = Math.round(emissiveCol.g * 255);
    const b = Math.round(emissiveCol.b * 255);
    const cr = Math.round(litCol.r * 255);
    const cg = Math.round(litCol.g * 255);
    const cb = Math.round(litCol.b * 255);
    return {
      base: baseCol.getHex(),
      lit: litCol.getHex(),
      emissive: emissiveCol.getHex(),
      glowCss: `rgba(${r}, ${g}, ${b}, 0.94)`,
      coreCss: `rgba(${cr}, ${cg}, ${cb}, 1)`,
    };
  });
}

export default function HeaderFairyLights3D({
  isDrawing = false,
  colorsHex,
  className = "",
}: HeaderFairyLights3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(isDrawing);
  const [fallback, setFallback] = useState(false);
  const colorsKey = colorsHex?.join(",") ?? "";

  useEffect(() => {
    isDrawingRef.current = isDrawing;
  }, [isDrawing]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const activePalettes = buildBulbPalettesFromHex(colorsHex);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFallback(true);
      return;
    }

    const width = container.clientWidth || 260;
    const height = container.clientHeight || 40;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(22, width / height, 0.1, 100);

    const fitCamera = (w: number, h: number) => {
      const aspect = Math.max(w / Math.max(h, 1), 1);
      camera.aspect = aspect;
      const halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const targetHeight = 1.9;
      const targetWidth = 11.4;
      const zForHeight = (targetHeight * 0.5) / halfFovTan;
      const zForWidth = (targetWidth * 0.5) / (halfFovTan * aspect);
      camera.position.set(0, -0.02, Math.max(zForHeight, zForWidth));
      camera.lookAt(0, -0.02, 0);
      camera.updateProjectionMatrix();
    };
    fitCamera(width, height);

    const ambientLight = new THREE.AmbientLight(0xfffaf0, 1.85);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
    keyLight.position.set(4, 7, 10);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffe6b3, 0.9);
    fillLight.position.set(-5, -4, 7);
    scene.add(fillLight);

    const strandGroup = new THREE.Group();
    scene.add(strandGroup);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    // Wavy golden cord matching Suggestion 3 silhouette in 3D
    const spanX = 9.8;
    const waveCycles = 4;
    const waveAmpY = 0.21;
    const waveAmpZ = 0.12;
    const curvePoints: THREE.Vector3[] = [];
    const sampleCount = 64;

    for (let i = 0; i <= sampleCount; i++) {
      const u = i / sampleCount;
      const x = (u - 0.5) * spanX;
      const theta = u * Math.PI * 2 * waveCycles;
      const y = Math.sin(theta) * waveAmpY;
      const z = Math.cos(theta) * waveAmpZ;
      curvePoints.push(new THREE.Vector3(x, y, z));
    }

    const cordCurve = new THREE.CatmullRomCurve3(curvePoints);
    const cordGeometry = new THREE.TubeGeometry(cordCurve, 112, 0.068, 12, false);
    const cordMaterial = new THREE.MeshStandardMaterial({
      color: 0xe8b53f,
      roughness: 0.32,
      metalness: 0.34,
      emissive: 0x855a0e,
      emissiveIntensity: 0.16,
    });
    geometries.push(cordGeometry);
    materials.push(cordMaterial);

    const cordMesh = new THREE.Mesh(cordGeometry, cordMaterial);
    strandGroup.add(cordMesh);

    // Rounded end caps on the golden cord
    const capGeo = new THREE.SphereGeometry(0.07, 12, 12);
    geometries.push(capGeo);
    const startCap = new THREE.Mesh(capGeo, cordMaterial);
    startCap.position.copy(cordCurve.getPointAt(0));
    const endCap = new THREE.Mesh(capGeo, cordMaterial);
    endCap.position.copy(cordCurve.getPointAt(1));
    strandGroup.add(startCap, endCap);

    // Shared bulb geometries & textures
    const socketGeo = new THREE.CylinderGeometry(0.068, 0.082, 0.13, 12);
    const brassRingGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.036, 12);
    const bulbGeo = createBulbLatheGeometry();
    const coreGeo = new THREE.SphereGeometry(0.072, 10, 10);
    geometries.push(socketGeo, brassRingGeo, bulbGeo, coreGeo);

    const socketMat = new THREE.MeshStandardMaterial({
      color: 0x17434b,
      roughness: 0.45,
      metalness: 0.25,
    });
    const brassRingMat = new THREE.MeshStandardMaterial({
      color: 0xc4932a,
      roughness: 0.28,
      metalness: 0.65,
    });
    materials.push(socketMat, brassRingMat);

    const glowTextures = activePalettes.map((p) => {
      const tex = createGlowTexture(p.glowCss, p.coreCss);
      textures.push(tex);
      return tex;
    });
    const sparkleTex = createSparkleTexture();
    textures.push(sparkleTex);

    const bulbCount = 12;
    const bulbs: BulbInstance[] = [];

    for (let i = 0; i < bulbCount; i++) {
      const u = 0.055 + (i / (bulbCount - 1)) * 0.89;
      const pos = cordCurve.getPointAt(u);
      const tangent = cordCurve.getTangentAt(u).normalize();
      const paletteIndex = i % activePalettes.length;
      const palette = activePalettes[paletteIndex];

      // Alternate bulbs pointing outward from crests/troughs for balanced festive garland rhythm
      const pointUp = pos.y >= 0;
      const slopeAngle = Math.atan2(tangent.y, tangent.x);
      const baseRotZ = pointUp
        ? slopeAngle * 0.42 + (i % 2 === 0 ? 0.12 : -0.12)
        : Math.PI + slopeAngle * 0.42 + (i % 2 === 0 ? -0.12 : 0.12);

      const group = new THREE.Group();
      group.position.copy(pos);
      group.position.z += 0.03;
      group.rotation.z = baseRotZ;

      const socket = new THREE.Mesh(socketGeo, socketMat);
      socket.position.y = 0.065;
      group.add(socket);

      const brassRing = new THREE.Mesh(brassRingGeo, brassRingMat);
      brassRing.position.y = 0.125;
      group.add(brassRing);

      const baseColor = new THREE.Color(palette.base);
      const litColor = new THREE.Color(palette.lit);

      const bulbMat = new THREE.MeshPhysicalMaterial({
        color: baseColor.clone(),
        emissive: new THREE.Color(palette.emissive),
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
      });
      materials.push(bulbMat);

      const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
      bulbMesh.position.y = 0.13;
      group.add(bulbMesh);

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfffef4,
        transparent: true,
        opacity: 0.3,
      });
      materials.push(coreMat);

      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.position.y = 0.285;
      group.add(coreMesh);

      const glowMat = new THREE.SpriteMaterial({
        map: glowTextures[paletteIndex],
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      materials.push(glowMat);

      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.position.set(0, 0.31, 0.08);
      glowSprite.scale.set(0.65, 0.65, 1);
      group.add(glowSprite);

      const sparkleMat = new THREE.SpriteMaterial({
        map: sparkleTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      materials.push(sparkleMat);

      const sparkleSprite = new THREE.Sprite(sparkleMat);
      sparkleSprite.position.set(0, 0.34, 0.14);
      sparkleSprite.scale.set(0.42, 0.42, 1);
      group.add(sparkleSprite);

      strandGroup.add(group);

      bulbs.push({
        group,
        bulbMesh,
        bulbMat,
        coreMat,
        glowSprite,
        glowMat,
        sparkleSprite,
        sparkleMat,
        baseColor,
        litColor,
        baseRotZ,
        index: i,
        phaseOffset: (i * 1.37) % (Math.PI * 2),
      });
    }

    const applyBulbIntensity = (bulb: BulbInstance, intensity: number, elapsed: number) => {
      const t = THREE.MathUtils.clamp(intensity, 0, 1);

      bulb.bulbMat.color.lerpColors(bulb.baseColor, bulb.litColor, t);
      bulb.bulbMat.emissiveIntensity = 0.16 + t * 1.65;
      bulb.coreMat.opacity = 0.14 + t * 0.86;

      const scaleBoost = 1 + t * 0.14;
      bulb.bulbMesh.scale.set(scaleBoost, 1 + t * 0.1, scaleBoost);

      const glowSize = 0.52 + t * 0.86;
      bulb.glowSprite.scale.set(glowSize, glowSize, 1);
      bulb.glowMat.opacity = 0.14 + t * 0.86;

      const sparkleLevel = Math.max(0, (t - 0.6) / 0.4);
      bulb.sparkleMat.opacity = sparkleLevel * 0.96;
      const sparkleSize = 0.32 + sparkleLevel * 0.44;
      bulb.sparkleSprite.scale.set(sparkleSize, sparkleSize, 1);
      bulb.sparkleMat.rotation = elapsed * 0.9 + bulb.index * 0.7;
    };

    const computePatternIntensity = (index: number, phaseOffset: number, time: number): number => {
      const cycleDuration = 4.6;
      const modeFloat = (time / cycleDuration) % 3;
      const modeA = Math.floor(modeFloat);
      const modeB = (modeA + 1) % 3;
      const frac = modeFloat - modeA;
      const blend = frac > 0.84 ? (frac - 0.84) / 0.16 : 0;

      const evalMode = (mode: number) => {
        if (mode === 0) {
          // Classic alternating blink (even / odd)
          const beat = Math.sin(time * 5.2 + (index % 2 === 0 ? 0 : Math.PI));
          return THREE.MathUtils.smoothstep(beat, -0.35, 0.55);
        }
        if (mode === 1) {
          // Chasing wave sweeping back and forth
          const sweepPos = ((Math.sin(time * 2.1) + 1) * 0.5) * (bulbCount - 1);
          const dist = Math.abs(index - sweepPos);
          const wave = Math.max(0, 1 - dist / 2.6);
          return 0.12 + wave * wave * 0.88;
        }
        // Festive organic twinkle
        const s1 = Math.sin(time * 4.4 + phaseOffset * 2.1);
        const s2 = Math.cos(time * 2.9 + index * 1.15);
        return THREE.MathUtils.clamp(0.15 + Math.pow(Math.max(0, (s1 * 0.65 + s2 * 0.35 + 1) * 0.5), 2.1) * 0.9, 0, 1);
      };

      const valA = evalMode(modeA);
      if (blend <= 0) return valA;
      const valB = evalMode(modeB);
      return THREE.MathUtils.lerp(valA, valB, blend);
    };

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let isDisposed = false;
    let rafId = 0;
    let simTime = 0;
    let lastNow = performance.now();

    if (prefersReducedMotion) {
      for (const bulb of bulbs) {
        applyBulbIntensity(bulb, bulb.index % 2 === 0 ? 0.85 : 0.45, 0);
      }
      renderer.render(scene, camera);
    } else {
      const animate = (now: number) => {
        if (isDisposed) return;
        rafId = window.requestAnimationFrame(animate);

        const delta = Math.min((now - lastNow) / 1000, 0.05);
        lastNow = now;
        const speed = isDrawingRef.current ? 1.85 : 1.0;
        simTime += delta * speed;

        strandGroup.rotation.x = Math.sin(simTime * 1.3) * 0.06;

        for (const bulb of bulbs) {
          const intensity = computePatternIntensity(bulb.index, bulb.phaseOffset, simTime);
          applyBulbIntensity(bulb, intensity, simTime);
          bulb.group.rotation.z =
            bulb.baseRotZ + Math.sin(simTime * 2.2 + bulb.phaseOffset) * 0.045;
        }

        renderer.render(scene, camera);
      };
      rafId = window.requestAnimationFrame(animate);
    }

    const handleResize = () => {
      if (!container || isDisposed) return;
      const nextW = container.clientWidth || 260;
      const nextH = container.clientHeight || 40;
      fitCamera(nextW, nextH);
      renderer.setSize(nextW, nextH);
      if (prefersReducedMotion) {
        renderer.render(scene, camera);
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [colorsKey]);

  if (fallback) {
    return (
      <svg
        viewBox="0 0 230 12"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={`block mx-auto w-[clamp(160px,36vw,240px)] h-3 qhd:w-[320px] qhd:h-4 uhd:w-[440px] uhd:h-5 ${className}`}
      >
        <path
          d="M2 6 Q16 -2 30 6 T58 6 T86 6 T114 6 T142 6 T170 6 T198 6 T228 6"
          fill="none"
          stroke="#e8b53f"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="header-fairy-lights-3d"
      className={`pointer-events-none select-none mx-auto -my-1.5 sm:-my-2 w-[clamp(210px,40vw,280px)] h-[32px] sm:h-[36px] qhd:w-[390px] qhd:h-[52px] uhd:w-[520px] uhd:h-[70px] ${className}`}
    />
  );
}
