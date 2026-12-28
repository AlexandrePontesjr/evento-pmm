import { useMemo, useState } from "react";
import { Printer } from "lucide-react";
import type { Campaign, CampaignParticipant } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { useToast } from "@/hooks/use-toast";
import { PrintableBadgeCard } from "./PrintableBadgeCard";

type PrintScope = "all" | "pending" | "single" | "blank";
type PrintFormat = "a4" | "thermal";
interface BadgePrintItem { key: string; participant?: CampaignParticipant | null; }
interface PrintSheetProps { items: BadgePrintItem[]; format: PrintFormat; blankMode: boolean; showSector: boolean; showQr: boolean; showCutGuides: boolean; }

function resolvePrintItems(printScope: PrintScope, participants: CampaignParticipant[], pending: CampaignParticipant[], selectedNumero: number | null, blankCount: number): BadgePrintItem[] {
  if (printScope === "blank") {
    return Array.from({ length: Math.min(60, Math.max(1, blankCount)) }, (_, idx) => ({ key: `blank-${idx}`, participant: null }));
  }
  if (printScope === "single") {
    const found = participants.find((p) => p.numero === selectedNumero) ?? participants[0];
    return found ? [{ key: `p-${found.numero}`, participant: found }] : [];
  }
  return (printScope === "pending" ? pending : participants).map((p) => ({ key: `p-${p.numero}`, participant: p }));
}

function BadgePrintStyles({ format }: { format: PrintFormat }) {
  const pageRule = format === "a4" ? "@page { size: A4 portrait; margin: 6mm; }" : "@page { size: 100mm 150mm; margin: 0; }";
  return <style>{`@media print { ${pageRule} body { margin: 0 !important; background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }`}</style>;
}

function PrintSheetGrid({ items, format, blankMode, showSector, showQr, showCutGuides }: PrintSheetProps) {
  const isA4 = format === "a4";
  const wrapClass = isA4 ? "hidden print:grid grid-cols-2 gap-[6mm] justify-items-center items-start" : "hidden print:block";
  return (
    <div className={wrapClass}>
      {items.map((item, idx) => {
        const sizeClass = isA4 ? "w-[95mm] h-[138mm] break-inside-avoid" : `w-[100mm] h-[150mm] ${idx < items.length - 1 ? "break-after-page" : ""}`;
        return (
          <div key={item.key} className={sizeClass}>
            <PrintableBadgeCard participant={item.participant} blankMode={blankMode} showSector={showSector} showQr={showQr} showPunchMark={showCutGuides} showCutGuides={isA4 && showCutGuides} className="w-full h-full" />
          </div>
        );
      })}
    </div>
  );
}

function ScopeExtraInput({ printScope, participants, selectedNumero, setSelectedNumero, blankCount, setBlankCount }: {
  printScope: PrintScope; participants: CampaignParticipant[]; selectedNumero: number | null;
  setSelectedNumero: (v: number) => void; blankCount: number; setBlankCount: (v: number) => void;
}) {
  if (printScope === "single" && participants.length > 0) {
    return (
      <select value={selectedNumero ?? participants[0].numero} onChange={(e) => setSelectedNumero(Number(e.target.value))} aria-label="Selecionar participante para o crachá" className="w-full min-h-[42px] rounded-xl border border-[#C6C2B5] bg-white px-3 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none">
        {participants.map((p) => <option key={p.numero} value={p.numero}>#{p.numero} — {p.nome}</option>)}
      </select>
    );
  }
  if (printScope === "blank") {
    return (
      <label className="flex items-center justify-between gap-2 text-xs font-bold text-[#4E636C] bg-[#F4F3EE] border border-[#DFDDD3] rounded-xl px-3 py-2">
        <span>Quantidade em branco (igual à foto)</span>
        <input type="number" min={1} max={60} value={blankCount} onChange={(e) => setBlankCount(Math.min(60, Math.max(1, Number(e.target.value) || 1)))} data-testid="input-badge-blank-count" className="w-16 rounded-lg border border-[#C6C2B5] bg-white px-2 py-1 text-center text-xs font-extrabold text-[#0F2933]" />
      </label>
    );
  }
  return null;
}

function ScopeSelector(props: {
  printScope: PrintScope; setPrintScope: (v: PrintScope) => void; totalCount: number; pendingCount: number;
  blankCount: number; setBlankCount: (v: number) => void; participants: CampaignParticipant[];
  selectedNumero: number | null; setSelectedNumero: (v: number) => void;
}) {
  const options: Array<{ id: PrintScope; label: string }> = [
    { id: "all", label: `Todos (${props.totalCount})` },
    { id: "pending", label: `Pendentes (${props.pendingCount})` },
    { id: "single", label: "1 participante" },
    { id: "blank", label: "Em branco" },
  ];
  return (
    <div className="space-y-2.5">
      <span className="block text-xs font-extrabold text-[#0F2933]">Conteúdo / Lote</span>
      <div className="grid grid-cols-2 gap-2">
        {options.map((opt) => (
          <button key={opt.id} type="button" onClick={() => props.setPrintScope(opt.id)} data-testid={`badge-scope-${opt.id}`} className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold transition ${props.printScope === opt.id ? "bg-[#E3F2F2] border-[#0D6E6E] text-[#0D6E6E]" : "bg-[#F4F3EE] border-[#DFDDD3] text-[#4E636C] hover:bg-[#EAE8E0]"}`}>
            {opt.label}
          </button>
        ))}
      </div>
      <ScopeExtraInput printScope={props.printScope} participants={props.participants} selectedNumero={props.selectedNumero} setSelectedNumero={props.setSelectedNumero} blankCount={props.blankCount} setBlankCount={props.setBlankCount} />
    </div>
  );
}

function BadgeFormatSelector({ format, setFormat }: { format: PrintFormat; setFormat: (f: PrintFormat) => void }) {
  return (
    <div className="space-y-2 border-t border-[#DFDDD3] pt-3">
      <span className="block text-xs font-extrabold text-[#0F2933]">Formato de impressão</span>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setFormat("a4")} className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold transition ${format === "a4" ? "bg-[#0F2933] text-white border-[#0F2933]" : "bg-white border-[#C6C2B5] text-[#0F2933] hover:bg-[#F4F3EE]"}`}>A4 (4 / folha · 95×138mm)</button>
        <button type="button" onClick={() => setFormat("thermal")} className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold transition ${format === "thermal" ? "bg-[#0F2933] text-white border-[#0F2933]" : "bg-white border-[#C6C2B5] text-[#0F2933] hover:bg-[#F4F3EE]"}`}>Individual (100×150mm)</button>
      </div>
    </div>
  );
}

function BadgeOptionsCard({ printScope, showSector, setShowSector, showQr, setShowQr, showCutGuides, setShowCutGuides }: {
  printScope: PrintScope; showSector: boolean; setShowSector: (v: boolean) => void;
  showQr: boolean; setShowQr: (v: boolean) => void; showCutGuides: boolean; setShowCutGuides: (v: boolean) => void;
}) {
  return (
    <div className="space-y-2 border-t border-[#DFDDD3] pt-3">
      <span className="block text-xs font-extrabold text-[#0F2933]">Opções</span>
      {printScope !== "blank" && (
        <>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#0F2933] cursor-pointer"><input type="checkbox" checked={showSector} onChange={(e) => setShowSector(e.target.checked)} className="w-4 h-4 rounded accent-[#0D6E6E]" />Exibir setor / cargo abaixo do nome</label>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#0F2933] cursor-pointer"><input type="checkbox" checked={showQr} onChange={(e) => setShowQr(e.target.checked)} className="w-4 h-4 rounded accent-[#0D6E6E]" />Incluir QR Code no campo branco</label>
        </>
      )}
      <label className="flex items-center gap-2 text-xs font-semibold text-[#0F2933] cursor-pointer"><input type="checkbox" checked={showCutGuides} onChange={(e) => setShowCutGuides(e.target.checked)} className="w-4 h-4 rounded accent-[#0D6E6E]" />Guias de corte e marca do furo</label>
    </div>
  );
}

function BadgeControlsCard(props: {
  printScope: PrintScope; setPrintScope: (v: PrintScope) => void; format: PrintFormat; setFormat: (f: PrintFormat) => void;
  participants: CampaignParticipant[]; pendingCount: number; selectedNumero: number | null; setSelectedNumero: (v: number) => void;
  blankCount: number; setBlankCount: (v: number) => void; showSector: boolean; setShowSector: (v: boolean) => void;
  showQr: boolean; setShowQr: (v: boolean) => void; showCutGuides: boolean; setShowCutGuides: (v: boolean) => void;
  itemsCount: number; printing: boolean; onPrint: () => void;
}) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-4 shadow-sm">
      <ScopeSelector printScope={props.printScope} setPrintScope={props.setPrintScope} totalCount={props.participants.length} pendingCount={props.pendingCount} blankCount={props.blankCount} setBlankCount={props.setBlankCount} participants={props.participants} selectedNumero={props.selectedNumero} setSelectedNumero={props.setSelectedNumero} />
      <BadgeFormatSelector format={props.format} setFormat={props.setFormat} />
      <BadgeOptionsCard printScope={props.printScope} showSector={props.showSector} setShowSector={props.setShowSector} showQr={props.showQr} setShowQr={props.setShowQr} showCutGuides={props.showCutGuides} setShowCutGuides={props.setShowCutGuides} />
      <button type="button" disabled={props.printing || props.itemsCount === 0} onClick={props.onPrint} data-testid="button-print-badges" className="w-full min-h-[46px] rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-50">
        <Printer className="w-4 h-4" /><span>{props.printing ? "Preparando..." : `Imprimir ${props.itemsCount} crachá(s)`}</span>
      </button>
      <p className="text-[11px] text-[#71858E] leading-snug">Dica: na janela de impressão, mantenha <strong>Gráficos de segundo plano</strong> ativo e margens no mínimo para corte fiel ao modelo.</p>
    </div>
  );
}

function triggerPrintAfterFrame() {
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.print()));
}

function useBadgePrintAction(campaign: Campaign, canEdit: boolean, printScope: PrintScope, printItems: BadgePrintItem[], onCampaignUpdated: (c: Campaign) => void) {
  const { toast } = useToast();
  const [printing, setPrinting] = useState(false);
  const handlePrint = async () => {
    const numbers = printItems.map((i) => i.participant?.numero).filter((n): n is number => typeof n === "number");
    if (printScope === "blank" || !canEdit || numbers.length === 0) { triggerPrintAfterFrame(); return; }
    setPrinting(true);
    try {
      const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/badges/print-batch`), {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ participantNumbers: numbers }),
      });
      const data = await res.json();
      if (res.ok && data.campaign) onCampaignUpdated(data.campaign);
      if (res.ok) toast({ title: `${data.printedCount ?? numbers.length} crachá(s) prontos para impressão` });
      triggerPrintAfterFrame();
    } catch { triggerPrintAfterFrame(); } finally { setPrinting(false); }
  };
  return { printing, handlePrint };
}

export function BadgesStudioTab({ campaign, canEdit, onCampaignUpdated }: { campaign: Campaign; canEdit: boolean; onCampaignUpdated: (c: Campaign) => void }) {
  const [printScope, setPrintScope] = useState<PrintScope>("all");
  const [format, setFormat] = useState<PrintFormat>("a4");
  const [selectedNumero, setSelectedNumero] = useState<number | null>(campaign.participants[0]?.numero ?? null);
  const [blankCount, setBlankCount] = useState(4);
  const [showSector, setShowSector] = useState(true);
  const [showQr, setShowQr] = useState(false);
  const [showCutGuides, setShowCutGuides] = useState(true);

  const pending = useMemo(() => campaign.participants.filter((p) => !p.badgePrinted), [campaign.participants]);
  const printItems = useMemo(() => resolvePrintItems(printScope, campaign.participants, pending, selectedNumero, blankCount), [printScope, campaign.participants, pending, selectedNumero, blankCount]);
  const previewParticipant = printScope === "blank" ? null : (printItems[0]?.participant ?? campaign.participants[0] ?? null);
  const { printing, handlePrint } = useBadgePrintAction(campaign, canEdit, printScope, printItems, onCampaignUpdated);

  return (
    <div className="space-y-4">
      <BadgePrintStyles format={format} />
      <div className="print:hidden">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Crachá & Credenciamento</span>
        <h1 className="text-xl font-bold text-[#0F2933]">Estúdio de Crachás</h1>
        <p className="text-xs text-[#4E636C]">Modelo oficial Gente que Trabalha · Conecta+ Manaus · Prefeitura de Manaus.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-[310px_1fr] gap-5 items-start print:hidden">
        <div className="flex flex-col items-center gap-2">
          <PrintableBadgeCard participant={previewParticipant} blankMode={printScope === "blank"} showSector={showSector} showQr={showQr} showPunchMark className="w-full max-w-[290px] rounded-xl shadow-lg border border-[#2C6998]/30" />
          <span className="font-mono text-[10.5px] font-semibold text-[#71858E]">Prévia · {format === "a4" ? "95×138mm (4 por A4)" : "100×150mm (individual)"}</span>
        </div>
        <BadgeControlsCard printScope={printScope} setPrintScope={setPrintScope} format={format} setFormat={setFormat} participants={campaign.participants} pendingCount={pending.length} selectedNumero={selectedNumero} setSelectedNumero={setSelectedNumero} blankCount={blankCount} setBlankCount={setBlankCount} showSector={showSector} setShowSector={setShowSector} showQr={showQr} setShowQr={setShowQr} showCutGuides={showCutGuides} setShowCutGuides={setShowCutGuides} itemsCount={printItems.length} printing={printing} onPrint={() => void handlePrint()} />
      </div>
      <PrintSheetGrid items={printItems} format={format} blankMode={printScope === "blank"} showSector={showSector} showQr={showQr} showCutGuides={showCutGuides} />
    </div>
  );
}
