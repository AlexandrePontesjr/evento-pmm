import { useState, useRef, useMemo } from "react";
import { ChevronDown, ChevronUp, Maximize2, Search, Users, X } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Participant } from "./FileUpload";

interface ParticipantListProps {
  participants: Participant[];
  drawnNumbers?: Set<number>;
  title?: string;
  emptyMessage?: string;
  onAddParticipant?: (participant: { nome: string; numero?: number }) => { ok: boolean; error?: string };
  onRemoveParticipant?: (numero: number) => void;
  isDrawing?: boolean;
}

type StatusFilter = "all" | "remaining" | "drawn";

export default function ParticipantList({
  participants,
  drawnNumbers = new Set(),
  title = "Quem está concorrendo",
  emptyMessage = "Nenhum participante carregado",
  onAddParticipant,
  onRemoveParticipant,
  isDrawing = false,
}: ParticipantListProps) {
  const [nameInput, setNameInput] = useState("");
  const [numberInput, setNumberInput] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [isExpandedInline, setIsExpandedInline] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const nextNumber = useMemo(() => {
    if (participants.length === 0) return 1;
    return Math.max(...participants.map((p) => p.numero)) + 1;
  }, [participants]);

  const remainingCount = useMemo(
    () => participants.filter((p) => !drawnNumbers.has(p.numero)).length,
    [participants, drawnNumbers]
  );

  const drawnCount = participants.length - remainingCount;

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return participants.filter((p) => {
      const isDrawn = drawnNumbers.has(p.numero);
      if (statusFilter === "remaining" && isDrawn) return false;
      if (statusFilter === "drawn" && !isDrawn) return false;
      if (!q) return true;
      return p.nome.toLowerCase().includes(q) || String(p.numero).includes(q);
    });
  }, [participants, drawnNumbers, searchQuery, statusFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddParticipant || isDrawing) return;

    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setAddError("Informe o nome do participante.");
      return;
    }

    const parsedNum = numberInput.trim() ? parseInt(numberInput.trim(), 10) : undefined;
    const result = onAddParticipant({ nome: trimmedName, numero: parsedNum });

    if (!result.ok) {
      setAddError(result.error ?? "Não foi possível adicionar participante.");
      return;
    }

    setAddError(null);
    setNameInput("");
    setNumberInput("");
    nameInputRef.current?.focus();
  };

  const modalGridClass =
    filteredParticipants.length > 48
      ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      : filteredParticipants.length > 24
        ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  const isDenseModal = filteredParticipants.length > 24;

  const renderParticipantRow = (participant: Participant, inModal = false) => {
    const isDrawn = drawnNumbers.has(participant.numero);
    if (inModal) {
      return (
        <div
          key={participant.numero}
          className={`flex items-center justify-between gap-2 rounded-xl border border-[#18364a]/10 bg-gradient-to-b from-[#ffffff] to-[#fdf6ec] shadow-[0_2px_0_rgba(24,54,74,0.08)] ${
            isDenseModal ? "py-1.5 px-2.5" : "py-2.5 px-3"
          } ${isDrawn ? "opacity-55" : ""}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`font-mono font-black rounded-lg bg-gradient-to-b from-[#ffe58f] to-[#f8c43f] border border-[#18364a]/15 text-[#18364a] shadow-[0_1px_0_rgba(24,54,74,0.14)] shrink-0 ${
                isDenseModal ? "text-[11px] px-1.5 py-0.5" : "text-xs px-2 py-0.5"
              }`}
            >
              #{participant.numero}
            </span>
            <span
              className={`font-extrabold truncate text-[#18364a] ${
                isDenseModal ? "text-xs sm:text-[13px]" : "text-sm"
              } ${isDrawn ? "line-through" : ""}`}
              title={participant.nome}
            >
              {participant.nome}
            </span>
          </div>

          {isDrawn ? (
            <span className="text-[10px] font-black text-[#1e7880] bg-[#e4f5f4] rounded-full px-2 py-0.5 shrink-0">
              Sorteado
            </span>
          ) : (
            onRemoveParticipant && (
              <button
                type="button"
                disabled={isDrawing}
                onClick={() => onRemoveParticipant(participant.numero)}
                aria-label={`Remover ${participant.nome}`}
                title={`Remover ${participant.nome}`}
                className="text-[#c74252]/75 hover:text-[#c74252] hover:bg-[#f48b97]/20 p-1 rounded-lg transition-colors disabled:opacity-40 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>
      );
    }

    return (
      <div
        key={participant.numero}
        data-testid={`participant-row-${participant.numero}`}
        className={`flex items-center justify-between gap-3 py-2.5 px-3 rounded-2xl border border-[#18364a]/10 bg-gradient-to-b from-[#ffffff] to-[#fdf6ec] shadow-[0_2px_0_rgba(24,54,74,0.08)] ${
          isDrawn ? "opacity-55" : ""
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono text-xs font-black px-2.5 py-1 rounded-xl bg-gradient-to-b from-[#ffe58f] to-[#f8c43f] border border-[#18364a]/15 text-[#18364a] shadow-[0_2px_0_rgba(24,54,74,0.14)] shrink-0">
            #{participant.numero}
          </span>
          <span
            className={`text-sm font-extrabold truncate text-[#18364a] ${
              isDrawn ? "line-through" : ""
            }`}
            title={participant.nome}
          >
            {participant.nome}
          </span>
        </div>

        {isDrawn ? (
          <span className="text-xs font-black text-[#1e7880] bg-[#e4f5f4] rounded-full px-2.5 py-0.5 shrink-0">
            Sorteado
          </span>
        ) : (
          onRemoveParticipant && (
            <button
              type="button"
              disabled={isDrawing}
              onClick={() => onRemoveParticipant(participant.numero)}
              aria-label={`Remover ${participant.nome}`}
              data-testid={`button-remove-participant-${participant.numero}`}
              className="text-xs font-black text-[#c74252] hover:bg-[#f48b97]/15 px-2.5 py-1.5 rounded-xl transition-colors disabled:opacity-40 shrink-0"
            >
              Tirar
            </button>
          )
        )}
      </div>
    );
  };

  return (
    <>
      <section
        className={`clay-card p-4 sm:p-6 flex flex-col gap-3.5 sm:gap-4 ${
          isExpandedInline ? "h-auto" : "h-full lg:h-[560px] 2xl:h-[640px] qhd:h-[820px] uhd:h-[1120px]"
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl text-[#18364a] flex items-center gap-2 min-w-0">
              <Users className="w-5 h-5 text-[#1e7880] shrink-0" />
              <span className="truncate">{title}</span>
            </h2>
            <span
              data-testid="badge-remaining-count"
              className="clay-pill bg-gradient-to-b from-[#ffdf75] to-[#f7bc32] text-[#18364a] rounded-full px-3 py-0.5 text-xs font-black shrink-0"
            >
              {remainingCount} restantes
            </span>
          </div>
          {participants.length > 0 && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsExpandedInline((prev) => !prev)}
                data-testid="button-toggle-expand-participants"
                title={isExpandedInline ? "Compactar lista" : "Mostrar todos na página"}
                className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-xl text-xs font-black text-[#18364a] bg-gradient-to-b from-[#ffffff] to-[#fff4e4] border border-[#18364a]/15 shadow-[0_2px_0_#d4c4b0] hover:brightness-[0.98] active:translate-y-[1px] transition-all shrink-0"
              >
                {isExpandedInline ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5 text-[#1e7880]" />
                    <span>Recolher</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5 text-[#1e7880]" />
                    <span>Ver todos</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                data-testid="button-fullscreen-participants"
                title="Ampliar lista de participantes"
                aria-label="Ampliar lista de participantes"
                className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-xl text-xs font-black text-[#18364a] bg-gradient-to-b from-[#ffffff] to-[#fff4e4] border border-[#18364a]/15 shadow-[0_2px_0_#d4c4b0] hover:brightness-[0.98] active:translate-y-[1px] transition-all shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#1e7880]" />
                <span className="hidden sm:inline">Ampliar</span>
              </button>
            </div>
          )}
        </div>

        {onAddParticipant && (
          <form onSubmit={handleSubmit} className="space-y-2">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                id="add-participant-number"
                name="numero"
                type="number"
                min={1}
                value={numberInput}
                onChange={(e) => {
                  setNumberInput(e.target.value);
                  if (addError) setAddError(null);
                }}
                placeholder={`#${nextNumber}`}
                disabled={isDrawing}
                aria-label="Número do participante"
                data-testid="input-add-number"
                className="clay-input w-20 font-mono text-base sm:text-sm font-bold px-3 py-2.5 rounded-2xl text-[#18364a] placeholder:text-[#18364a]/45"
              />
              <input
                ref={nameInputRef}
                id="add-participant-name"
                name="nome"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (addError) setAddError(null);
                }}
                placeholder="Nome do participante..."
                disabled={isDrawing}
                aria-label="Nome do participante"
                data-testid="input-add-name"
                className="clay-input flex-1 min-w-[140px] text-base sm:text-sm font-bold px-3.5 py-2.5 rounded-2xl text-[#18364a] placeholder:text-[#18364a]/45"
              />
              <button
                type="submit"
                disabled={isDrawing || !nameInput.trim()}
                data-testid="button-add-participant"
                className="clay-btn clay-btn-teal w-full sm:w-auto rounded-2xl px-4 py-2.5 min-h-[42px] text-sm font-black shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Adicionar
              </button>
            </div>

            {addError && (
              <div
                data-testid="error-add-participant"
                className="text-xs font-extrabold text-[#b03443] bg-[#f48b97]/15 border-2 border-[#e45a67] rounded-xl px-3 py-1.5"
              >
                {addError}
              </div>
            )}
          </form>
        )}

        {participants.length > 5 && (
          <div className="relative">
            <Search className="w-4 h-4 text-[#18364a]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="search-participants"
              name="search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar por nome ou número da sorte..."
              aria-label="Filtrar participantes"
              data-testid="input-search-participants"
              className="clay-input w-full text-base sm:text-xs font-bold pl-9 pr-3.5 py-2.5 rounded-2xl text-[#18364a] placeholder:text-[#18364a]/45"
            />
          </div>
        )}

        {participants.length === 0 ? (
          <div className="flex-1 min-h-[180px] flex items-center justify-center text-[#18364a]/60 text-sm font-bold text-center px-4">
            {emptyMessage}
          </div>
        ) : isExpandedInline ? (
          <div className="space-y-2">
            {filteredParticipants.length === 0 ? (
              <div className="py-8 text-center text-xs font-bold text-[#18364a]/55">
                Nenhum participante encontrado para "{searchQuery}"
              </div>
            ) : (
              filteredParticipants.map((participant) => renderParticipantRow(participant))
            )}
          </div>
        ) : (
          <ScrollArea className="h-[46dvh] lg:h-auto lg:flex-1 lg:min-h-0 pr-2">
            <div className="space-y-2">
              {filteredParticipants.length === 0 ? (
                <div className="py-8 text-center text-xs font-bold text-[#18364a]/55">
                  Nenhum participante encontrado para "{searchQuery}"
                </div>
              ) : (
                filteredParticipants.map((participant) => renderParticipantRow(participant))
              )}
            </div>
          </ScrollArea>
        )}
      </section>

      {/* Amplified Full-Screen Modal showing ALL Participants on a single screen */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="w-[97vw] max-w-[1680px] h-[92dvh] max-h-[92dvh] flex flex-col gap-3 bg-gradient-to-b from-[#ffffff] to-[#fff8ee] border-2 border-[#18364a]/15 rounded-[20px] sm:rounded-[24px] shadow-[0_12px_0_#d4c4b0,0_28px_56px_rgba(24,54,74,0.28)] text-[#18364a] p-3.5 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 pr-8">
            <DialogHeader className="text-left space-y-0">
              <DialogTitle className="font-display text-lg sm:text-2xl text-[#18364a] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#1e7880] shrink-0" />
                <span>Todos os Participantes</span>
              </DialogTitle>
              <DialogDescription className="text-xs font-bold text-[#18364a]/70">
                Total: {participants.length} • Na disputa: {remainingCount} • Sorteados: {drawnCount}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 flex-1 sm:justify-end min-w-0">
              <div className="relative flex-1 sm:max-w-xs min-w-0">
                <Search className="w-3.5 h-3.5 text-[#18364a]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar nome ou número da sorte..."
                  className="clay-input w-full text-base sm:text-xs font-bold pl-8 pr-3 py-2 rounded-xl text-[#18364a] placeholder:text-[#18364a]/45"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { id: "all", label: `Todos (${participants.length})` },
                    { id: "remaining", label: `Na disputa (${remainingCount})` },
                    { id: "drawn", label: `Sorteados (${drawnCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`clay-btn rounded-xl px-3 py-1.5 text-xs font-black whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id ? "clay-btn-teal" : "clay-btn-cream"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {filteredParticipants.length === 0 ? (
              <div className="py-12 text-center text-sm font-bold text-[#18364a]/55">
                Nenhum participante encontrado com os filtros atuais.
              </div>
            ) : (
              <div className={`grid ${modalGridClass} gap-2 pb-1`}>
                {filteredParticipants.map((participant) => renderParticipantRow(participant, true))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
