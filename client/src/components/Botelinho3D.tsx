import { useEffect, useRef, useState } from "react";
import { Minimize2 } from "lucide-react";
import * as THREE from "three";
import { withBase } from "@/lib/basePath";
import type { SpeechPlaybackState } from "@/lib/speechService";
import type { SecretMessageId } from "@/lib/secretMessages";
import type { ActiveAvatarMessageId } from "@/hooks/use-speech-announcement";
import { mountBotelinhoCanvas, type BotelinhoRuntimeModelStatus } from "./botelinho/botelinhoRuntime";
import {
  ChristmasMessageButton,
  CollapsedMascotBadge,
  SecretMessageButtons,
} from "./botelinho/BotelinhoSpeechControls";

export type BotelinhoModelStatus = BotelinhoRuntimeModelStatus;

interface Botelinho3DProps {
  avatarId?: string;
  modelPath?: string;
  messageButtonTitle?: string;
  isClapping?: boolean;
  isSpeaking?: boolean;
  messageSpeechState?: SpeechPlaybackState;
  activeMessageId?: ActiveAvatarMessageId | null;
  onToggleChristmasMessage?: () => void;
  onToggleSecretMessage?: (messageId: SecretMessageId) => void;
  isSpeechSupported?: boolean;
  embedded?: boolean;
  onModelStatusChange?: (status: BotelinhoModelStatus) => void;
  className?: string;
}

interface DragOrigin {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startOffsetX: number;
  startOffsetY: number;
  baseLeft: number;
  baseTop: number;
  width: number;
  height: number;
}

function useMascotDrag(embedded: boolean, wrapperRef: React.RefObject<HTMLDivElement>) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<DragOrigin | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = wrapperRef.current;
    if (embedded || !el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId, startClientX: e.clientX, startClientY: e.clientY,
      startOffsetX: offset.x, startOffsetY: offset.y, baseLeft: rect.left - offset.x, baseTop: rect.top - offset.y,
      width: rect.width, height: rect.height,
    };
    el.setPointerCapture(e.pointerId);
    setIsDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const pad = 8;
    const rawX = drag.startOffsetX + (e.clientX - drag.startClientX);
    const rawY = drag.startOffsetY + (e.clientY - drag.startClientY);
    setOffset({
      x: THREE.MathUtils.clamp(rawX, pad - drag.baseLeft, window.innerWidth - pad - drag.width - drag.baseLeft),
      y: THREE.MathUtils.clamp(rawY, pad - drag.baseTop, window.innerHeight - pad - drag.height - drag.baseTop),
    });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    if (wrapperRef.current?.hasPointerCapture(e.pointerId)) wrapperRef.current.releasePointerCapture(e.pointerId);
  };

  return { offset, setOffset, isDragging, onPointerDown, onPointerMove, onPointerUp };
}

function useMascotMobileViewport(embedded: boolean, onResetOffset: () => void) {
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 767px)").matches : false
  );

  useEffect(() => {
    if (embedded || typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const syncViewport = () => {
      setIsMobileViewport(mq.matches);
      onResetOffset();
    };
    mq.addEventListener("change", syncViewport);
    window.addEventListener("resize", syncViewport);
    return () => {
      mq.removeEventListener("change", syncViewport);
      window.removeEventListener("resize", syncViewport);
    };
  }, [embedded]);

  return isMobileViewport;
}

function getMascotSurfaceLayout(
  embedded: boolean,
  isDragging: boolean,
  offset: { x: number; y: number },
  className: string
) {
  const wrapperClass = embedded
    ? `relative w-full h-full select-none ${className}`
    : `fixed bottom-3 right-3 md:bottom-4 md:right-4 z-30 w-[156px] h-[202px] md:w-[205px] md:h-[265px] lg:w-[235px] lg:h-[300px] 2xl:w-[265px] 2xl:h-[338px] select-none touch-none ${isDragging ? "cursor-grabbing" : "cursor-grab"} ${className}`;
  const wrapperStyle = embedded
    ? { filter: "drop-shadow(0 10px 14px rgba(24, 54, 74, 0.18))" }
    : { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`, filter: "drop-shadow(0 12px 18px rgba(24, 54, 74, 0.22))" };
  return { wrapperClass, wrapperStyle };
}

function MascotStageSurface({
  wrapperRef,
  canvasHostRef,
  drag,
  embedded,
  isMobileViewport,
  onMinimize,
  props,
}: {
  wrapperRef: React.RefObject<HTMLDivElement>;
  canvasHostRef: React.RefObject<HTMLDivElement>;
  drag: ReturnType<typeof useMascotDrag>;
  embedded: boolean;
  isMobileViewport: boolean;
  onMinimize: () => void;
  props: Botelinho3DProps;
}) {
  const {
    avatarId = "default", messageButtonTitle = "Ouvir mensagem de Natal do Botelinho",
    isClapping = false, messageSpeechState = "idle", activeMessageId = null,
    onToggleChristmasMessage, onToggleSecretMessage, isSpeechSupported = true, className = "",
  } = props;
  const { wrapperClass, wrapperStyle } = getMascotSurfaceLayout(embedded, drag.isDragging, drag.offset, className);

  return (
    <div
      ref={wrapperRef} data-testid="botelinho-3d-widget" data-avatar={avatarId}
      data-clapping={isClapping ? "true" : "false"} data-speaking-message={messageSpeechState}
      onPointerDown={drag.onPointerDown} onPointerMove={drag.onPointerMove} onPointerUp={drag.onPointerUp} onPointerCancel={drag.onPointerUp}
      title={embedded ? undefined : "Arraste para mover o avatar"} style={wrapperStyle} className={wrapperClass}
    >
      {!embedded && isMobileViewport && (
        <button
          type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onMinimize}
          data-testid="button-minimize-botelinho" aria-label="Minimizar mascote 3D" title="Minimizar mascote 3D"
          className="absolute top-1 right-1 z-10 pointer-events-auto clay-btn clay-btn-cream rounded-full w-8 h-8 flex items-center justify-center shadow-md"
        >
          <Minimize2 className="w-3.5 h-3.5 text-[#18364a]" />
        </button>
      )}
      <div ref={canvasHostRef} className="w-full h-full pointer-events-none" />
      {avatarId === "default" && onToggleChristmasMessage && isSpeechSupported && (
        <ChristmasMessageButton messageSpeechState={messageSpeechState} messageButtonTitle={messageButtonTitle} onToggle={onToggleChristmasMessage} />
      )}
      {avatarId === "secret" && onToggleSecretMessage && isSpeechSupported && (
        <SecretMessageButtons activeMessageId={activeMessageId} messageSpeechState={messageSpeechState} onToggleSecretMessage={onToggleSecretMessage} />
      )}
    </div>
  );
}

export default function Botelinho3D(props: Botelinho3DProps) {
  const {
    avatarId = "default", modelPath = withBase("/models/botelinho-2.glb"),
    isClapping = false, isSpeaking, messageSpeechState = "idle", embedded = false, onModelStatusChange,
  } = props;

  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const isClappingRef = useRef(isClapping);
  isClappingRef.current = isClapping;
  const isSpeakingRef = useRef(isSpeaking ?? messageSpeechState === "speaking");
  isSpeakingRef.current = isSpeaking ?? messageSpeechState === "speaking";
  const onModelStatusChangeRef = useRef(onModelStatusChange);
  onModelStatusChangeRef.current = onModelStatusChange;

  const [hasError, setHasError] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const drag = useMascotDrag(embedded, wrapperRef);
  const isMobileViewport = useMascotMobileViewport(embedded, () => drag.setOffset({ x: 0, y: 0 }));
  const isCollapsedMobile = !embedded && isMobileViewport && !mobileExpanded;

  useEffect(() => {
    if (isCollapsedMobile || !canvasHostRef.current) return;
    setHasError(false);
    return mountBotelinhoCanvas({
      container: canvasHostRef.current, wrapperRef, modelPath, embedded,
      isClappingRef, isSpeakingRef, onModelStatusChangeRef, onError: () => setHasError(true),
    }) ?? undefined;
  }, [modelPath, isCollapsedMobile]);

  if (hasError) return null;
  if (isCollapsedMobile) {
    return <CollapsedMascotBadge avatarId={avatarId} isClapping={isClapping} messageSpeechState={messageSpeechState} onExpand={() => setMobileExpanded(true)} />;
  }

  return (
    <MascotStageSurface
      wrapperRef={wrapperRef} canvasHostRef={canvasHostRef} drag={drag}
      embedded={embedded} isMobileViewport={isMobileViewport} onMinimize={() => setMobileExpanded(false)} props={props}
    />
  );
}
