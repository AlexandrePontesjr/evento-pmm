import AmbientOrnaments3D from "./AmbientOrnaments3D";

function ArtDecoCorner({
  className,
  color = "#e6bc5c",
}: {
  className: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 110 110"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute w-20 h-20 sm:w-28 sm:h-28 ${className}`}
    >
      <path d="M12 104 V24 Q12 12 24 12 H104" stroke={color} strokeWidth="1.8" opacity="0.85" />
      <path d="M22 96 V30 Q22 22 30 22 H96" stroke={color} strokeWidth="1" opacity="0.55" />
      <circle cx="12" cy="104" r="2.6" fill={color} opacity="0.85" />
      <circle cx="104" cy="12" r="2.6" fill={color} opacity="0.85" />
      {/* Starburst medallion matching Photo 1 corner motif */}
      <g transform="translate(26,26)" stroke={color} strokeWidth="1.4" strokeLinecap="round" opacity="0.9">
        <line x1="0" y1="-16" x2="0" y2="16" />
        <line x1="-16" y1="0" x2="16" y2="0" />
        <line x1="-11" y1="-11" x2="11" y2="11" />
        <line x1="11" y1="-11" x2="-11" y2="11" />
        <circle cx="0" cy="0" r="3.2" fill={color} />
      </g>
    </svg>
  );
}

function ChampagneToastIcon({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 110 110"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none hidden lg:block absolute w-20 h-20 xl:w-24 xl:h-24 opacity-65 ${className}`}
    >
      <g stroke="#f2cf78" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {/* Left flute tilted */}
        <path d="M28 24 L42 20 L48 48 C49 55 43 60 37 59 C31 58 28 52 29 46 Z" />
        <line x1="39" y1="59" x2="34" y2="85" />
        <line x1="25" y1="84" x2="43" y2="88" />
        {/* Right flute tilted */}
        <path d="M82 24 L68 20 L62 48 C61 55 67 60 73 59 C79 58 82 52 81 46 Z" />
        <line x1="71" y1="59" x2="76" y2="85" />
        <line x1="67" y1="88" x2="85" y2="84" />
      </g>
      {/* Sparkle clink burst */}
      <g stroke="#ffe7a3" strokeWidth="1.5" strokeLinecap="round">
        <line x1="55" y1="8" x2="55" y2="16" />
        <line x1="47" y1="12" x2="51" y2="17" />
        <line x1="63" y1="12" x2="59" y2="17" />
      </g>
      <circle cx="48" cy="18" r="2" fill="#ffe7a3" className="animate-champagne-bubble" />
      <circle cx="57" cy="14" r="1.6" fill="#ffe7a3" className="animate-champagne-bubble" style={{ animationDelay: "0.7s" }} />
      <circle cx="62" cy="20" r="1.8" fill="#ffe7a3" className="animate-champagne-bubble" style={{ animationDelay: "1.4s" }} />
    </svg>
  );
}

/**
 * Theme 1 Backdrop: Confra Gala SEMAD (Art Deco burgundy, golden sunburst rays,
 * clinking champagne flutes and non-interactive 3D gold ornaments).
 */
export function ConfraGalaBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-testid="backdrop-confra-gala"
      className="pointer-events-none select-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Subtle golden sunburst rays behind centerpiece (Photo 1) */}
      <div
        className="absolute inset-0 opacity-[0.16]"
        style={{
          background:
            "repeating-conic-gradient(from 0deg at 50% 42%, rgba(255,226,138,0.45) 0deg 2deg, transparent 2deg 14deg)",
          maskImage: "radial-gradient(circle at 50% 42%, black 8%, transparent 66%)",
          WebkitMaskImage: "radial-gradient(circle at 50% 42%, black 8%, transparent 66%)",
        }}
      />
      <div
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[620px] h-[340px] rounded-full blur-3xl opacity-25"
        style={{ background: "radial-gradient(circle, #ffe28a 0%, transparent 70%)" }}
      />

      {/* 4 Art Deco golden corner frames */}
      <ArtDecoCorner className="top-3 left-3 sm:top-5 sm:left-5" />
      <ArtDecoCorner className="top-3 right-3 sm:top-5 sm:right-5 -scale-x-100" />
      <ArtDecoCorner className="bottom-3 left-3 sm:bottom-5 sm:left-5 -scale-y-100" />
      <ArtDecoCorner className="bottom-3 right-3 sm:bottom-5 sm:right-5 -scale-x-100 -scale-y-100" />

      {/* Clinking champagne flutes flanking the title banner (Photo 1) */}
      <ChampagneToastIcon className="top-5 left-[18%] xl:left-[24%]" />
      <ChampagneToastIcon className="top-5 right-[18%] xl:right-[24%] -scale-x-100" />

      <AmbientOrnaments3D variant="gala" />
    </div>
  );
}

function PineBoughEdge({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 220 520"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none hidden md:block absolute h-[76vh] w-auto opacity-85 ${className}`}
    >
      {/* Layered evergreen pine branches framing the vertical edge (Photo 2) */}
      <g strokeLinecap="round">
        <path d="M220 0 Q145 75 182 140 Q125 215 178 295 Q132 375 190 455 L220 520 Z" fill="#133d25" opacity="0.92" />
        <path d="M220 18 Q162 92 192 152 Q144 232 190 310 Q152 388 198 468 L220 520 Z" fill="#1f5e39" opacity="0.88" />
        {/* Pine needle clusters */}
        {[40, 105, 175, 245, 315, 385, 455].map((y, idx) => (
          <g key={y} transform={`translate(${idx % 2 === 0 ? 158 : 144}, ${y})`}>
            <path d="M62 -18 L4 -30 M62 -8 L-8 -8 M62 4 L0 16 M62 14 L12 34" stroke="#2d7a4a" strokeWidth="5.5" />
            <path d="M62 -14 L12 -22 M62 -2 L4 -2 M62 8 L10 20" stroke="#489e64" strokeWidth="2.4" opacity="0.7" />
          </g>
        ))}
        {/* Subtle holly red berries & warm fairy bokeh dots */}
        <circle cx="170" cy="86" r="5" fill="#d92638" />
        <circle cx="179" cy="94" r="4.5" fill="#b81626" />
        <circle cx="164" cy="238" r="5.5" fill="#e5b84b" opacity="0.85" />
        <circle cx="172" cy="364" r="5" fill="#d92638" />
        <circle cx="182" cy="372" r="4" fill="#ffe28a" opacity="0.9" />
      </g>
    </svg>
  );
}

/**
 * Theme 2 Backdrop: Natal Mágico SEMAD (deep festive crimson, warm golden bokeh,
 * evergreen pine bough borders and non-interactive 3D gold filigree baubles & snow).
 */
export function NatalGuirlandaBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-testid="backdrop-natal-guirlanda"
      className="pointer-events-none select-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Warm Christmas bokeh glow */}
      <div
        className="absolute -top-16 -left-20 w-80 h-80 rounded-full blur-3xl opacity-25"
        style={{ background: "radial-gradient(circle, #ffe28a 0%, transparent 72%)" }}
      />
      <div
        className="absolute top-1/3 -right-16 w-96 h-96 rounded-full blur-3xl opacity-20"
        style={{ background: "radial-gradient(circle, #8ed6ff 0%, transparent 72%)" }}
      />
      <div
        className="absolute -bottom-24 left-1/3 w-96 h-72 rounded-full blur-3xl opacity-22"
        style={{ background: "radial-gradient(circle, #f5b942 0%, transparent 72%)" }}
      />

      {/* Evergreen pine needle framing on right & soft mirror on left */}
      <PineBoughEdge className="top-0 right-0" />
      <PineBoughEdge className="top-4 left-0 -scale-x-100 opacity-65" />

      <AmbientOrnaments3D variant="natal" />
    </div>
  );
}

/**
 * Theme 3 Backdrop: Brinde Dourado SEMAD (luminous daytime ivory-champagne gala
 * with editorial double-gold corners, subtle rays and non-interactive 3D champagne prisms).
 */
export function BrindeDouradoBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-testid="backdrop-brinde-dourado"
      className="pointer-events-none select-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Soft warm sunlight sunburst for daytime event readability */}
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          background:
            "repeating-conic-gradient(from 0deg at 50% 38%, rgba(201,146,36,0.34) 0deg 3deg, transparent 3deg 18deg)",
          maskImage: "radial-gradient(circle at 50% 38%, black 6%, transparent 62%)",
          WebkitMaskImage: "radial-gradient(circle at 50% 38%, black 6%, transparent 62%)",
        }}
      />
      <div
        className="absolute -top-24 right-[10%] w-96 h-96 rounded-full blur-3xl opacity-25"
        style={{ background: "radial-gradient(circle, #f5c953 0%, transparent 70%)" }}
      />
      <div
        className="absolute -bottom-24 left-[8%] w-96 h-96 rounded-full blur-3xl opacity-15"
        style={{ background: "radial-gradient(circle, #8b0e1a 0%, transparent 72%)" }}
      />

      {/* Editorial antique-gold corner filigree */}
      <ArtDecoCorner className="top-3 left-3 sm:top-5 sm:left-5" color="#b8811c" />
      <ArtDecoCorner className="top-3 right-3 sm:top-5 sm:right-5 -scale-x-100" color="#b8811c" />
      <ArtDecoCorner className="bottom-3 left-3 sm:bottom-5 sm:left-5 -scale-y-100" color="#b8811c" />
      <ArtDecoCorner className="bottom-3 right-3 sm:bottom-5 sm:right-5 -scale-x-100 -scale-y-100" color="#b8811c" />

      <AmbientOrnaments3D variant="champagne" />
    </div>
  );
}
