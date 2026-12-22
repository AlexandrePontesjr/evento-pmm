import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChristmasOrnamentSvg } from "./ChristmasOrnamentSvg";
import { BOX_CONFETTI, BOX_MINI_ORNAMENTS, BOX_RIBBONS } from "./ornamentData";

export interface FloorGiftBoxProps {
  className?: string;
  boxGradient: string;
  lidGradient: string;
  ribbonColor: string;
  shadowColor: string;
  width: number;
  height: number;
  rotate?: string;
  openDirection?: "left" | "right";
}

function FloorGiftBurst({ burstId }: { burstId: number }) {
  return (
    <div key={burstId} className="pointer-events-none absolute left-1/2 top-2 z-20">
      {BOX_MINI_ORNAMENTS.map((mo, idx) => (
        <div
          key={`mo-${idx}`}
          className="absolute animate-mini-balloon-rise"
          style={{ animationDelay: mo.delay, "--bx": mo.bx, "--by": mo.by, "--brot": mo.brot } as CSSProperties}
        >
          <ChristmasOrnamentSvg kind={mo.kind} palette={mo.palette} className="w-5 h-6" />
        </div>
      ))}
      {BOX_RIBBONS.map((r, idx) => (
        <svg
          key={`rib-${idx}`}
          viewBox="0 0 14 26"
          width={10}
          height={18}
          className="absolute animate-ribbon-stream"
          style={{ animationDelay: r.delay, "--rx": r.rx, "--ry": r.ry, "--rrot": r.rrot } as CSSProperties}
        >
          <path d="M7 24 C2 18, 12 12, 6 6 C4 4, 8 2, 10 1" fill="none" stroke={r.color} strokeWidth="3" strokeLinecap="round" />
        </svg>
      ))}
      {BOX_CONFETTI.map((c, idx) => (
        <span
          key={`conf-${idx}`}
          className={`absolute animate-confetti-burst ${c.round ? "w-2 h-2 rounded-full" : "w-2.5 h-1.5 rounded-[1px]"}`}
          style={{ backgroundColor: c.color, animationDelay: c.delay, "--cx": c.cx, "--cy": c.cy, "--crot": c.crot } as CSSProperties}
        />
      ))}
    </div>
  );
}

function FloorGiftLid({
  width,
  lidHeight,
  ribbonWidth,
  ribbonColor,
  lidGradient,
  shadowColor,
  lidTransform,
  openDirection,
}: {
  width: number;
  lidHeight: number;
  ribbonWidth: number;
  ribbonColor: string;
  lidGradient: string;
  shadowColor: string;
  lidTransform: string;
  openDirection: "left" | "right";
}) {
  return (
    <div
      className="relative z-10 festive-lid"
      style={{
        transform: lidTransform,
        "--lid-origin": openDirection === "left" ? "left bottom" : "right bottom",
      } as CSSProperties}
    >
      <div className="flex items-end justify-center gap-0.5 -mb-0.5">
        <div className="w-3.5 h-2.5 rounded-t-full rounded-bl-full border border-black/10 -rotate-12" style={{ background: ribbonColor }} />
        <div className="w-2 h-2 rounded-full border border-black/10" style={{ background: ribbonColor }} />
        <div className="w-3.5 h-2.5 rounded-t-full rounded-br-full border border-black/10 rotate-12" style={{ background: ribbonColor }} />
      </div>
      <div
        className="relative mx-auto rounded-lg border border-white/40"
        style={{
          width: width + 6,
          height: lidHeight,
          background: lidGradient,
          boxShadow: `inset 0 2px 0 rgba(255,255,255,0.45), 0 3px 0 ${shadowColor}`,
        }}
      >
        <div className="absolute inset-y-0 left-1/2 -translate-x-1/2" style={{ width: ribbonWidth, background: ribbonColor }} />
      </div>
    </div>
  );
}

function FloorGiftBody({
  width,
  bodyHeight,
  ribbonWidth,
  ribbonColor,
  boxGradient,
  shadowColor,
  burstId,
  isOpen,
}: {
  width: number;
  bodyHeight: number;
  ribbonWidth: number;
  ribbonColor: string;
  boxGradient: string;
  shadowColor: string;
  burstId: number;
  isOpen: boolean;
}) {
  return (
    <div
      key={`body-${burstId}`}
      className={`relative mx-auto -mt-0.5 rounded-b-xl border border-white/30 festive-box-body overflow-hidden ${
        burstId > 0 ? "animate-box-body-pop" : ""
      }`}
      style={{
        width,
        height: bodyHeight,
        background: boxGradient,
        boxShadow: `inset 0 -4px 8px rgba(0,0,0,0.12), 0 5px 0 ${shadowColor}`,
      }}
    >
      <div className={`absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-[#fff7c2]/90 to-transparent transition-opacity duration-200 ${isOpen ? "opacity-100" : "opacity-0"}`} />
      <div className="absolute inset-y-0 left-1/2 -translate-x-1/2" style={{ width: ribbonWidth, background: ribbonColor }} />
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2" style={{ height: Math.max(6, ribbonWidth - 2), background: ribbonColor }} />
    </div>
  );
}

function getLidTransform(isOpen: boolean, openDirection: "left" | "right"): string {
  if (!isOpen) return "translate3d(0, 0, 0) rotate(0deg) scale(1)";
  return openDirection === "left"
    ? "translate3d(-7px, -20px, 0) rotate(-46deg) scale(1.06)"
    : "translate3d(7px, -20px, 0) rotate(46deg) scale(1.06)";
}

export function FloorGiftBox({
  className = "",
  boxGradient,
  lidGradient,
  ribbonColor,
  shadowColor,
  width,
  height,
  rotate = "0deg",
  openDirection = "left",
}: FloorGiftBoxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [burstId, setBurstId] = useState(0);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => () => { if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current); }, []);

  const lidHeight = Math.max(12, Math.round(height * 0.26));
  const ribbonWidth = Math.max(8, Math.round(width * 0.16));
  const lidTransform = getLidTransform(isOpen, openDirection);
  const handleOpen = () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    setIsOpen(true);
    setBurstId((id) => id + 1);
    closeTimerRef.current = window.setTimeout(() => setIsOpen(false), 1350);
  };

  return (
    <div className={`absolute bottom-3 ${className}`} style={{ transform: `rotate(${rotate})` }}>
      <button type="button" tabIndex={-1} onClick={handleOpen} className="relative block pointer-events-auto cursor-pointer focus:outline-none festive-box-btn">
        <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full blur-[2px]" style={{ width: width + 10, height: 10, background: "rgba(24, 54, 74, 0.16)" }} />
        {burstId > 0 && <FloorGiftBurst burstId={burstId} />}
        <FloorGiftLid width={width} lidHeight={lidHeight} ribbonWidth={ribbonWidth} ribbonColor={ribbonColor} lidGradient={lidGradient} shadowColor={shadowColor} lidTransform={lidTransform} openDirection={openDirection} />
        <FloorGiftBody width={width} bodyHeight={height - lidHeight} ribbonWidth={ribbonWidth} ribbonColor={ribbonColor} boxGradient={boxGradient} shadowColor={shadowColor} burstId={burstId} isOpen={isOpen} />
      </button>
    </div>
  );
}
