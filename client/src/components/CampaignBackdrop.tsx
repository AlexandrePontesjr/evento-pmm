import type { ThemePack } from "@shared/campaignSchema";
import FestiveBackdrop from "./FestiveBackdrop";
import {
  BrindeDouradoBackdrop,
  ConfraGalaBackdrop,
  NatalGuirlandaBackdrop,
} from "./festive/SemadThemeBackdrops";

interface CampaignBackdropProps {
  theme: ThemePack;
}

/**
 * Parametric backdrop renderer:
 * - "christmas": renders the original richly illustrated FestiveBackdrop
 * - "confra_gala": Art Deco burgundy & gold gala frame + non-interactive 3D ornaments
 * - "natal_guirlanda": festive crimson pine garlands + 3D filigree baubles & snow
 * - "brinde_dourado": daytime ivory-champagne editorial frame + 3D golden prisms
 * - "institutional": clean geometric emblems and soft radial lights matching org colors
 * - "celebration": vibrant floating geometric confetti shapes in campaign palette
 * - "minimal": calm high-contrast surface without visual distractions
 */
export default function CampaignBackdrop({ theme }: CampaignBackdropProps) {
  const style = theme.stage.backdropStyle;

  if (style === "christmas") {
    return <FestiveBackdrop />;
  }

  if (style === "confra_gala") {
    return <ConfraGalaBackdrop />;
  }

  if (style === "natal_guirlanda") {
    return <NatalGuirlandaBackdrop />;
  }

  if (style === "brinde_dourado") {
    return <BrindeDouradoBackdrop />;
  }

  if (style === "minimal") {
    return null;
  }

  const { primary, secondary, accent, confettiColors } = theme.palette;

  if (style === "institutional") {
    return (
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
        aria-hidden="true"
      >
        <div
          className="absolute -top-24 -left-24 w-96 h-96 rounded-full opacity-20 blur-3xl"
          style={{ background: primary }}
        />
        <div
          className="absolute top-1/3 -right-28 w-[420px] h-[420px] rounded-full opacity-15 blur-3xl"
          style={{ background: secondary }}
        />
        <div
          className="absolute -bottom-24 left-1/3 w-80 h-80 rounded-full opacity-15 blur-3xl"
          style={{ background: accent }}
        />
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.07]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="inst-grid" width="64" height="64" patternUnits="userSpaceOnUse">
              <path
                d="M 64 0 L 0 0 0 64"
                fill="none"
                stroke={primary}
                strokeWidth="1.2"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#inst-grid)" />
        </svg>
        <div
          className="hidden lg:block absolute left-8 top-28 w-16 h-16 rounded-2xl rotate-12 opacity-20 border-4"
          style={{ borderColor: primary }}
        />
        <div
          className="hidden lg:block absolute right-10 top-36 w-20 h-20 rounded-full opacity-20 border-4"
          style={{ borderColor: secondary }}
        />
        <div
          className="hidden lg:block absolute left-14 bottom-28 w-12 h-12 rounded-full opacity-25"
          style={{ background: accent }}
        />
      </div>
    );
  }

  // "celebration"
  const shapes = [
    { left: "4%", top: "18%", size: 22, color: confettiColors[0] ?? primary, shape: "circle" },
    { left: "9%", top: "62%", size: 28, color: confettiColors[1] ?? secondary, shape: "diamond" },
    { left: "6%", top: "82%", size: 18, color: confettiColors[2] ?? accent, shape: "circle" },
    { left: "92%", top: "20%", size: 26, color: confettiColors[1] ?? secondary, shape: "diamond" },
    { left: "89%", top: "54%", size: 20, color: confettiColors[0] ?? primary, shape: "circle" },
    { left: "94%", top: "78%", size: 24, color: confettiColors[3] ?? accent, shape: "diamond" },
  ];

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
      aria-hidden="true"
    >
      <div
        className="absolute -top-20 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
        style={{ background: accent }}
      />
      <div
        className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
        style={{ background: secondary }}
      />
      {shapes.map((s, idx) => (
        <div
          key={idx}
          className={`hidden md:block absolute opacity-45 animate-pulse ${
            s.shape === "circle" ? "rounded-full" : "rounded-md rotate-45"
          }`}
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            background: s.color,
            animationDelay: `${idx * 450}ms`,
            animationDuration: "3.2s",
          }}
        />
      ))}
    </div>
  );
}
