import { useMemo, useState, type FormEvent } from "react";
import { Database, Loader2, UserPlus } from "lucide-react";
import type { CampaignParticipant } from "@shared/campaignSchema";
import type { PublicCampaign } from "@/lib/campaignApi";
import { ImportacaoLogSearchModal } from "@/components/participants/ImportacaoLogSearchModal";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { findCheckinDuplicateSuggestions, type CheckinParticipantItem } from "../checkin/checkinHelpers";
import type { AddParticipantDraft } from "./useParticipantsControlState";

const fieldClass =
  "w-full min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0F2933] placeholder:text-[#71858E] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/20 focus:border-[#0D6E6E]";

function DuplicateMatchesAlert({
  matches,
  onConfirmExisting,
}: {
  matches: CheckinParticipantItem[];
  onConfirmExisting: (numero: number) => void;
}) {
  if (matches.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2 text-amber-900">
      <p className="text-[11px] font-extrabold">Nome parecido já está na lista — confirmar em vez de duplicar?</p>
      <div className="space-y-1.5">
        {matches.map((m) => (
          <div key={m.numero} className="flex items-center justify-between gap-2 rounded-lg bg-white border border-amber-200 px-2.5 py-1.5 text-slate-900">
            <span className="text-xs font-bold truncate">#{m.numero} {m.nome}</span>
            {m.checkedIn ? (
              <span className="text-[10.5px] font-extrabold text-emerald-700 shrink-0">Já presente</span>
            ) : (
              <button type="button" onClick={() => onConfirmExisting(m.numero)} className="rounded-lg bg-[#0D6E6E] hover:bg-[#095454] px-2.5 py-1 text-[11px] font-extrabold text-white shrink-0">
                Confirmar
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

interface AddParticipantFormProps {
  participants: CampaignParticipant[];
  sectors: string[];
  submitting: boolean;
  onSubmit: (draft: AddParticipantDraft) => Promise<boolean>;
  onConfirmExisting: (numero: number) => void;
  onOpenPortalSearch: () => void;
}

function PortalSearchTrigger({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="button-drawer-open-portal-search"
      className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#C0E0E0] bg-[#E3F2F2] hover:bg-[#d8eff1] text-[#095454] min-h-[42px] px-3.5 py-2 text-xs font-extrabold transition"
    >
      <Database className="w-4 h-4 text-[#0D6E6E]" />
      <span>Buscar no PMM</span>
    </button>
  );
}

function SubmitParticipantButton({ submitting, checkedIn, disabled }: { submitting: boolean; checkedIn: boolean; disabled: boolean }) {
  return (
    <button type="submit" disabled={disabled} data-testid="button-control-add-submit" className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white min-h-[48px] px-4 py-2.5 text-sm font-extrabold transition active:scale-[0.98] disabled:opacity-50">
      {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
      <span>{checkedIn ? "Adicionar e confirmar" : "Adicionar como pendente"}</span>
    </button>
  );
}

function AddParticipantForm({ participants, sectors, submitting, onSubmit, onConfirmExisting, onOpenPortalSearch }: AddParticipantFormProps) {
  const [nome, setNome] = useState("");
  const [setor, setSetor] = useState("");
  const [cargo, setCargo] = useState("");
  const [pronuncia, setPronuncia] = useState("");
  const [peso, setPeso] = useState(1);
  const [checkedIn, setCheckedIn] = useState(true);
  const duplicates = useMemo(() => findCheckinDuplicateSuggestions(participants, nome), [participants, nome]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (nome.trim().length < 2) return;
    const ok = await onSubmit({ nome, setor, cargo, pronuncia, peso, checkedIn });
    if (ok) { setNome(""); setSetor(""); setCargo(""); setPronuncia(""); setPeso(1); }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
      <PortalSearchTrigger onClick={onOpenPortalSearch} />
      <div className="space-y-1">
        <label htmlFor="ctrl-add-nome" className="text-xs font-bold text-slate-700 block">Nome completo *</label>
        <input id="ctrl-add-nome" required autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Maria da Silva" data-testid="input-control-add-name" className={fieldClass} />
      </div>
      <DuplicateMatchesAlert matches={duplicates} onConfirmExisting={onConfirmExisting} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label htmlFor="ctrl-add-setor" className="text-xs font-bold text-slate-700 block">Setor (opcional)</label>
          <input id="ctrl-add-setor" list="ctrl-sectors-list" value={setor} onChange={(e) => setSetor(e.target.value)} placeholder="Ex: SEMAD, DSTI" data-testid="input-control-add-setor" className={fieldClass} />
          <datalist id="ctrl-sectors-list">{sectors.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <div className="space-y-1">
          <label htmlFor="ctrl-add-cargo" className="text-xs font-bold text-slate-700 block">Cargo (opcional)</label>
          <input id="ctrl-add-cargo" value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ex: Analista" className={fieldClass} />
        </div>
      </div>
      <details className="rounded-xl border border-dashed border-[#C6C2B5] bg-[#F4F3EE]/70 px-3 py-2">
        <summary className="cursor-pointer text-xs font-extrabold text-[#095454]">Opções avançadas (TTS e Peso)</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5">
          <input value={pronuncia} onChange={(e) => setPronuncia(e.target.value)} placeholder="Pronúncia TTS" className={fieldClass} />
          <input type="number" min={1} max={20} value={peso} onChange={(e) => setPeso(Number(e.target.value) || 1)} placeholder="Peso (1–20)" className={fieldClass} />
        </div>
      </details>
      <label className="flex items-center justify-between gap-3 rounded-xl border border-[#DFDDD3] bg-[#F4F3EE] px-3.5 py-2.5 cursor-pointer">
        <span className="text-xs font-extrabold text-slate-800">Já marcar como presente</span>
        <input type="checkbox" checked={checkedIn} onChange={(e) => setCheckedIn(e.target.checked)} data-testid="checkbox-control-add-checkedin" className="w-5 h-5 accent-[#0D6E6E] rounded" />
      </label>
      <SubmitParticipantButton submitting={submitting} checkedIn={checkedIn} disabled={submitting || nome.trim().length < 2} />
    </form>
  );
}

interface AddParticipantDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  participants: CampaignParticipant[];
  sectors: string[];
  submitting: boolean;
  onAdd: (draft: AddParticipantDraft) => Promise<boolean>;
  onConfirmExisting: (numero: number) => void;
  onCampaignUpdated: (campaign: PublicCampaign) => void;
}

function AddParticipantContainer({ isMobile, open, onOpenChange, children }: { isMobile: boolean; open: boolean; onOpenChange: (v: boolean) => void; children: React.ReactNode }) {
  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="bg-white border-[#DFDDD3] text-[#0F2933] rounded-t-3xl px-4 pb-6 max-h-[92dvh]">
          <DrawerHeader className="px-0 text-left">
            <DrawerTitle className="text-base font-extrabold text-slate-900">Novo participante</DrawerTitle>
            <DrawerDescription className="text-xs text-slate-500">Cadastre rapidamente sem sair do controle de check-in.</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto pb-2">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl bg-white border-[#DFDDD3] text-[#0F2933]">
        <DialogHeader>
          <DialogTitle className="text-base font-extrabold text-slate-900">Novo participante</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">Cadastre rapidamente sem sair do controle de check-in.</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function AddParticipantDrawer({ open, onOpenChange, slug, participants, sectors, submitting, onAdd, onConfirmExisting, onCampaignUpdated }: AddParticipantDrawerProps) {
  const isMobile = useIsMobile();
  const [portalOpen, setPortalOpen] = useState(false);

  return (
    <>
      <AddParticipantContainer isMobile={isMobile} open={open} onOpenChange={onOpenChange}>
        <AddParticipantForm
          participants={participants}
          sectors={sectors}
          submitting={submitting}
          onSubmit={async (draft) => { const ok = await onAdd(draft); if (ok) onOpenChange(false); return ok; }}
          onConfirmExisting={(num) => { onConfirmExisting(num); onOpenChange(false); }}
          onOpenPortalSearch={() => { onOpenChange(false); setPortalOpen(true); }}
        />
      </AddParticipantContainer>
      <ImportacaoLogSearchModal
        open={portalOpen}
        onOpenChange={setPortalOpen}
        slug={slug}
        existingParticipants={participants}
        defaultCheckedIn={true}
        onImported={(res) => { onCampaignUpdated(res.campaign); onOpenChange(false); }}
      />
    </>
  );
}
