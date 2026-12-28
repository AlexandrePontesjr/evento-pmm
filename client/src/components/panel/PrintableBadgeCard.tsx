import type { CSSProperties } from "react";
import type { CampaignParticipant } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { QrSvgCode } from "@/components/portal/QrSvgCode";

export interface PrintableBadgeCardProps {
  participant?: CampaignParticipant | null;
  blankMode?: boolean;
  showSector?: boolean;
  showQr?: boolean;
  showPunchMark?: boolean;
  showCutGuides?: boolean;
  className?: string;
  style?: CSSProperties;
}

const BADGE_PRINT_STYLE: CSSProperties = {
  WebkitPrintColorAdjust: "exact",
  printColorAdjust: "exact",
};

const BADGE_FONT = "'Montserrat', 'Nunito', sans-serif";

function getNameFontClass(name: string, showQr: boolean): string {
  const len = name.trim().length;
  if (showQr) {
    if (len > 34) return "text-[11px] leading-[1.15]";
    if (len > 22) return "text-[12.5px] leading-[1.15]";
    return "text-[14px] leading-[1.15]";
  }
  if (len > 34) return "text-[13px] leading-[1.15]";
  if (len > 22) return "text-[15.5px] leading-[1.15]";
  return "text-[18px] leading-[1.12]";
}

function BadgeBackgroundLayer({ showPunchMark }: { showPunchMark: boolean }) {
  return (
    <svg
      viewBox="0 0 100 148"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={BADGE_PRINT_STYLE}
    >
      <rect x="0" y="0" width="100" height="148" fill="#468EC4" />
      {showPunchMark && (
        <rect
          x="42"
          y="4.2"
          width="16"
          height="3.4"
          rx="1.7"
          fill="#E8EEF2"
          fillOpacity="0.92"
          stroke="#2C6998"
          strokeWidth="0.3"
          strokeDasharray="1.1 0.8"
        />
      )}
    </svg>
  );
}

function BadgeHeroLockup() {
  return (
    <svg viewBox="0 0 320 136" className="w-[88%] h-auto block mx-auto" role="img" aria-label="Gente que Trabalha é gente que faz acontecer" style={BADGE_PRINT_STYLE}>
      <polygon points="46,16 274,20 278,56 42,54" fill="#F4CA4B" />
      <polygon points="10,49 310,55 300,111 20,107" fill="#F4CA4B" />
      <text x="160" y="48" textAnchor="middle" fill="#9C6140" fontFamily={BADGE_FONT} fontSize="35.5" fontWeight="900" letterSpacing="0.4">GENTE QUE</text>
      <text x="160" y="99" textAnchor="middle" fill="#9C6140" fontFamily={BADGE_FONT} fontSize="51" fontWeight="900" letterSpacing="0.4" textLength="276" lengthAdjust="spacingAndGlyphs">TRABALHA</text>
      <text x="160" y="130" textAnchor="middle" fill="#FFFFFF" fontFamily={BADGE_FONT} fontSize="16.5" fontWeight="500" letterSpacing="0.35">É GENTE QUE FAZ ACONTECER</text>
    </svg>
  );
}

function BadgeWhiteNameBox({
  participant,
  blankMode,
  showSector,
  showQr,
}: {
  participant?: CampaignParticipant | null;
  blankMode: boolean;
  showSector: boolean;
  showQr: boolean;
}) {
  const showContent = !blankMode && Boolean(participant);
  const code = participant?.badgeCode || (participant ? `PMM-CRED-${String(participant.numero).padStart(4, "0")}` : "");
  const subtitle = showSector && participant ? [participant.setor, participant.cargo].filter(Boolean).join(" · ") : "";

  return (
    <div className="relative w-[86%] h-[24.5%] mx-auto rounded-[10px] overflow-hidden flex items-center justify-center">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
        <rect x="0" y="0" width="100" height="100" fill="#FFFFFF" />
      </svg>
      {showContent && participant && (
        <div className={`relative z-10 w-full h-full px-3 py-2 flex items-center ${showQr ? "justify-between gap-2 text-left" : "justify-center text-center"}`}>
          <div className="min-w-0 flex-1 flex flex-col justify-center">
            <div className={`font-extrabold text-[#0F2933] uppercase line-clamp-2 break-words ${getNameFontClass(participant.nome, showQr)}`} style={{ fontFamily: BADGE_FONT }}>
              {participant.nome}
            </div>
            {subtitle && (
              <div className="mt-1 text-[9.5px] font-semibold text-[#4E636C] line-clamp-1 uppercase tracking-wide">
                {subtitle}
              </div>
            )}
          </div>
          {showQr && (
            <div className="shrink-0 flex flex-col items-center gap-0.5">
              <QrSvgCode value={code} size={50} />
              <span className="font-mono text-[6px] font-bold text-[#71858E] leading-none">{code}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BadgeFooterLogos() {
  return (
    <div className="relative z-10 w-[88%] mx-auto flex items-center justify-center gap-3.5">
      <img src={withBase("/badges/conecta-manaus.svg")} alt="Conecta+ Manaus" className="h-[96%] max-h-[42px] w-auto object-contain select-none" />
      <img src={withBase("/badges/prefeitura-manaus.svg")} alt="Prefeitura de Manaus" className="h-[96%] max-h-[42px] w-auto object-contain select-none" />
    </div>
  );
}

/** Print-ready official PMM / Conecta+ Manaus badge matching the physical template. */
export function PrintableBadgeCard({
  participant,
  blankMode = false,
  showSector = true,
  showQr = false,
  showPunchMark = true,
  showCutGuides = false,
  className = "",
  style,
}: PrintableBadgeCardProps) {
  const cutClass = showCutGuides ? "outline outline-1 outline-dashed outline-slate-400" : "";
  return (
    <article
      className={`relative overflow-hidden select-none aspect-[100/148] bg-[#468EC4] flex flex-col ${cutClass} ${className}`}
      style={{ ...BADGE_PRINT_STYLE, ...style }}
    >
      <BadgeBackgroundLayer showPunchMark={showPunchMark} />
      <div className="relative z-10 flex-1 flex flex-col justify-between pt-[18%] pb-[6%]">
        <BadgeHeroLockup />
        <BadgeWhiteNameBox participant={participant} blankMode={blankMode} showSector={showSector} showQr={showQr} />
        <div className="h-[11%] flex items-center justify-center">
          <BadgeFooterLogos />
        </div>
      </div>
    </article>
  );
}
