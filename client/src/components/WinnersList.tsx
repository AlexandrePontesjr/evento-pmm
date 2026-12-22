import { useState } from "react";
import { ArrowDownUp, ChevronDown, ChevronUp, Maximize2, Trophy } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import WinnerCard from "./WinnerCard";
import type { Participant } from "./FileUpload";

interface WinnersListProps {
  winners: Participant[];
}

export default function WinnersList({ winners }: WinnersListProps) {
  const [isExpandedInline, setIsExpandedInline] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newestFirst, setNewestFirst] = useState(true);

  const orderedWinners = winners.map((winner, index) => ({ winner, order: index + 1 }));
  const displayedInline = newestFirst ? [...orderedWinners].reverse() : orderedWinners;

  return (
    <>
      <section
        className={`clay-card text-[#18364a] p-4 sm:p-6 flex flex-col gap-3.5 sm:gap-4 ${
          isExpandedInline ? "h-auto" : "h-full lg:h-[560px] 2xl:h-[640px] qhd:h-[820px] uhd:h-[1120px]"
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl text-[#18364a] flex items-center gap-2 min-w-0">
              <Trophy className="w-5 h-5 text-[#1e7880] shrink-0" />
              <span className="truncate">Já levaram</span>
            </h2>
            <span
              data-testid="badge-winners-count"
              className="clay-pill bg-gradient-to-b from-[#ffdf75] to-[#f7bc32] text-[#18364a] rounded-full px-3 py-0.5 text-xs font-black shrink-0"
            >
              {winners.length} {winners.length === 1 ? "sorteado" : "sorteados"}
            </span>
          </div>
          {winners.length > 0 && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsExpandedInline((prev) => !prev)}
                data-testid="button-toggle-expand-winners"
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
                data-testid="button-fullscreen-winners"
                title="Ampliar lista de vencedores"
                aria-label="Ampliar lista de vencedores"
                className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-xl text-xs font-black text-[#18364a] bg-gradient-to-b from-[#ffffff] to-[#fff4e4] border border-[#18364a]/15 shadow-[0_2px_0_#d4c4b0] hover:brightness-[0.98] active:translate-y-[1px] transition-all shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#1e7880]" />
                <span className="hidden sm:inline">Ampliar</span>
              </button>
            </div>
          )}
        </div>

        {winners.length === 0 ? (
          <div className="flex-1 min-h-[180px] flex items-center justify-center text-[#18364a]/60 text-sm font-bold text-center px-4">
            Nenhum bilhete sorteado ainda — abra o primeiro presente!
          </div>
        ) : isExpandedInline ? (
          <div className="space-y-2">
            {displayedInline.map(({ winner, order }) => (
              <WinnerCard
                key={winner.numero}
                winner={winner}
                order={order}
                isLatest={order === winners.length}
              />
            ))}
          </div>
        ) : (
          <ScrollArea className="h-[46dvh] lg:h-auto lg:flex-1 lg:min-h-0 pr-2">
            <div className="space-y-2">
              {displayedInline.map(({ winner, order }) => (
                <WinnerCard
                  key={winner.numero}
                  winner={winner}
                  order={order}
                  isLatest={order === winners.length}
                />
              ))}
            </div>
          </ScrollArea>
        )}
      </section>

      {/* Amplified Full-Screen Modal showing ALL Winners on a single screen */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="w-[97vw] max-w-[1680px] h-[92dvh] max-h-[92dvh] flex flex-col gap-3 bg-gradient-to-b from-[#ffffff] to-[#fff8ee] border-2 border-[#18364a]/15 rounded-[20px] sm:rounded-[24px] shadow-[0_12px_0_#d4c4b0,0_28px_56px_rgba(24,54,74,0.28)] text-[#18364a] p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
            <DialogHeader className="text-left space-y-0">
              <DialogTitle className="font-display text-xl sm:text-2xl text-[#18364a] flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#1e7880]" />
                <span>Todos os Vencedores</span>
              </DialogTitle>
              <DialogDescription className="text-xs font-bold text-[#18364a]/70">
                {winners.length} {winners.length === 1 ? "bilhete premiado" : "bilhetes premiados"}{" "}
                na sessão atual
              </DialogDescription>
            </DialogHeader>

            <button
              type="button"
              onClick={() => setNewestFirst((prev) => !prev)}
              className="clay-btn clay-btn-cream inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black"
            >
              <ArrowDownUp className="w-3.5 h-3.5 text-[#1e7880]" />
              <span>{newestFirst ? "Mais recentes primeiro" : "Ordem do sorteio (1º, 2º...)"}</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            <div
              className={`grid gap-2 pb-1 ${
                winners.length > 48
                  ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
                  : winners.length > 24
                    ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {displayedInline.map(({ winner, order }) => (
                <WinnerCard
                  key={winner.numero}
                  winner={winner}
                  order={order}
                  isLatest={order === winners.length}
                  compact={winners.length > 24}
                />
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
