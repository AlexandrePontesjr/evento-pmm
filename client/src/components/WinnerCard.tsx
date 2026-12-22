import type { Participant } from "./FileUpload";

interface WinnerCardProps {
  winner: Participant & { numeroSorte?: string };
  order: number;
  isLatest?: boolean;
  compact?: boolean;
}

export default function WinnerCard({
  winner,
  order,
  isLatest = false,
  compact = false,
}: WinnerCardProps) {
  return (
    <div
      data-testid={compact ? undefined : `winner-card-${winner.numero}`}
      className={`flex items-center justify-between bg-gradient-to-b from-[#ffffff] to-[#fdf6ec] text-[#18364a] border shadow-[0_2px_0_rgba(24,54,74,0.08)] ${
        compact ? "gap-2 rounded-xl px-2.5 py-1.5" : "gap-2.5 rounded-2xl px-3 py-2.5"
      } ${isLatest ? "border-[#f7bc32] ring-2 ring-[#ffe078]/70" : "border-[#18364a]/10"}`}
    >
      <div className={`flex items-center min-w-0 ${compact ? "gap-2" : "gap-2.5"}`}>
        <span
          className={`font-mono font-black text-white bg-gradient-to-b from-[#f6838d] to-[#e45a67] border border-[#b83d4c]/25 text-center shadow-[0_2px_0_rgba(184,61,76,0.28)] shrink-0 ${
            compact
              ? "text-[11px] rounded-lg px-1.5 py-0.5 min-w-[30px]"
              : "text-xs rounded-xl px-2.5 py-1 min-w-[38px]"
          }`}
        >
          {order}º
        </span>
        <span
          className={`font-extrabold truncate text-[#18364a] ${
            compact ? "text-xs sm:text-[13px]" : "text-sm"
          }`}
          title={winner.nome}
          data-testid={compact ? undefined : `text-winner-name-${winner.numero}`}
        >
          {winner.nome}
        </span>
      </div>
      <span
        className={`font-mono font-black bg-[#eef7f7] text-[#1e7880] border border-[#1e7880]/20 rounded-full shrink-0 ${
          compact ? "text-[10px] px-2 py-0.5" : "text-xs px-2.5 py-0.5"
        }`}
      >
        {winner.numeroSorte || `#${winner.numero}`}
      </span>
    </div>
  );
}
