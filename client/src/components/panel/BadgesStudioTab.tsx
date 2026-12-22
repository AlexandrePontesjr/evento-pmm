import { useState } from "react";
import { Printer } from "lucide-react";
import type { Campaign, CampaignParticipant, ParticipantCategory } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { useToast } from "@/hooks/use-toast";
import { QrSvgCode } from "@/components/portal/QrSvgCode";

const BADGE_CATEGORIES: Array<{ id: ParticipantCategory; label: string; gradient: string }> = [
  { id: "SERVIDOR", label: "Servidor", gradient: "linear-gradient(145deg,#0D6E6E,#0F2933)" },
  { id: "VIP", label: "VIP", gradient: "linear-gradient(145deg,#B96D1F,#59320B)" },
  { id: "PALESTRANTE", label: "Palestrante", gradient: "linear-gradient(145deg,#5B53B8,#27225B)" },
  { id: "IMPRENSA", label: "Imprensa", gradient: "linear-gradient(145deg,#B83B48,#571920)" },
  { id: "STAFF", label: "Staff", gradient: "linear-gradient(145deg,#177E5B,#0C4230)" },
];

function getInitials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "PM";
}

function BadgePreviewCard({ p, cat }: { p: CampaignParticipant; cat: (typeof BADGE_CATEGORIES)[number] }) {
  const code = p.badgeCode || `PMM-CRED-${String(p.numero).padStart(4, "0")}`;
  return (
    <div className="w-full max-w-[280px] mx-auto rounded-2xl overflow-hidden bg-white border border-[#DFDDD3] text-center shadow-md">
      <div className="h-5 bg-[#EFEEE8] flex items-center justify-center"><span className="w-11 h-1.5 rounded-full bg-[#C5C2B7]" /></div>
      <div className="p-4 text-white" style={{ background: cat.gradient }}>
        <span className="inline-block font-mono text-[9.5px] font-bold tracking-widest bg-white/20 px-2.5 py-0.5 rounded-full mb-2">{cat.label.toUpperCase()}</span>
        <div className="w-14 h-14 rounded-full bg-white/95 text-[#0F2933] font-bold text-lg flex items-center justify-center mx-auto mb-2">{getInitials(p.nome)}</div>
        <div className="font-bold text-lg leading-tight">{p.nome}</div>
        <div className="text-[11px] opacity-90 mt-0.5">{p.setor || "SEMAD / PMM"}</div>
      </div>
      <div className="p-4 flex flex-col items-center gap-1.5">
        <div className="p-1.5 rounded-xl border border-[#DFDDD3]"><QrSvgCode value={code} size={96} /></div>
        <div className="font-mono text-[10px] text-[#71858E]">{code}</div>
      </div>
    </div>
  );
}

function PrintSheetGrid({ participants, format }: { participants: CampaignParticipant[]; format: "a4" | "thermal" }) {
  return (
    <div className={`hidden print:grid ${format === "a4" ? "grid-cols-2 gap-3" : "grid-cols-1"}`}>
      {participants.map((p) => (
        <div key={p.numero} className="border border-slate-300 rounded-xl p-4 text-center break-inside-avoid">
          <div className="text-[10px] font-mono font-bold uppercase text-slate-500">{p.categoria ?? "SERVIDOR"}</div>
          <div className="text-base font-bold text-slate-900 mt-1">{p.nome}</div>
          <div className="text-xs text-slate-600 mb-2">{p.setor || "PMM"}</div>
          <div className="flex justify-center"><QrSvgCode value={p.badgeCode || `PMM-CRED-${String(p.numero).padStart(4, "0")}`} size={format === "a4" ? 88 : 132} /></div>
        </div>
      ))}
    </div>
  );
}

function BadgeControlsCard({
  selectedCat, setSelectedCat, format, setFormat, pendingCount, canEdit, printing, onPrint,
}: {
  selectedCat: ParticipantCategory; setSelectedCat: (c: ParticipantCategory) => void;
  format: "a4" | "thermal"; setFormat: (f: "a4" | "thermal") => void;
  pendingCount: number; canEdit: boolean; printing: boolean; onPrint: () => void;
}) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-4 shadow-sm">
      <div>
        <span className="block text-xs font-extrabold text-[#0F2933] mb-2">Categoria</span>
        <div className="flex flex-wrap gap-2">
          {BADGE_CATEGORIES.map((c) => (
            <button key={c.id} type="button" onClick={() => setSelectedCat(c.id)} className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold ${selectedCat === c.id ? "bg-[#E3F2F2] border-[#0D6E6E] text-[#0D6E6E]" : "bg-[#F4F3EE] border-[#DFDDD3] text-[#4E636C]"}`}>{c.label}</button>
          ))}
        </div>
      </div>
      <div>
        <span className="block text-xs font-extrabold text-[#0F2933] mb-2">Formato de impressão</span>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setFormat("a4")} className={`min-h-[44px] rounded-xl border text-xs font-bold ${format === "a4" ? "bg-[#0F2933] text-white border-[#0F2933]" : "bg-white border-[#C6C2B5]"}`}>A4 (8 / folha)</button>
          <button type="button" onClick={() => setFormat("thermal")} className={`min-h-[44px] rounded-xl border text-xs font-bold ${format === "thermal" ? "bg-[#0F2933] text-white border-[#0F2933]" : "bg-white border-[#C6C2B5]"}`}>Térmica 100×150</button>
        </div>
      </div>
      <button type="button" disabled={!canEdit || printing} onClick={onPrint} className="w-full min-h-[46px] rounded-xl bg-[#0D6E6E] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60">
        <Printer className="w-4 h-4" />
        <span>Imprimir fila pendente ({pendingCount})</span>
      </button>
    </div>
  );
}

export function BadgesStudioTab({ campaign, canEdit, onCampaignUpdated }: { campaign: Campaign; canEdit: boolean; onCampaignUpdated: (c: Campaign) => void }) {
  const { toast } = useToast();
  const [selectedCat, setSelectedCat] = useState<ParticipantCategory>("SERVIDOR");
  const [format, setFormat] = useState<"a4" | "thermal">("a4");
  const [printing, setPrinting] = useState(false);

  const sample = campaign.participants[0] ?? { numero: 1, nome: "Mariana Costa", setor: "SEMAD · DSTI", peso: 1, checkedIn: true };
  const pending = campaign.participants.filter((p) => !p.badgePrinted);
  const catObj = BADGE_CATEGORIES.find((c) => c.id === selectedCat) ?? BADGE_CATEGORIES[0];

  const handlePrintBatch = async () => {
    setPrinting(true);
    try {
      const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/badges/print-batch`), {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || "Erro ao preparar fila.");
      if (data.campaign) onCampaignUpdated(data.campaign);
      toast({ title: `${data.printedCount} crachá(s) marcados para impressão` });
      window.print();
    } catch (err) {
      toast({ title: "Erro ao imprimir", description: err instanceof Error ? err.message : "Falha.", variant: "destructive" });
    } finally { setPrinting(false); }
  };

  return (
    <div className="space-y-4">
      <div><span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Crachá & Credenciamento</span><h1 className="text-xl font-bold text-[#0F2933]">Estúdio de Crachás</h1></div>
      <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-4 items-start print:hidden">
        <BadgePreviewCard p={sample} cat={catObj} />
        <BadgeControlsCard selectedCat={selectedCat} setSelectedCat={setSelectedCat} format={format} setFormat={setFormat} pendingCount={pending.length} canEdit={canEdit} printing={printing} onPrint={() => void handlePrintBatch()} />
      </div>
      <PrintSheetGrid participants={pending.length > 0 ? pending : campaign.participants} format={format} />
    </div>
  );
}
