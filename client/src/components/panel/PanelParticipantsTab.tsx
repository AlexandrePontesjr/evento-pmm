import { useMemo, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { resolveCampaignModules, type Campaign, type CampaignModules, type CampaignParticipant } from "@shared/campaignSchema";
import { campaignApi } from "@/lib/campaignApi";
import { useToast } from "@/hooks/use-toast";

interface PanelParticipantsTabProps {
  campaign: Campaign;
  canEdit: boolean;
  onCampaignUpdated: (next: Campaign) => void;
}

function buildDynamicTags(p: CampaignParticipant, modules: CampaignModules): Array<{ label: string; cls: string }> {
  const tags: Array<{ label: string; cls: string }> = [];
  if (modules.kits.enabled && p.tamanhoBlusa && p.tamanhoBlusa !== "NAO_QUERO") {
    tags.push({ label: `Blusa ${p.tamanhoBlusa}`, cls: "bg-[#E3F2F2] text-[#0D6E6E]" });
  }
  if (modules.buffet.enabled && (p.possuiAlergia || p.restricaoAlimentar?.trim())) {
    tags.push({ label: p.possuiAlergia ? "Alergia" : "Restrição", cls: "bg-[#FCEBEC] text-[#C23640]" });
  }
  if (modules.convidados.enabled) {
    const count = p.acompanhantes?.length ?? (p.possuiAcompanhante ? 1 : 0);
    if (count > 0) tags.push({ label: `+${count} acomp.`, cls: "bg-[#FBF1E4] text-[#9C5A12]" });
  }
  if (modules.acessibilidade.enabled && (p.acessibilidade?.items?.length ?? 0) > 0) {
    tags.push({ label: `LBI: ${p.acessibilidade!.items[0]}`, cls: "bg-[#EFEEF9] text-[#5B53B8]" });
  }
  if (modules.sorteio.enabled && p.numeroSorte) {
    tags.push({ label: p.numeroSorte, cls: "bg-[#0F2933] text-white font-mono" });
  }
  return tags;
}

function ParticipantCard({ p, modules, canEdit, busy, onToggle }: { p: CampaignParticipant; modules: CampaignModules; canEdit: boolean; busy: boolean; onToggle: (p: CampaignParticipant) => void }) {
  const tags = buildDynamicTags(p, modules);
  return (
    <article className="rounded-2xl bg-white border border-[#DFDDD3] p-3.5 space-y-2 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#F4F3EE] text-[#4E636C]">#{p.numero}</span>
            <strong className="text-sm text-[#0F2933] truncate">{p.nome}</strong>
          </div>
          <span className="block text-[11px] text-[#4E636C] mt-0.5">{[p.setor, p.categoria, p.mesa].filter(Boolean).join(" · ") || "Participante"}</span>
        </div>
        <button
          type="button"
          disabled={!canEdit || busy}
          onClick={() => onToggle(p)}
          className={`shrink-0 min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 border transition disabled:opacity-60 ${
            p.checkedIn ? "bg-[#E5F4EE] border-[#B6E2D1] text-[#177E5B]" : "bg-[#0D6E6E] border-[#0D6E6E] text-white"
          }`}
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : p.checkedIn ? <Check className="w-3.5 h-3.5" /> : null}
          <span>{p.checkedIn ? "Presente" : "Check-in"}</span>
        </button>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => <span key={t.label} className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${t.cls}`}>{t.label}</span>)}
        </div>
      )}
    </article>
  );
}

export function PanelParticipantsTab({ campaign, canEdit, onCampaignUpdated }: PanelParticipantsTabProps) {
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [busyNum, setBusyNum] = useState<number | null>(null);
  const modules = resolveCampaignModules(campaign);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return campaign.participants;
    return campaign.participants.filter((p) => `${p.numero} ${p.nome} ${p.setor ?? ""} ${p.numeroSorte ?? ""}`.toLowerCase().includes(q));
  }, [campaign.participants, query]);

  const handleToggle = async (p: CampaignParticipant) => {
    setBusyNum(p.numero);
    try {
      const res = await campaignApi.updateParticipant(campaign.slug, p.numero, { checkedIn: !p.checkedIn });
      onCampaignUpdated(res.campaign);
    } catch (err) {
      toast({ title: "Erro ao atualizar check-in", description: err instanceof Error ? err.message : "Falha.", variant: "destructive" });
    } finally {
      setBusyNum(null);
    }
  };

  return (
    <div className="space-y-3.5">
      <div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Pessoas</span>
        <h1 className="text-xl font-bold text-[#0F2933]">Participantes ({campaign.participants.length})</h1>
        <p className="text-xs text-[#4E636C]">Tags adaptadas exclusivamente aos módulos ativos neste evento.</p>
      </div>
      <div className="flex items-center gap-2 bg-white border border-[#DFDDD3] rounded-xl px-3 min-h-[44px]">
        <Search className="w-4 h-4 text-[#71858E]" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar nome, número ou setor..." className="w-full bg-transparent outline-none text-sm" />
      </div>
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-white border border-dashed border-[#C6C2B5] p-6 text-center text-xs font-bold text-[#71858E]">Nenhum participante encontrado.</div>
        ) : (
          filtered.map((p) => <ParticipantCard key={p.numero} p={p} modules={modules} canEdit={canEdit} busy={busyNum === p.numero} onToggle={(item) => void handleToggle(item)} />)
        )}
      </div>
    </div>
  );
}
