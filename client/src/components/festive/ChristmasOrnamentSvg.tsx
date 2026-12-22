import { useId } from "react";
import type { OrnamentKind, OrnamentPalette } from "./ornamentData";

export interface ChristmasOrnamentSvgProps {
  kind: OrnamentKind;
  palette: OrnamentPalette;
  className?: string;
  dropShadow?: string;
  ariaHidden?: boolean;
}

interface ShapeProps {
  palette: OrnamentPalette;
  ids: { bodyGradId: string; goldGradId: string; glossGradId: string; clipId: string; bowGradId: string; leafGradId: string };
}

function OrnamentDefs({ kind, palette, ids }: ShapeProps & { kind: OrnamentKind }) {
  return (
    <defs>
      <linearGradient id={ids.goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fff4be" />
        <stop offset="52%" stopColor="#f5bc33" />
        <stop offset="100%" stopColor="#b8730e" />
      </linearGradient>
      <radialGradient id={ids.bodyGradId} cx="32%" cy="28%" r="72%">
        <stop offset="0%" stopColor={palette.light} />
        <stop offset="52%" stopColor={palette.mid} />
        <stop offset="100%" stopColor={palette.dark} />
      </radialGradient>
      <linearGradient id={ids.glossGradId} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.82" />
        <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
      </linearGradient>
      {kind === "bauble" && (
        <clipPath id={ids.clipId}>
          <circle cx="32" cy="46" r="24.5" />
        </clipPath>
      )}
      {kind === "bell" && (
        <>
          <linearGradient id={ids.bowGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.bowLight ?? "#ff7582"} />
            <stop offset="55%" stopColor="#e63946" />
            <stop offset="100%" stopColor={palette.bowDark ?? "#b51d2d"} />
          </linearGradient>
          <linearGradient id={ids.leafGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6be0a4" />
            <stop offset="55%" stopColor="#1f9260" />
            <stop offset="100%" stopColor="#0f5336" />
          </linearGradient>
        </>
      )}
    </defs>
  );
}

function BaubleOrnament({ palette, ids }: ShapeProps) {
  return (
    <>
      <circle cx="32" cy="8.5" r="4.5" fill="none" stroke={`url(#${ids.goldGradId})`} strokeWidth="2.6" />
      <rect x="24.5" y="13" width="15" height="8" rx="3" fill={`url(#${ids.goldGradId})`} />
      <line x1="28.5" y1="14" x2="28.5" y2="20" stroke="#995d0a" strokeWidth="1" opacity="0.45" />
      <line x1="32" y1="14" x2="32" y2="20" stroke="#fff9d6" strokeWidth="1" opacity="0.65" />
      <line x1="35.5" y1="14" x2="35.5" y2="20" stroke="#995d0a" strokeWidth="1" opacity="0.45" />
      <rect x="23" y="18.5" width="18" height="3.2" rx="1.6" fill={`url(#${ids.goldGradId})`} />
      <circle cx="32" cy="46" r="24.5" fill={`url(#${ids.bodyGradId})`} />
      <g clipPath={`url(#${ids.clipId})`}>
        <path d="M4 44.5 Q11 38 18 44.5 T32 44.5 T46 44.5 T60 44.5" fill="none" stroke={palette.stripe} strokeWidth="3.2" strokeLinecap="round" opacity="0.9" />
        <path d="M4 51.5 Q11 45.5 18 51.5 T32 51.5 T46 51.5 T60 51.5" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
        <circle cx="18" cy="34.5" r="2.1" fill={palette.stripe} opacity="0.88" />
        <circle cx="32" cy="32.5" r="2.4" fill="#ffffff" opacity="0.82" />
        <circle cx="46" cy="34.5" r="2.1" fill={palette.stripe} opacity="0.88" />
        <circle cx="24" cy="58.5" r="1.9" fill={palette.stripe} opacity="0.8" />
        <circle cx="40" cy="58.5" r="1.9" fill="#ffffff" opacity="0.72" />
        <circle cx="32" cy="46" r="24" fill="none" stroke="#000000" strokeWidth="3" opacity="0.1" />
      </g>
      <ellipse cx="22.5" cy="34.5" rx="7.2" ry="4.3" transform="rotate(-32 22.5 34.5)" fill={`url(#${ids.glossGradId})`} />
      <circle cx="17.5" cy="43" r="2.1" fill="#ffffff" opacity="0.55" />
    </>
  );
}

function StarOrnament({ ids }: { ids: ShapeProps["ids"] }) {
  return (
    <>
      <circle cx="32" cy="8.5" r="4.5" fill="none" stroke={`url(#${ids.goldGradId})`} strokeWidth="2.6" />
      <rect x="29" y="13" width="6" height="6.5" rx="2.2" fill={`url(#${ids.goldGradId})`} />
      <polygon
        points="32,20 39.2,36.1 56.7,38 43.6,49.8 47.3,67 32,58.2 16.7,67 20.4,49.8 7.3,38 24.8,36.1"
        fill={`url(#${ids.bodyGradId})`}
        stroke={`url(#${ids.bodyGradId})`}
        strokeWidth="5.5"
        strokeLinejoin="round"
      />
      <path d="M32 46 L32 20 L24.8 36.1 Z" fill="#ffffff" opacity="0.36" />
      <path d="M32 46 L7.3 38 L24.8 36.1 Z" fill="#ffffff" opacity="0.26" />
      <path d="M32 46 L56.7 38 L39.2 36.1 Z" fill="#ffffff" opacity="0.2" />
      <path d="M32 46 L56.7 38 L43.6 49.8 Z" fill="#8c4200" opacity="0.18" />
      <path d="M32 46 L47.3 67 L43.6 49.8 Z" fill="#8c4200" opacity="0.22" />
      <path d="M32 46 L16.7 67 L32 58.2 Z" fill="#8c4200" opacity="0.16" />
      <polygon points="32,24.5 37.5,37.2 51.2,38.7 40.9,48 43.8,61.6 32,54.6 20.2,61.6 23.1,48 12.8,38.7 26.5,37.2" fill="none" stroke="#ffffff" strokeWidth="1.2" strokeLinejoin="round" opacity="0.45" />
      <path d="M32 37.5 L33.8 43.2 L39.5 45 L33.8 46.8 L32 52.5 L30.2 46.8 L24.5 45 L30.2 43.2 Z" fill="#ffffff" opacity="0.85" />
    </>
  );
}

function BellOrnament({ palette, ids }: ShapeProps) {
  return (
    <>
      <circle cx="32" cy="7.5" r="4.2" fill="none" stroke={`url(#${ids.goldGradId})`} strokeWidth="2.5" />
      <circle cx="32" cy="65.5" r="5.6" fill={`url(#${ids.bodyGradId})`} />
      <circle cx="30" cy="64" r="1.8" fill="#ffffff" opacity="0.65" />
      <path d="M32 19 C21 19 17 28 16 40 C15 49 11.5 55 8.5 58.2 C7.4 59.5 8.3 61.8 10.6 62.4 C19.5 64.4 44.5 64.4 53.4 62.4 C55.7 61.8 56.6 59.5 55.5 58.2 C52.5 55 49 49 48 40 C47 28 43 19 32 19 Z" fill={`url(#${ids.bodyGradId})`} />
      <ellipse cx="32" cy="61.5" rx="20" ry="3.6" fill={palette.mouthColor ?? "#633306"} opacity="0.45" />
      <path d="M13 56.2 Q32 60.4 51 56.2" fill="none" stroke={palette.stripe} strokeWidth="2.4" strokeLinecap="round" opacity="0.72" />
      <path d="M23 26.5 C20 33.5 19 42.5 16 50.5" fill="none" stroke={`url(#${ids.glossGradId})`} strokeWidth="4.4" strokeLinecap="round" />
      <circle cx="13.5" cy="54.2" r="1.8" fill="#ffffff" opacity="0.58" />
      <path d="M30 20 C24 14 14 14 11 20 C16 23 22 25 29 22 Z" fill={`url(#${ids.leafGradId})`} />
      <path d="M34 20 C40 14 50 14 53 20 C48 23 42 25 35 22 Z" fill={`url(#${ids.leafGradId})`} />
      <path d="M29.5 21 L22 30.5 L26.5 29.5 L31.5 22 Z" fill={`url(#${ids.bowGradId})`} />
      <path d="M34.5 21 L42 30.5 L37.5 29.5 L32.5 22 Z" fill={`url(#${ids.bowGradId})`} />
      <path d="M31 19.5 C24 11.5 15.5 13 17.5 20 C19 25 26 23.5 31 20.5 Z" fill={`url(#${ids.bowGradId})`} />
      <path d="M33 19.5 C40 11.5 48.5 13 46.5 20 C45 25 38 23.5 33 20.5 Z" fill={`url(#${ids.bowGradId})`} />
      <ellipse cx="22.5" cy="17.2" rx="3" ry="1.4" transform="rotate(-18 22.5 17.2)" fill="#ffffff" opacity="0.4" />
      <ellipse cx="41.5" cy="17.2" rx="3" ry="1.4" transform="rotate(18 41.5 17.2)" fill="#ffffff" opacity="0.32" />
      <circle cx="32" cy="19.8" r="3.7" fill={`url(#${ids.bowGradId})`} />
      <circle cx="30.8" cy="18.6" r="1.2" fill="#ffffff" opacity="0.55" />
    </>
  );
}

export function ChristmasOrnamentSvg({
  kind,
  palette,
  className = "",
  dropShadow,
  ariaHidden,
}: ChristmasOrnamentSvgProps) {
  const uid = useId().replace(/:/g, "");
  const ids = {
    bodyGradId: `orn-body-${uid}`,
    goldGradId: `orn-gold-${uid}`,
    glossGradId: `orn-gloss-${uid}`,
    clipId: `orn-clip-${uid}`,
    bowGradId: `orn-bow-${uid}`,
    leafGradId: `orn-leaf-${uid}`,
  };

  return (
    <svg
      viewBox="0 0 64 78"
      className={className}
      style={{ filter: dropShadow ?? palette.dropShadow }}
      overflow="visible"
      aria-hidden={ariaHidden}
    >
      <OrnamentDefs kind={kind} palette={palette} ids={ids} />
      {kind === "bauble" && <BaubleOrnament palette={palette} ids={ids} />}
      {kind === "star" && <StarOrnament ids={ids} />}
      {kind === "bell" && <BellOrnament palette={palette} ids={ids} />}
    </svg>
  );
}
