import { useState } from "react";
import { BookOpen, Download, Eye, EyeOff, Gift, Lock, MonitorCheck, Settings, ShieldCheck, Sparkles, Trash2, UserCheck } from "lucide-react";
import type { Participant } from "@/components/FileUpload";
import DrawExplanationModal from "@/components/DrawExplanationModal";
import ParticipantList from "@/components/ParticipantList";
import WinnersList from "@/components/WinnersList";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { ThemePack } from "@shared/campaignSchema";

function ManagePrizeToolbar({ showPrizeDisplay, onTogglePrizeDisplay, onOpenQuickAddPrize }: { showPrizeDisplay: boolean; onTogglePrizeDisplay?: () => void; onOpenQuickAddPrize?: () => void }) {
  if (!onOpenQuickAddPrize && !onTogglePrizeDisplay) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 mt-3 shrink-0">
      {onOpenQuickAddPrize && (
        <button type="button" onClick={onOpenQuickAddPrize} className="clay-btn clay-btn-teal inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black">
          <Gift className="w-3.5 h-3.5" /><span>+ Brinde rápido</span>
        </button>
      )}
      {onTogglePrizeDisplay && (
        <button type="button" onClick={onTogglePrizeDisplay} className="clay-btn clay-btn-cream inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black text-[#18364a]">
          {showPrizeDisplay ? <Eye className="w-3.5 h-3.5 text-[#1e7880]" /> : <EyeOff className="w-3.5 h-3.5 text-[#c74252]" />}
          <span>{showPrizeDisplay ? "Brinde: Visível" : "Brinde: Oculto"}</span>
        </button>
      )}
    </div>
  );
}

export function HomeManageDrawer(props: {
  open: boolean; onOpenChange: (v: boolean) => void; manageTab: "participants" | "winners"; setManageTab: (tab: "participants" | "winners") => void;
  theme: ThemePack; participants: Participant[]; winners: Participant[]; drawnNumbers: Set<number>; isDrawing: boolean;
  onAddParticipant: (input: { nome: string; numero?: number }) => { ok: boolean; error?: string }; onRemoveParticipant: (numero: number) => void;
  showPrizeDisplay?: boolean; onTogglePrizeDisplay?: () => void; onOpenQuickAddPrize?: () => void;
}) {
  const { manageTab, setManageTab, participants, winners } = props;
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent side="right" className="w-full sm:w-[95vw] sm:max-w-[1040px] 2xl:max-w-[1280px] h-[100dvh] flex flex-col overflow-y-auto bg-gradient-to-b from-[#fffdf9] to-[#fff4e4] border-l-2 border-[#18364a]/15 text-[#18364a] p-4 sm:p-7">
        <SheetHeader className="text-left space-y-1 pr-8 shrink-0">
          <SheetTitle className="font-display text-xl sm:text-3xl text-[#18364a] flex items-center gap-2.5">
            <Settings className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" style={{ color: props.theme.palette.primary }} />
            <span>Gerenciar Sorteio</span>
          </SheetTitle>
          <SheetDescription className="text-xs sm:text-sm font-bold text-[#18364a]/75">Adicione ou remova participantes e acompanhe os bilhetes já sorteados.</SheetDescription>
        </SheetHeader>
        <ManagePrizeToolbar showPrizeDisplay={props.showPrizeDisplay ?? true} onTogglePrizeDisplay={props.onTogglePrizeDisplay} onOpenQuickAddPrize={props.onOpenQuickAddPrize} />
        <div className="lg:hidden grid grid-cols-2 gap-2 mt-4 shrink-0">
          <button type="button" onClick={() => setManageTab("participants")} className={`rounded-xl px-3 py-2.5 text-xs font-black transition ${manageTab === "participants" ? "clay-btn clay-btn-teal" : "clay-btn clay-btn-cream opacity-80"}`}>Participantes ({participants.length})</button>
          <button type="button" onClick={() => setManageTab("winners")} className={`rounded-xl px-3 py-2.5 text-xs font-black transition ${manageTab === "winners" ? "clay-btn clay-btn-teal" : "clay-btn clay-btn-cream opacity-80"}`}>Já levaram ({winners.length})</button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-stretch mt-4 lg:mt-6 flex-1 min-h-0">
          <div className={manageTab === "participants" ? "block h-full" : "hidden lg:block h-full"}>
            <ParticipantList participants={participants} drawnNumbers={props.drawnNumbers} onAddParticipant={props.onAddParticipant} onRemoveParticipant={props.onRemoveParticipant} isDrawing={props.isDrawing} emptyMessage="Nenhum participante ainda. Adicione acima ou abra o QR Code de Check-in." />
          </div>
          <div className={manageTab === "winners" ? "block h-full" : "hidden lg:block h-full"}><WinnersList winners={winners} /></div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function HomeClearConfirmModal({
  open, onOpenChange, participantCount, winnerCount, onConfirmClear,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  participantCount: number;
  winnerCount: number;
  onConfirmClear: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-[92vw] max-h-[90dvh] overflow-y-auto bg-gradient-to-b from-[#ffffff] to-[#fff8ee] border-2 border-[#18364a]/15 rounded-[24px] sm:rounded-[28px] text-[#18364a] p-5 sm:p-6">
        <DialogHeader className="text-left space-y-2">
          <DialogTitle className="font-display text-2xl text-[#18364a] flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-[#e45a67]" /><span>Limpar sorteio atual?</span>
          </DialogTitle>
          <DialogDescription className="text-sm font-bold text-[#18364a]/75 leading-relaxed">
            Antes de remover os <strong>{participantCount} participantes</strong> e <strong>{winnerCount} sorteados</strong>, um arquivo CSV de backup será baixado automaticamente. As fotos salvas no Álbum da Cabine permanecem intactas.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
          <button type="button" onClick={() => onOpenChange(false)} className="clay-btn clay-btn-cream rounded-2xl px-4 py-2.5 text-sm font-black">Cancelar</button>
          <button type="button" onClick={onConfirmClear} data-testid="button-confirm-clear-lottery" className="clay-btn clay-btn-coral inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-black">
            <Download className="w-4 h-4" /><span>Salvar CSV e limpar</span>
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function HomeTransparencyModal({
  open, onOpenChange, theme,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  theme: ThemePack;
}) {
  const [guideOpen, setGuideOpen] = useState(false);
  const icons = [Lock, Sparkles, UserCheck, MonitorCheck];
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl w-[94vw] max-h-[90dvh] overflow-y-auto bg-gradient-to-b from-[#ffffff] to-[#fff8ee] border-2 border-[#18364a]/15 rounded-[24px] sm:rounded-[28px] text-[#18364a] p-5 sm:p-8">
          <DialogHeader className="text-left space-y-2.5">
            <DialogTitle className="font-display text-2xl sm:text-3xl text-[#18364a] flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#ffdf75] to-[#f6a429] text-[#18364a] flex items-center justify-center shrink-0"><ShieldCheck className="w-6 h-6" /></div>
              <span>Transparência do Sorteio</span>
            </DialogTitle>
            <DialogDescription className="text-base font-bold text-[#18364a]/80">Veja como garantimos um resultado sério, auditável e justo para todos:</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3">
            {theme.transparencyCards.map((card, idx) => {
              const Icon = icons[idx % icons.length];
              return (
                <div key={idx} className="p-4 sm:p-5 rounded-2xl bg-white border border-[#18364a]/15 space-y-2">
                  <Icon className="w-6 h-6" style={{ color: theme.palette.primary }} />
                  <p className="text-base font-black text-[#18364a]">{card.title}</p>
                  <p className="text-sm font-bold text-[#18364a]/80 leading-relaxed">{card.description}</p>
                </div>
              );
            })}
          </div>
          <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-2">
            <button type="button" onClick={() => { onOpenChange(false); setGuideOpen(true); }} data-testid="button-open-manager-guide-from-stage" className="clay-btn clay-btn-cream inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-black">
              <BookOpen className="w-4 h-4 text-[#1e7880]" /><span>Guia completo (chances e auditoria)</span>
            </button>
            <button type="button" onClick={() => onOpenChange(false)} data-testid="button-close-about-lottery" className="clay-btn clay-btn-teal w-full sm:w-auto rounded-2xl px-7 py-3 text-base font-black">Entendi!</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DrawExplanationModal open={guideOpen} onOpenChange={setGuideOpen} />
    </>
  );
}
