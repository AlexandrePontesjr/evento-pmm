import { useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { formatCheckinCompanionLabel, type CheckinParticipantItem } from "./checkinHelpers";

interface CheckinConfirmModalProps {
  person: CheckinParticipantItem | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (numero: number) => void;
}

function IdentityConfirmCheckbox({ name, checked, onChange }: { name: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-start gap-2.5 rounded-xl border p-3.5 mb-5 cursor-pointer select-none transition ${checked ? "border-[#1e7880] bg-[#eef8f8]" : "border-[#dbe4e8] bg-white"}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} data-testid="checkbox-checkin-identity" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#1e7880]" />
      <span className="text-xs sm:text-[13px] font-bold text-slate-800 leading-snug">Confirmo que sou <strong className="text-slate-900">{name}</strong> e estou presente no local do evento.</span>
    </label>
  );
}

export function CheckinConfirmModal({ person, isSubmitting, onClose, onConfirm }: CheckinConfirmModalProps) {
  const [confirmedIdentity, setConfirmedIdentity] = useState(false);

  useEffect(() => { setConfirmedIdentity(false); }, [person?.numero]);
  useEffect(() => {
    if (!person) return;
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && !isSubmitting) onClose(); };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [person, isSubmitting, onClose]);

  if (!person) return null;
  const companionLabel = formatCheckinCompanionLabel(person);

  return (
    <div
      role="dialog" aria-modal="true" aria-labelledby="checkin-confirm-title" data-testid="checkin-confirm-modal"
      onClick={(e) => { if (e.target === e.currentTarget && !isSubmitting) onClose(); }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#f1f5f9]/85 backdrop-blur-sm sm:p-4"
    >
      <div className="w-full max-w-[440px] rounded-t-[24px] sm:rounded-[22px] p-5 sm:p-6 bg-white border border-[#dbe4e8] shadow-2xl text-slate-900 font-sans">
        <ModalIdentityHeader />
        <div className="rounded-xl border border-[#fde68a] bg-[#fffbeb] p-3 text-xs font-medium text-[#92400e] leading-relaxed mb-4">
          <strong>Atenção:</strong> o check-in é pessoal e intransferível. Confirmar por outra pessoa compromete a lisura do sorteio.
        </div>
        <div className="rounded-[14px] border border-[#dbe4e8] bg-[#eef3f5] p-3.5 mb-4">
          <div className="text-base font-extrabold text-slate-900 leading-snug">{person.nome}</div>
          {companionLabel && <div className="text-xs font-semibold text-slate-500 mt-1">{companionLabel}</div>}
        </div>
        <IdentityConfirmCheckbox name={person.nome} checked={confirmedIdentity} onChange={setConfirmedIdentity} />
        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-2.5">
          <button type="button" disabled={isSubmitting} onClick={onClose} data-testid="button-checkin-cancel-confirm" className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#dbe4e8] bg-white hover:bg-[#eef3f5] text-xs sm:text-sm font-extrabold text-slate-700 transition disabled:opacity-50">Não sou eu</button>
          <button type="button" disabled={!confirmedIdentity || isSubmitting} onClick={() => onConfirm(person.numero)} data-testid="button-checkin-confirm-identity" className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-xs sm:text-sm font-extrabold text-white transition active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed">
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isSubmitting ? "Confirmando..." : "Sim, sou eu — Confirmar"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ModalIdentityHeader() {
  return (
    <div className="flex items-center gap-3 mb-3.5">
      <div className="w-10 h-10 rounded-xl bg-[#eef8f8] border border-[#a7d7db] text-[#155c63] flex items-center justify-center shrink-0">
        <ShieldCheck className="w-5 h-5" />
      </div>
      <h2 id="checkin-confirm-title" className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
        Confirme sua identidade
      </h2>
    </div>
  );
}
