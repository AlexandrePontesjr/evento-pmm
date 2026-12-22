import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { Gift, Sparkles } from "lucide-react";
import type { Participant } from "./FileUpload";
import type { GiftBoxState } from "./giftbox/giftBoxSpecs";
import { paintTicketTexture, type TicketTexturePalette } from "./giftbox/giftBoxTextures";
import { buildGiftBoxScene } from "./giftbox/giftBoxScene";
import { stepGiftBoxFrame, type GiftBoxAnimState } from "./giftbox/giftBoxAnimator";

export type { GiftBoxState };

export type GiftBoxStageTone = "default" | "dark_crimson" | "warm_champagne" | "neon";

interface GiftBoxStageProps {
  state: GiftBoxState;
  winner: Participant | null;
  boxColorHex?: string;
  ribbonColorHex?: string;
  confettiColorsHex?: string[];
  stageTone?: GiftBoxStageTone;
  ticketPalette?: TicketTexturePalette;
}

const STAGE_TONE_BG: Record<GiftBoxStageTone, string> = {
  default: "bg-[radial-gradient(circle_at_50%_75%,#fff4d2_0%,#fdf6ec_46%,#e8f5f5_100%)]",
  dark_crimson: "bg-[radial-gradient(circle_at_50%_68%,#8f1622_0%,#560810_52%,#2d0308_100%)]",
  warm_champagne: "bg-[radial-gradient(circle_at_50%_70%,#fff8e4_0%,#f7e8ca_52%,#ead0a2_100%)]",
  neon: "bg-[radial-gradient(circle_at_50%_65%,#162447_0%,#0c1328_55%,#070b17_100%)]",
};

function GiftBoxFallbackView({ state }: { state: GiftBoxState }) {
  const isOpened = state === "opening" || state === "winner";
  return (
    <div className="h-[clamp(200px,33dvh,340px)] sm:h-[clamp(240px,38dvh,380px)] qhd:h-[clamp(320px,45dvh,560px)] uhd:h-[clamp(460px,48dvh,800px)] flex flex-col items-center justify-center relative overflow-hidden bg-gradient-to-b from-[#e4f5f4] via-[#fdf5ea] to-[#fffaf2] text-[#18364a]">
      {isOpened && (
        <div className="flex items-center gap-3 mb-3 animate-rifa-pop">
          <div className="w-10 h-10 rounded-xl bg-[#1e7880] border-2 border-[#18364a] flex items-center justify-center -rotate-12">
            <Gift className="w-5 h-5 text-[#ffd447]" />
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#f4909d] border-2 border-[#18364a] flex items-center justify-center -translate-y-2">
            <Sparkles className="w-6 h-6 text-[#18364a]" />
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#4f92c9] border-2 border-[#18364a] flex items-center justify-center rotate-12">
            <Gift className="w-5 h-5 text-[#ffc845]" />
          </div>
        </div>
      )}
      <div
        className={`w-24 h-24 rounded-2xl bg-[#1e7880] border-4 border-[#18364a] flex items-center justify-center shadow-[0_8px_0_#14525a] ${
          state === "spinning" ? "animate-rifa-shake" : ""
        }`}
      >
        <Gift className="w-12 h-12 text-[#ffc845]" />
      </div>
    </div>
  );
}

function createGiftBoxRenderer(container: HTMLDivElement): THREE.WebGLRenderer | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.display = "block";
  container.innerHTML = "";
  container.appendChild(renderer.domElement);
  return renderer;
}

interface MountSceneRefs {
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

function setupGiftBoxResize(
  container: HTMLDivElement,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer
): ResizeObserver {
  const handleResize = () => {
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h;
    const neededZ = 7.25 / (2 * Math.tan(THREE.MathUtils.degToRad(20)) * camera.aspect);
    camera.position.z = THREE.MathUtils.clamp(Math.max(8.1, neededZ), 8.1, 11.2);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  handleResize();
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);
  return resizeObserver;
}

function startGiftBoxLoop(
  handles: ReturnType<typeof buildGiftBoxScene>,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer,
  refs: MountSceneRefs,
  prefersReducedMotion: boolean
): () => void {
  const anim: GiftBoxAnimState = { wallOpenAngle: 0, shadowScale: 1, glowIntensity: 0 };
  let lastNow = performance.now();
  let rafId = 0;

  const animate = (now: number) => {
    const dt = Math.min((now - lastNow) * 0.001, 0.05);
    lastNow = now;
    stepGiftBoxFrame(handles, anim, {
      curState: refs.stateRef.current,
      now,
      dt,
      stateEnteredAt: refs.stateEnteredAtRef.current,
      burstStartedAt: refs.burstStartedAtRef.current,
      confettiFired: refs.confettiFiredRef.current,
      onFireConfetti: () => {
        refs.confettiFiredRef.current = true;
        refs.triggerConfettiRef.current?.();
      },
      prefersReducedMotion,
    });
    renderer.render(handles.scene, camera);
    rafId = requestAnimationFrame(animate);
  };
  rafId = requestAnimationFrame(animate);
  return () => cancelAnimationFrame(rafId);
}

function mountGiftBoxCanvas(
  container: HTMLDivElement,
  refs: MountSceneRefs,
  colors: {
    boxColorHex?: string;
    ribbonColorHex?: string;
    confettiColorsHex?: string[];
    ticketPalette?: TicketTexturePalette;
  }
): (() => void) | null {
  const renderer = createGiftBoxRenderer(container);
  if (!renderer) return null;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  refs.maxAnisotropyRef.current = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 1.96, 8.1);
  camera.lookAt(0, 0.96, 0);

  const handles = buildGiftBoxScene({
    initialWinner: refs.winnerRef.current,
    maxAnisotropy: refs.maxAnisotropyRef.current,
    prefersReducedMotion,
    ...colors,
  });
  refs.ticketMeshRef.current = handles.ticketMesh;
  refs.ticketTextureRef.current = handles.initialTicketTexture;
  refs.triggerConfettiRef.current = handles.spawnConfetti;

  const resizeObserver = setupGiftBoxResize(container, camera, renderer);
  const stopLoop = startGiftBoxLoop(handles, camera, renderer, refs, prefersReducedMotion);

  return () => {
    stopLoop();
    resizeObserver.disconnect();
    handles.disposeResources();
    refs.ticketTextureRef.current?.dispose();
    refs.ticketTextureRef.current = null;
    renderer.dispose();
  };
}

function syncGiftBoxTicketAndTiming(
  state: GiftBoxState,
  winner: Participant | null,
  refs: MountSceneRefs
) {
  const prevState = refs.stateRef.current;
  refs.stateRef.current = state;
  refs.winnerRef.current = winner;

  if (state !== prevState) {
    const now = performance.now();
    refs.stateEnteredAtRef.current = now;
    if (state === "opening") {
      refs.burstStartedAtRef.current = now;
      refs.confettiFiredRef.current = false;
    } else if (state === "winner") {
      if (prevState !== "opening") refs.burstStartedAtRef.current = now - 2000;
    } else {
      refs.burstStartedAtRef.current = null;
      refs.confettiFiredRef.current = false;
    }
  }

  const shouldRefreshTicket =
    (state === "opening" && prevState !== "opening") ||
    (state === "winner" && prevState !== "opening" && prevState !== "winner");
  if (!shouldRefreshTicket || !refs.ticketMeshRef.current) return;

  const nextTex = paintTicketTexture(winner, refs.maxAnisotropyRef.current, refs.ticketPaletteRef.current);
  const mats = refs.ticketMeshRef.current.material as THREE.Material[];
  refs.ticketTextureRef.current?.dispose();
  refs.ticketTextureRef.current = nextTex;
  (mats[4] as THREE.MeshBasicMaterial).map = nextTex;
  (mats[5] as THREE.MeshBasicMaterial).map = nextTex;
  mats[4].needsUpdate = true;
  mats[5].needsUpdate = true;
}

function useGiftBoxSceneRefs(state: GiftBoxState, winner: Participant | null, ticketPalette?: TicketTexturePalette): MountSceneRefs {
  const refs: MountSceneRefs = {
    stateRef: useRef<GiftBoxState>(state),
    winnerRef: useRef<Participant | null>(winner),
    ticketMeshRef: useRef<THREE.Mesh | null>(null),
    ticketTextureRef: useRef<THREE.CanvasTexture | null>(null),
    maxAnisotropyRef: useRef<number>(1),
    triggerConfettiRef: useRef<(() => void) | null>(null),
    confettiFiredRef: useRef<boolean>(false),
    stateEnteredAtRef: useRef<number>(performance.now()),
    burstStartedAtRef: useRef<number | null>(null),
    ticketPaletteRef: useRef<TicketTexturePalette | undefined>(ticketPalette),
  };
  refs.ticketPaletteRef.current = ticketPalette;
  return refs;
}

export default function GiftBoxStage(props: GiftBoxStageProps) {
  const { state, winner, boxColorHex, ribbonColorHex, confettiColorsHex, stageTone = "default", ticketPalette } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const refs = useGiftBoxSceneRefs(state, winner, ticketPalette);

  useEffect(() => { syncGiftBoxTicketAndTiming(state, winner, refs); }, [state, winner]);

  const confettiKey = confettiColorsHex?.join(",") ?? "";
  const ticketPaletteKey = ticketPalette
    ? `${ticketPalette.borderHex}-${ticketPalette.accentHex}-${ticketPalette.stubStartHex}-${ticketPalette.stubEndHex}`
    : "";

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const cleanup = mountGiftBoxCanvas(container, refs, { boxColorHex, ribbonColorHex, confettiColorsHex, ticketPalette: refs.ticketPaletteRef.current });
    if (!cleanup) { setWebglFailed(true); return; }
    return cleanup;
  }, [boxColorHex, ribbonColorHex, confettiKey, ticketPaletteKey]);

  if (webglFailed) return <GiftBoxFallbackView state={state} />;
  return (
    <div
      ref={containerRef}
      aria-label="Caixa de presentes 3D do sorteio"
      className={`h-[clamp(205px,33dvh,340px)] sm:h-[clamp(250px,40dvh,440px)] 2xl:h-[clamp(290px,44dvh,470px)] qhd:h-[clamp(360px,48dvh,620px)] uhd:h-[clamp(500px,50dvh,860px)] w-full ${STAGE_TONE_BG[stageTone]}`}
    />
  );
}
