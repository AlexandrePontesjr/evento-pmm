import { Check } from "lucide-react";
import { formatCheckinCompanionLabel, formatCheckinTime, type ConfirmedTicketState } from "./checkinHelpers";

interface CheckinReceiptCardProps {
  ticket: ConfirmedTicketState;
  onNewSearch: () => void;
}

export function CheckinReceiptCard({
  ticket,
  onNewSearch,
}: CheckinReceiptCardProps) {
  const companionLabel = formatCheckinCompanionLabel(ticket);
  const kicker = ticket.fromSavedDevice
    ? "Check-in já realizado neste dispositivo"
    : ticket.alreadyCheckedIn
      ? "Presença já confirmada"
      : "Tudo certo!";
  const timeText = formatCheckinTime(ticket.checkedInAt);

  return (
    <div data-testid="checkin-confirmed-banner" className="text-center py-2">
      <div className="w-14 h-14 rounded-2xl bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669] inline-flex items-center justify-center mb-4" aria-hidden="true">
        <Check className="w-7 h-7 stroke-[2.6]" />
      </div>

      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#059669] mb-1">{kicker}</div>
      <h2 className={`text-xl sm:text-2xl font-extrabold leading-tight text-slate-900 ${companionLabel ? "mb-1" : "mb-4"}`}>
        {ticket.nome}
      </h2>
      {companionLabel && <p className="text-xs sm:text-sm font-semibold text-slate-500 mb-4">{companionLabel}</p>}

      <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] text-xs sm:text-sm font-bold mb-6">
        <span>Presença registrada às <span className="font-mono tabular-nums">{timeText}</span></span>
      </div>

      <div>
        <button
          type="button"
          onClick={onNewSearch}
          data-testid="button-checkin-new-search"
          className="px-5 py-2.5 min-h-[44px] rounded-xl border border-[#dbe4e8] bg-white hover:bg-[#eef3f5] text-sm font-extrabold text-slate-800 transition"
        >
          Fazer nova pesquisa
        </button>
      </div>
    </div>
  );
}
