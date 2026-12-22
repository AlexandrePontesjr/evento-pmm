import { Award, ShieldCheck, Sparkles, Trophy } from "lucide-react";
import type { GiftBoxState } from "./GiftBoxStage";
import type { Participant } from "./FileUpload";
import { isDarkUiStyle, type ThemePack } from "@shared/campaignSchema";

interface CorporateStageProps {
  state: GiftBoxState;
  winner: Participant | null;
  shownParticipant?: Participant | null;
  theme?: ThemePack;
}

/**
 * Clean, high-impact institutional stage (zero WebGL overhead) designed for
 * corporate/government events like SEMAD assemblies and low-GPU projectors.
 */
export default function CorporateStage({
  state,
  winner,
  shownParticipant,
  theme,
}: CorporateStageProps) {
  const primary = theme?.palette.primary ?? "#164e87";
  const secondary = theme?.palette.secondary ?? "#d99b26";
  const accent = theme?.palette.accent ?? "#28927c";
  const isNeon = isDarkUiStyle(theme?.stage.uiStyle);

  const isSpinning = state === "spinning";
  const isOpening = state === "opening";
  const isWinner = state === "winner" && winner !== null;

  return (
    <div
      className="relative w-full h-[clamp(210px,33dvh,280px)] sm:h-[310px] lg:h-[340px] qhd:h-[420px] overflow-hidden flex flex-col items-center justify-center px-4 sm:px-6 select-none"
      style={{
        background: isNeon
          ? `radial-gradient(circle at 50% 30%, ${primary}55, #0b1120 72%)`
          : `radial-gradient(circle at 50% 25%, ${primary}18, transparent 65%), linear-gradient(135deg, ${primary}12 0%, #ffffff 55%, ${secondary}14 100%)`,
      }}
    >
      {/* Animated ambient spotlight rings */}
      <div
        className={`pointer-events-none absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full border-2 transition-all duration-500 ${
          isSpinning
            ? "scale-110 opacity-60 animate-spin"
            : isOpening
              ? "scale-125 opacity-80 animate-ping"
              : isWinner
                ? "scale-105 opacity-45"
                : "scale-95 opacity-20"
        }`}
        style={{
          borderColor: isWinner ? secondary : primary,
          borderStyle: isSpinning ? "dashed" : "solid",
          animationDuration: isSpinning ? "2.4s" : "1.1s",
        }}
      />
      <div
        className={`pointer-events-none absolute w-52 h-52 sm:w-64 sm:h-64 rounded-full border transition-all duration-300 ${
          isSpinning ? "opacity-50 animate-spin" : "opacity-25"
        }`}
        style={{
          borderColor: accent,
          animationDirection: "reverse",
          animationDuration: "3.2s",
        }}
      />

      {/* Central Emblem / Winner Reveal */}
      <div className="relative z-10 flex flex-col items-center text-center gap-3">
        <div
          className={`w-20 h-20 sm:w-24 sm:h-24 rounded-3xl flex items-center justify-center shadow-xl transition-transform duration-300 ${
            isSpinning
              ? "scale-105 rotate-6"
              : isOpening
                ? "scale-125"
                : isWinner
                  ? "scale-110"
                  : "scale-100"
          }`}
          style={{
            background: isWinner
              ? `linear-gradient(135deg, ${secondary}, ${accent})`
              : `linear-gradient(135deg, ${primary}, ${accent})`,
            color: "#ffffff",
          }}
        >
          {isWinner ? (
            <Trophy className="w-10 h-10 sm:w-12 sm:h-12" />
          ) : isOpening ? (
            <Sparkles className="w-10 h-10 sm:w-12 sm:h-12 animate-pulse" />
          ) : (
            <Award className="w-10 h-10 sm:w-12 sm:h-12" />
          )}
        </div>

        <div className="space-y-1">
          <div
            className="text-xs sm:text-sm font-black uppercase tracking-[0.2em]"
            style={{ color: isNeon ? "#e2e8f0" : primary }}
          >
            {isSpinning
              ? "Sorteando bilhete..."
              : isOpening
                ? "Revelando ganhador..."
                : isWinner
                  ? "Bilhete Contemplado"
                  : theme?.branding.accentText || "Sorteio Oficial"}
          </div>

          <div
            className={`font-display text-4xl sm:text-6xl leading-none tracking-tight ${
              isNeon ? "text-white" : "text-[#12263a]"
            }`}
          >
            {isSpinning && shownParticipant
              ? `#${shownParticipant.numero}`
              : isOpening
                ? "•••"
                : isWinner && winner
                  ? `#${winner.numero}`
                  : theme?.branding.yearBadge || "AO VIVO"}
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold border ${
            isNeon
              ? "bg-white/10 border-white/20 text-slate-200"
              : "bg-white/80 border-slate-200 text-slate-600"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" style={{ color: accent }} />
          <span>Sorteio Criptográfico Auditável</span>
        </div>
      </div>
    </div>
  );
}
