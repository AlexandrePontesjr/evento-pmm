import type { FormEvent, RefObject } from "react";
import { ArrowLeft, KeyRound, Loader2, Lock, ShieldCheck, Unlock, UserPlus } from "lucide-react";
import type { CheckinParticipantItem } from "./checkinHelpers";

const inputClass =
  "w-full min-h-[44px] rounded-xl bg-white border border-[#dbe4e8] px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e7880]/30 focus:border-[#1e7880] transition";

function CheckinPinUnlockForm({
  openNome, onSubmit,
}: {
  openNome: string;
  pinInputRef?: RefObject<HTMLInputElement>;
  pinInput?: string;
  setPinInput?: (v: string) => void;
  pinError?: string | null;
  setPinError?: (v: string | null) => void;
  verifyingPin?: boolean;
  onSubmit: (e: FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit} data-testid="checkin-pin-gate" className="rounded-[16px] border border-[#dbe4e8] bg-[#f8fafc] p-4 space-y-3">
      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#fffbeb] border border-[#fde68a] text-[#92400e] px-2.5 py-1 text-[11px] font-extrabold">
        <KeyRound className="w-3.5 h-3.5 text-[#d9840f]" /><span>Requer autenticação institucional</span>
      </div>
      {openNome.trim() && <p className="text-xs font-medium text-slate-600">Nome pré-preenchido: <strong className="text-slate-900">{openNome.trim()}</strong></p>}
      <button type="submit" data-testid="button-unlock-checkin-add" className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1e7880] hover:bg-[#155c63] py-2.5 px-4 min-h-[44px] text-xs sm:text-sm font-extrabold text-white transition active:scale-[0.98]">
        <Unlock className="w-4 h-4" />
        <span>Entrar com login PMM</span>
      </button>
    </form>
  );
}

function DuplicateSuggestionsBox({
  suggestions, onConfirmMatch,
}: {
  suggestions: CheckinParticipantItem[];
  onConfirmMatch: (numero: number) => void;
}) {
  if (suggestions.length === 0) return null;
  return (
    <div data-testid="checkin-duplicate-suggestions" className="rounded-[14px] border border-[#fde68a] bg-[#fffbeb] p-3 space-y-2 text-[#92400e]">
      <p className="text-[11px] font-extrabold">Nome parecido já está na lista — deseja confirmar em vez de duplicar?</p>
      <div className="space-y-1.5">
        {suggestions.map((match) => (
          <div key={match.numero} className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#fde68a] px-2.5 py-1.5 text-slate-900">
            <span className="text-xs font-bold truncate">{match.nome}</span>
            {match.checkedIn ? (
              <span className="text-[10px] font-extrabold text-[#065f46] shrink-0">Já confirmado</span>
            ) : (
              <button type="button" onClick={() => onConfirmMatch(match.numero)} className="rounded-lg bg-[#1e7880] hover:bg-[#155c63] px-2.5 py-1 text-[11px] font-extrabold text-white shrink-0 transition">
                Confirmar
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function CheckinOpenRegistrationForm({
  requiresPinForNew, nameInputRef, openNome, setOpenNome, openSetor, setOpenSetor,
  openCargo, setOpenCargo, duplicateSuggestions, submittingNew, onSubmit, onConfirmDuplicate,
}: {
  requiresPinForNew: boolean;
  nameInputRef: RefObject<HTMLInputElement>;
  openNome: string;
  setOpenNome: (v: string) => void;
  openSetor: string;
  setOpenSetor: (v: string) => void;
  openCargo: string;
  setOpenCargo: (v: string) => void;
  duplicateSuggestions: CheckinParticipantItem[];
  submittingNew: boolean;
  onSubmit: (e: FormEvent) => void;
  onConfirmDuplicate: (numero: number) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {!requiresPinForNew && (
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] px-2.5 py-1 text-[11px] font-extrabold">
          <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" /><span>Operador autenticado</span>
        </div>
      )}
      <div className="space-y-1">
        <label htmlFor="checkin-new-name" className="text-xs font-bold text-slate-700 block">Nome completo *</label>
        <input ref={nameInputRef} id="checkin-new-name" name="nome" type="text" required value={openNome} onChange={(e) => setOpenNome(e.target.value)} placeholder="Digite o nome completo do servidor" data-testid="input-checkin-name" className={inputClass} />
      </div>
      <DuplicateSuggestionsBox suggestions={duplicateSuggestions} onConfirmMatch={onConfirmDuplicate} />
      <div className="space-y-1">
        <label htmlFor="checkin-new-setor" className="text-xs font-bold text-slate-700 block">Setor / Secretaria (opcional)</label>
        <input id="checkin-new-setor" name="setor" type="text" value={openSetor} onChange={(e) => setOpenSetor(e.target.value)} placeholder="Ex: SEMAD, DSTI, RH..." data-testid="input-checkin-setor" className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="checkin-new-cargo" className="text-xs font-bold text-slate-700 block">Cargo / Função (opcional)</label>
        <input id="checkin-new-cargo" name="cargo" type="text" value={openCargo} onChange={(e) => setOpenCargo(e.target.value)} placeholder="Ex: Analista, Técnico, Assessor..." data-testid="input-checkin-cargo" className={inputClass} />
      </div>
      <button type="submit" disabled={submittingNew} data-testid="button-submit-checkin" className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1e7880] hover:bg-[#155c63] py-3 px-4 min-h-[46px] text-sm font-extrabold text-white transition active:scale-[0.98] disabled:opacity-50">
        {submittingNew ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
        <span>{submittingNew ? "Salvando..." : "Adicionar e Confirmar Presença"}</span>
      </button>
    </form>
  );
}

function CheckinAddSectionHeader({
  requiresPinForNew, isAddUnlocked, onLockPin,
}: {
  requiresPinForNew: boolean;
  isAddUnlocked: boolean;
  onLockPin: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-2.5">
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[#eef8f8] border border-[#a7d7db] text-[#155c63] flex items-center justify-center shrink-0">
          {requiresPinForNew && !isAddUnlocked ? <Lock className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
        </div>
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900">Adicionar novo servidor</h2>
          <p className="text-xs font-medium text-slate-500 leading-snug mt-0.5">
            {requiresPinForNew && !isAddUnlocked ? "Acesso restrito à organização. Digite o PIN para liberar novos cadastros." : "Não encontrou o nome na lista? Cadastre agora e já confirme presença na urna."}
          </p>
        </div>
      </div>
      {requiresPinForNew && isAddUnlocked && (
        <button type="button" onClick={onLockPin} data-testid="button-lock-checkin-add" title="Bloquear cadastro novamente" className="inline-flex items-center gap-1 rounded-xl border border-[#dbe4e8] bg-white hover:bg-[#eef3f5] px-2.5 py-1.5 text-[11px] font-extrabold text-slate-700 shrink-0 transition">
          <Lock className="w-3 h-3 text-[#d9840f]" /><span>Bloquear</span>
        </button>
      )}
    </div>
  );
}

export function CheckinAddParticipantCard({
  requiresPinForNew, isAddUnlocked, onLockPin, onBackToSearch,
  pinInputRef, pinInput, setPinInput, pinError, setPinError, verifyingPin, onUnlockPin,
  nameInputRef, openNome, setOpenNome, openSetor, setOpenSetor, openCargo, setOpenCargo,
  duplicateSuggestions, submittingNew, onSubmitRegistration, onConfirmExisting,
}: {
  requiresPinForNew: boolean;
  isAddUnlocked: boolean;
  onLockPin: () => void;
  onBackToSearch: () => void;
  pinInputRef: RefObject<HTMLInputElement>;
  pinInput: string;
  setPinInput: (v: string) => void;
  pinError: string | null;
  setPinError: (v: string | null) => void;
  verifyingPin: boolean;
  onUnlockPin: (e: FormEvent) => void;
  nameInputRef: RefObject<HTMLInputElement>;
  openNome: string;
  setOpenNome: (v: string) => void;
  openSetor: string;
  setOpenSetor: (v: string) => void;
  openCargo: string;
  setOpenCargo: (v: string) => void;
  duplicateSuggestions: CheckinParticipantItem[];
  submittingNew: boolean;
  onSubmitRegistration: (e: FormEvent) => void;
  onConfirmExisting: (numero: number) => void;
}) {
  return (
    <section data-testid="checkin-add-section" className="space-y-4">
      <button type="button" onClick={onBackToSearch} className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-600 hover:text-[#155c63] transition">
        <ArrowLeft className="w-3.5 h-3.5" /><span>Voltar à pesquisa</span>
      </button>
      <CheckinAddSectionHeader requiresPinForNew={requiresPinForNew} isAddUnlocked={isAddUnlocked} onLockPin={onLockPin} />
      {requiresPinForNew && !isAddUnlocked ? (
        <CheckinPinUnlockForm openNome={openNome} pinInputRef={pinInputRef} pinInput={pinInput} setPinInput={setPinInput} pinError={pinError} setPinError={setPinError} verifyingPin={verifyingPin} onSubmit={onUnlockPin} />
      ) : (
        <CheckinOpenRegistrationForm requiresPinForNew={requiresPinForNew} nameInputRef={nameInputRef} openNome={openNome} setOpenNome={setOpenNome} openSetor={openSetor} setOpenSetor={setOpenSetor} openCargo={openCargo} setOpenCargo={setOpenCargo} duplicateSuggestions={duplicateSuggestions} submittingNew={submittingNew} onSubmit={onSubmitRegistration} onConfirmDuplicate={(num) => { setOpenNome(""); onConfirmExisting(num); }} />
      )}
    </section>
  );
}
