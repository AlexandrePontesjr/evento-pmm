import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChristmasOrnamentSvg } from "./ChristmasOrnamentSvg";
import {
  POP_GLINTS,
  POP_PARTICLES,
  type OrnamentKind,
  type OrnamentPalette,
} from "./ornamentData";

export interface InteractiveOrnamentProps {
  wrapperClassName: string;
  wrapperStyle?: CSSProperties;
  sizeClass: string;
  kind: OrnamentKind;
  palette: OrnamentPalette;
  onPop?: () => void;
}

function OrnamentPopBurst({ ringColor }: { ringColor: string }) {
  return (
    <>
      <span
        className="pointer-events-none absolute left-1/2 top-1/2 w-16 h-16 rounded-full animate-pop-flash blur-[2px]"
        style={{
          background:
            "radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,232,128,0.75) 45%, rgba(255,200,69,0) 75%)",
        }}
      />
      <span
        className="pointer-events-none absolute left-1/2 top-1/2 w-16 h-16 rounded-full border-2 animate-pop-ring"
        style={{ borderColor: ringColor }}
      />
      <span
        className="pointer-events-none absolute left-1/2 top-1/2 w-11 h-11 rounded-full border-2 animate-pop-ring"
        style={{ borderColor: "#fff7c2", animationDelay: "40ms" }}
      />
      {POP_GLINTS.map((g, idx) => (
        <svg
          key={`glint-${idx}`}
          viewBox="0 0 24 24"
          width={g.size}
          height={g.size}
          className="pointer-events-none absolute left-1/2 top-1/2 animate-pop-glint drop-shadow-[0_0_8px_rgba(255,236,150,0.95)]"
          style={{ "--px": g.px, "--py": g.py, "--prot": g.prot } as CSSProperties}
        >
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6Z" fill={g.color} />
        </svg>
      ))}
      {POP_PARTICLES.map((p, idx) => (
        <span
          key={`dot-${idx}`}
          className="pointer-events-none absolute left-1/2 top-1/2 w-2.5 h-2.5 rounded-full animate-pop-particle shadow-[0_0_8px_rgba(255,245,184,0.9)]"
          style={{ backgroundColor: p.color, "--px": p.px, "--py": p.py } as CSSProperties}
        />
      ))}
    </>
  );
}

function useOrnamentPop(onPop?: () => void) {
  const [popped, setPopped] = useState(false);
  const [respawning, setRespawning] = useState(false);
  const timerRef = useRef<number | null>(null);
  const respawnTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (respawnTimerRef.current !== null) window.clearTimeout(respawnTimerRef.current);
    };
  }, []);

  const handlePop = () => {
    if (popped) return;
    setPopped(true);
    setRespawning(false);
    onPop?.();

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (respawnTimerRef.current !== null) window.clearTimeout(respawnTimerRef.current);

    timerRef.current = window.setTimeout(() => {
      setPopped(false);
      setRespawning(true);
      respawnTimerRef.current = window.setTimeout(() => setRespawning(false), 300);
    }, 2400);
  };

  return { popped, respawning, handlePop };
}

export function InteractiveOrnament({
  wrapperClassName,
  wrapperStyle,
  sizeClass,
  kind,
  palette,
  onPop,
}: InteractiveOrnamentProps) {
  const { popped, respawning, handlePop } = useOrnamentPop(onPop);

  return (
    <div
      className={wrapperClassName}
      style={{ ...wrapperStyle, animationPlayState: popped ? "paused" : undefined }}
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={handlePop}
        className={`relative block focus:outline-none festive-balloon-btn ${
          popped ? "pointer-events-none" : "pointer-events-auto cursor-pointer"
        } ${respawning ? "animate-balloon-respawn" : ""}`}
      >
        <div className="relative">
          <div className={`${sizeClass} ${popped ? "animate-balloon-pop" : ""}`}>
            <ChristmasOrnamentSvg kind={kind} palette={palette} className="w-full h-full" />
          </div>
          {popped && <OrnamentPopBurst ringColor={palette.ringColor} />}
        </div>
      </button>
    </div>
  );
}
