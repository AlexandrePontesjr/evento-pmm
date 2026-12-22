import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { Sparkles, Snowflake } from "lucide-react";
import type { Participant } from "./FileUpload";
import type { GiftBoxState } from "./giftbox/giftBoxSpecs";
import { paintTicketTexture, type TicketTexturePalette } from "./giftbox/giftBoxTextures";
import { buildCrystalBallScene } from "./crystalball/crystalBallScene";
import { stepCrystalBallFrame } from "./crystalball/crystalBallAnimator";
import type { CrystalBallAnimState } from "./crystalball/crystalBallSpecs";

interface CrystalBallStage3DProps {
  state: GiftBoxState;
  winner: Participant | null;
  primaryHex?: string;
  accentHex?: string;
  confettiColorsHex?: string[];
  isDarkStage?: boolean;
  ticketPalette?: TicketTexturePalette;
}

function CrystalBallFallbackView({
  state,
  isDarkStage,
}: {
  state: GiftBoxState;
  isDarkStage: boolean;
}) {
  const isOpened = state === "opening" || state === "winner";
  return (
    <div
      className={`h-[clamp(205px,33dvh,340px)] sm:h-[clamp(250px,40dvh,440px)] 2xl:h-[clamp(290px,44dvh,470px)] qhd:h-[clamp(360px,48dvh,620px)] uhd:h-[clamp(500px,50dvh,860px)] flex flex-col items-center justify-center relative overflow-hidden ${
        isDarkStage
          ? "bg-[radial-gradient(circle_at_50%_62%,#8f1622_0%,#550810_52%,#2e0308_100%)] text-[#fff8eb]"
          : "bg-[radial-gradient(circle_at_50%_65%,#fff6df_0%,#f7e7c8_55%,#edd3a4_100%)] text-[#3b0b11]"
      }`}
    >
      <div
        className={`w-28 h-28 rounded-full border-4 border-[#e4b444] bg-[radial-gradient(circle_at_35%_30%,#e6f7ff_0%,#4b8ad1_58%,#163266_100%)] flex items-center justify-center shadow-[0_0_32px_rgba(142,214,255,0.55)] ${
          state === "spinning" ? "animate-rifa-shake" : isOpened ? "animate-rifa-pop" : ""
        }`}
      >
        {isOpened ? (
          <Sparkles className="w-12 h-12 text-[#ffe28a]" />
        ) : (
          <Snowflake className="w-12 h-12 text-white" />
        )}
      </div>
      <div className="w-24 h-5 -mt-2 rounded-b-xl bg-gradient-to-b from-[#7a121c] to-[#4c0810] border-2 border-[#e4b444]" />
    </div>
  );
}

interface CrystalSceneRefs {
  stateRef: MutableRefObject<GiftBoxState>;
  winnerRef: MutableRefObject<Participant | null>;
  ticketMeshRef: MutableRefObject<THREE.Mesh | null>;
  ticketTextureRef: MutableRefObject<THREE.CanvasTexture | null>;
  maxAnisotropyRef: MutableRefObject<number>;
  triggerConfettiRef: MutableRefObject<(() => void) | null>;
  confettiFiredRef: MutableRefObject<boolean>;
  stateEnteredAtRef: MutableRefObject<number>;
  burstStartedAtRef: MutableRefObject<number | null>;
  ticketPaletteRef: MutableRefObject<TicketTexturePalette | undefined>;
}

function createCrystalRenderer(container: HTMLDivElement): THREE.WebGLRenderer | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.display = "block";
  container.innerHTML = "";
  container.appendChild(renderer.domElement);
  return renderer;
}

function syncCrystalBallState(state: GiftBoxState, winner: Participant | null, refs: CrystalSceneRefs) {
  const prevState = refs.stateRef.current;
  refs.stateRef.current = state;
  refs.winnerRef.current = winner;
  if (state !== prevState) {
    const now = performance.now();
    refs.stateEnteredAtRef.current = now;
    if (state === "opening") { refs.burstStartedAtRef.current = now; refs.confettiFiredRef.current = false; }
    else if (state === "winner") { if (prevState !== "opening") refs.burstStartedAtRef.current = now - 2000; }
    else { refs.burstStartedAtRef.current = null; refs.confettiFiredRef.current = false; }
  }
  const shouldRefresh = (state === "opening" && prevState !== "opening") || (state === "winner" && prevState !== "opening" && prevState !== "winner");
  if (!shouldRefresh || !refs.ticketMeshRef.current) return;
  const nextTex = paintTicketTexture(winner, refs.maxAnisotropyRef.current, refs.ticketPaletteRef.current);
  const mats = refs.ticketMeshRef.current.material as THREE.Material[];
  refs.ticketTextureRef.current?.dispose();
  refs.ticketTextureRef.current = nextTex;
  (mats[4] as THREE.MeshBasicMaterial).map = nextTex;
  (mats[5] as THREE.MeshBasicMaterial).map = nextTex;
  mats[4].needsUpdate = true;
  mats[5].needsUpdate = true;
}

function setupCrystalResize(container: HTMLDivElement, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer) {
  const handleResize = () => {
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h;
    camera.position.z = THREE.MathUtils.clamp(Math.max(7.6, 6.9 / (2 * Math.tan(THREE.MathUtils.degToRad(20)) * camera.aspect)), 7.6, 10.6);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  handleResize();
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);
  return resizeObserver;
}

function mountCrystalBallCanvas(
  container: HTMLDivElement,
  refs: CrystalSceneRefs,
  opts: { primaryHex: string; accentHex: string; confettiColorsHex?: string[] }
): (() => void) | null {
  const renderer = createCrystalRenderer(container);
  if (!renderer) return null;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  refs.maxAnisotropyRef.current = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 1.45, 7.6);
  camera.lookAt(0, 0.72, 0);
  const handles = buildCrystalBallScene({
    initialWinner: refs.winnerRef.current, maxAnisotropy: refs.maxAnisotropyRef.current,
    prefersReducedMotion, primaryHex: opts.primaryHex, accentHex: opts.accentHex,
    confettiColorsHex: opts.confettiColorsHex, ticketPalette: refs.ticketPaletteRef.current,
  });
  refs.ticketMeshRef.current = handles.ticketMesh;
  refs.ticketTextureRef.current = handles.initialTicketTexture;
  refs.triggerConfettiRef.current = handles.spawnConfetti;
  const resizeObserver = setupCrystalResize(container, camera, renderer);
  const anim: CrystalBallAnimState = { shattered: false, glowIntensity: 0.85, swirlSpeed: 1 };
  let lastNow = performance.now();
  let rafId = 0;
  const animate = (now: number) => {
    const dt = Math.min((now - lastNow) * 0.001, 0.05);
    lastNow = now;
    stepCrystalBallFrame(handles, anim, {
      curState: refs.stateRef.current, now, dt, stateEnteredAt: refs.stateEnteredAtRef.current,
      burstStartedAt: refs.burstStartedAtRef.current, confettiFired: refs.confettiFiredRef.current,
      onFireConfetti: () => { refs.confettiFiredRef.current = true; refs.triggerConfettiRef.current?.(); },
      prefersReducedMotion,
    });
    renderer.render(handles.scene, camera);
    rafId = requestAnimationFrame(animate);
  };
  rafId = requestAnimationFrame(animate);
  return () => {
    cancelAnimationFrame(rafId); resizeObserver.disconnect(); handles.disposeResources();
    refs.ticketTextureRef.current?.dispose(); refs.ticketTextureRef.current = null; renderer.dispose();
  };
}

export default function CrystalBallStage3D({
  state, winner, primaryHex = "#e4b444", accentHex = "#8ed6ff", confettiColorsHex, isDarkStage = true, ticketPalette,
}: CrystalBallStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const refs: CrystalSceneRefs = {
    stateRef: useRef<GiftBoxState>(state), winnerRef: useRef<Participant | null>(winner),
    ticketMeshRef: useRef<THREE.Mesh | null>(null), ticketTextureRef: useRef<THREE.CanvasTexture | null>(null),
    maxAnisotropyRef: useRef<number>(1), triggerConfettiRef: useRef<(() => void) | null>(null),
    confettiFiredRef: useRef<boolean>(false), stateEnteredAtRef: useRef<number>(performance.now()),
    burstStartedAtRef: useRef<number | null>(null), ticketPaletteRef: useRef<TicketTexturePalette | undefined>(ticketPalette),
  };
  refs.ticketPaletteRef.current = ticketPalette;

  useEffect(() => { syncCrystalBallState(state, winner, refs); }, [state, winner]);
  const confettiKey = confettiColorsHex?.join(",") ?? "";
  const ticketPaletteKey = ticketPalette ? `${ticketPalette.borderHex}-${ticketPalette.accentHex}-${ticketPalette.stubStartHex}-${ticketPalette.stubEndHex}` : "";

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const cleanup = mountCrystalBallCanvas(container, refs, { primaryHex, accentHex, confettiColorsHex });
    if (!cleanup) { setWebglFailed(true); return; }
    return cleanup;
  }, [primaryHex, accentHex, confettiKey, ticketPaletteKey]);

  if (webglFailed) return <CrystalBallFallbackView state={state} isDarkStage={isDarkStage} />;
  return (
    <div
      ref={containerRef} data-testid="crystal-ball-stage-3d" aria-label="Bola de cristal 3D do sorteio"
      className={`h-[clamp(205px,33dvh,340px)] sm:h-[clamp(250px,40dvh,440px)] 2xl:h-[clamp(290px,44dvh,470px)] qhd:h-[clamp(360px,48dvh,620px)] uhd:h-[clamp(500px,50dvh,860px)] w-full ${isDarkStage ? "bg-[radial-gradient(circle_at_50%_58%,#961824_0%,#5c0811_52%,#2f0308_100%)]" : "bg-[radial-gradient(circle_at_50%_62%,#fff8e4_0%,#f8ebd0_52%,#ebd3a7_100%)]"}`}
    />
  );
}
