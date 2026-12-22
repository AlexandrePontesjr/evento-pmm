import { CheckCircle2, Lock, Search, UserPlus, X } from "lucide-react";
import {
  CHECKIN_MAX_VISIBLE_RESULTS,
  CHECKIN_MIN_SEARCH_CHARS,
  formatCheckinCompanionLabel,
  normalizeText,
  type CheckinInfoState,
  type CheckinParticipantItem,
  type ConfirmedTicketState,
} from "./checkinHelpers";

interface CheckinDirectoryCardProps {
  info: CheckinInfoState;
  canAddNew: boolean;
  requiresPinForNew: boolean;
  isAddUnlocked: boolean;
  search: string;
  setSearch: (v: string) => void;
  matches: CheckinParticipantItem[];
  savedDeviceTicket?: ConfirmedTicketState | null;
  onViewSavedTicket?: () => void;
  onSelectParticipant: (p: CheckinParticipantItem) => void;
  onQuickAddFromSearch: () => void;
}

export function CheckinDirectoryCard({
  info,
  canAddNew,
  requiresPinForNew,
  isAddUnlocked,
  search,
  setSearch,
  matches,
  savedDeviceTicket,
  onViewSavedTicket,
  onSelectParticipant,
  onQuickAddFromSearch,
}: CheckinDirectoryCardProps) {
  const normalizedQuery = normalizeText(search);
  const visibleMatches = matches.slice(0, CHECKIN_MAX_VISIBLE_RESULTS);

  return (
    <div data-testid="checkin-list-section">
      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#eef8f8] border border-[#a7d7db] text-[#155c63] text-[10.5px] font-extrabold uppercase tracking-wider mb-3">
        Check-in · {info.name}
      </span>

      <h1 className="text-2xl sm:text-[1.75rem] font-extrabold leading-tight tracking-tight text-slate-900 mb-1.5">
        Confirme sua presença
      </h1>
      <p className="text-sm font-medium text-slate-500 leading-relaxed mb-5">
        Busque pelo seu nome para liberar seu acesso ao sorteio.
      </p>

      {savedDeviceTicket && onViewSavedTicket && (
        <SavedDeviceBanner ticket={savedDeviceTicket} onView={onViewSavedTicket} />
      )}

      <SearchPillInput search={search} setSearch={setSearch} />

      {normalizedQuery.length > 0 && (
        <SearchResultsArea
          normalizedQuery={normalizedQuery}
          matches={matches}
          visibleMatches={visibleMatches}
          canAddNew={canAddNew}
          requiresPinForNew={requiresPinForNew}
          isAddUnlocked={isAddUnlocked}
          onSelectParticipant={onSelectParticipant}
          onQuickAddFromSearch={onQuickAddFromSearch}
        />
      )}
    </div>
  );
}

function SavedDeviceBanner({
  ticket,
  onView,
}: {
  ticket: ConfirmedTicketState;
  onView: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onView}
      data-testid="button-view-saved-checkin"
      className="w-full mb-4 rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] hover:bg-[#d1fae5]/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-[#065f46] transition"
    >
      <span className="flex items-center gap-2 min-w-0 text-xs font-semibold">
        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#059669]" />
        <span className="truncate">Você já fez check-in como <strong>{ticket.nome}</strong></span>
      </span>
      <span className="shrink-0 text-[11px] font-extrabold underline">Ver comprovante</span>
    </button>
  );
}

function SearchPillInput({
  search,
  setSearch,
}: {
  search: string;
  setSearch: (v: string) => void;
}) {
  return (
    <div className="relative flex items-center">
      <Search className="w-[18px] h-[18px] absolute left-4 pointer-events-none text-[#1e7880]" />
      <input
        id="checkin-search"
        name="checkinSearch"
        type="search"
        autoComplete="off"
        spellCheck={false}
        aria-label="Digite seu nome para fazer check-in"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Digite seu nome..."
        data-testid="input-checkin-search"
        className="w-full h-[50px] rounded-xl bg-white border border-[#dbe4e8] pl-11 pr-11 text-sm sm:text-base font-semibold text-slate-900 placeholder:text-slate-400 transition focus:outline-none focus:ring-2 focus:ring-[#1e7880]/30 focus:border-[#1e7880]"
      />
      {search && (
        <button
          type="button"
          onClick={() => setSearch("")}
          aria-label="Limpar busca"
          className="absolute right-2.5 w-8 h-8 rounded-lg flex items-center justify-center bg-[#eef3f5] text-slate-600 hover:bg-[#dbe4e8] transition"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

function SearchResultsArea(props: {
  normalizedQuery: string; matches: CheckinParticipantItem[]; visibleMatches: CheckinParticipantItem[];
  canAddNew: boolean; requiresPinForNew: boolean; isAddUnlocked: boolean;
  onSelectParticipant: (p: CheckinParticipantItem) => void; onQuickAddFromSearch: () => void;
}) {
  if (props.normalizedQuery.length < CHECKIN_MIN_SEARCH_CHARS) {
    return (
      <div className="mt-4 p-3.5 rounded-[14px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] text-center text-xs sm:text-sm font-medium text-slate-600">
        Continue digitando seu nome...
      </div>
    );
  }
  if (props.matches.length === 0) {
    return (
      <div className="mt-4 p-4 rounded-[14px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] text-center space-y-3">
        <p className="text-xs sm:text-sm font-medium text-slate-600">Nenhum nome encontrado. Confira a ortografia ou pesquise pelo sobrenome.</p>
        {props.canAddNew && (
          <button type="button" onClick={props.onQuickAddFromSearch} data-testid="button-quick-add-from-search" className="inline-flex items-center gap-1.5 rounded-xl bg-[#1e7880] hover:bg-[#155c63] px-4 py-2 min-h-[40px] text-xs font-extrabold text-white shadow-sm transition active:scale-[0.98]">
            {props.requiresPinForNew && !props.isAddUnlocked ? <Lock className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>Não encontrou? Cadastrar novo servidor</span>
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="mt-4 space-y-2" aria-live="polite">
      {props.visibleMatches.map((person) => (
        <ParticipantResultRow key={person.numero} person={person} onSelect={() => props.onSelectParticipant(person)} />
      ))}
      {props.matches.length > CHECKIN_MAX_VISIBLE_RESULTS && (
        <p className="text-xs font-medium text-slate-500 text-center pt-1">Digite também seu sobrenome para filtrar os resultados.</p>
      )}
    </div>
  );
}

function ParticipantResultRow({
  person,
  onSelect,
}: {
  person: CheckinParticipantItem;
  onSelect: () => void;
}) {
  const companionLabel = formatCheckinCompanionLabel(person);

  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid={`checkin-participant-row-${person.numero}`}
      className="w-full rounded-[14px] border border-[#dbe4e8] bg-white hover:border-[#a7d7db] hover:bg-[#f8fafc] px-3.5 py-3 flex items-center justify-between gap-3 text-left transition"
    >
      <span className="min-w-0">
        <span className="block text-[0.95rem] font-extrabold text-slate-900 leading-snug truncate">{person.nome}</span>
        {companionLabel && <span className="block text-xs font-semibold text-slate-500 mt-0.5 truncate">{companionLabel}</span>}
      </span>
      <span
        data-testid={person.checkedIn ? `badge-confirmed-participant-${person.numero}` : `button-confirm-participant-${person.numero}`}
        className={`shrink-0 px-3 py-1 rounded-lg border text-xs font-extrabold ${
          person.checkedIn
            ? "bg-[#ecfdf5] border-[#a7f3d0] text-[#065f46]"
            : "bg-[#eef8f8] border-[#a7d7db] text-[#155c63]"
        }`}
      >
        {person.checkedIn ? "Já confirmado" : "Sou eu"}
      </span>
    </button>
  );
}
