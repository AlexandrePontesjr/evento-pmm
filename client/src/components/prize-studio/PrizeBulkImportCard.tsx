import { useRef, type ChangeEvent } from "react";
import { FileSpreadsheet, Sparkles, Upload } from "lucide-react";
import { PRIZE_IMPORT_EXAMPLE, type PrizeGroup, type PrizeTier } from "@shared/campaignSchema";
import type { ParsedPrizePreview } from "./prizeStudioTypes";

function PrizeImportExampleBox({ onFillExample }: { onFillExample: () => void }) {
  return (
    <div className="rounded-xl border border-[#DFDDD3] bg-[#F4F3EE]/80 p-3 space-y-2 text-[#0F2933]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#71858E]">Exemplo de lista aceita</span>
        <button type="button" onClick={onFillExample} data-testid="button-fill-prize-example" className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#C6C2B5] hover:bg-[#E3F2F2] hover:border-[#0D6E6E] px-2.5 py-1 text-[11px] font-bold text-[#0D6E6E] transition">
          <Sparkles className="w-3 h-3" />
          Preencher com exemplo
        </button>
      </div>
      <pre className="text-[11px] font-mono font-semibold text-[#4E636C] bg-white rounded-xl border border-[#DFDDD3] p-2.5 overflow-x-auto leading-relaxed whitespace-pre">
        {PRIZE_IMPORT_EXAMPLE}
      </pre>
    </div>
  );
}

function PrizeImportDefaultsRow({
  orderedGroups, groupById, importDefaultGroupId, importDefaultTier, onSelectGroup, onSelectTier,
}: {
  orderedGroups: PrizeGroup[];
  groupById: Map<string, PrizeGroup>;
  importDefaultGroupId: string;
  importDefaultTier: PrizeTier;
  onSelectGroup: (id: string) => void;
  onSelectTier: (tier: PrizeTier) => void;
}) {
  const handleGroupChange = (nextId: string) => {
    onSelectGroup(nextId);
    const found = groupById.get(nextId);
    if (found) onSelectTier(found.defaultTier);
  };
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div className="space-y-1">
        <label className="text-[11px] font-bold text-[#4E636C]">Grupo padrão (para linhas sem grupo)</label>
        <select value={importDefaultGroupId} onChange={(e) => handleGroupChange(e.target.value)} data-testid="select-import-default-group" className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none">
          <option value="">Sem grupo</option>
          {orderedGroups.map((g) => (<option key={g.id} value={g.id}>{g.name}</option>))}
        </select>
      </div>
      <div className="space-y-1">
        <label className="text-[11px] font-bold text-[#4E636C]">Suspense padrão (tier)</label>
        <select value={importDefaultTier} onChange={(e) => onSelectTier(e.target.value as PrizeTier)} data-testid="select-import-default-tier" className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none">
          <option value="standard">Padrão</option>
          <option value="special">Especial (+suspense)</option>
          <option value="master">Master (Grande Prêmio)</option>
        </select>
      </div>
    </div>
  );
}

function PrizeImportPreviewAndActions({
  parsedPreview, isImporting, onImport,
}: {
  parsedPreview: ParsedPrizePreview;
  isImporting: boolean;
  onImport: (replaceAll: boolean) => void;
}) {
  return (
    <>
      {parsedPreview.items.length > 0 && (
        <div data-testid="prize-import-preview" className="rounded-xl bg-[#E3F2F2] border border-[#C0E0E0] px-3 py-2 text-xs font-bold text-[#0D6E6E] flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Prévia: <strong>{parsedPreview.items.length}</strong> prêmio(s) • <strong>{parsedPreview.totalUnits}</strong> unidade(s)</span>
          {parsedPreview.newGroupNames.length > 0 && (
            <span className="rounded-full bg-[#FBF1E4] text-[#9C5A12] px-2 py-0.5 text-[11px] font-bold">
              +{parsedPreview.newGroupNames.length} grupo(s) novo(s): {parsedPreview.newGroupNames.join(", ")}
            </span>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onImport(false)} disabled={parsedPreview.items.length === 0 || isImporting} data-testid="button-import-prizes-append" className="rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white px-4 py-2 text-xs font-bold disabled:opacity-50 transition">
          {isImporting ? "Importando..." : "Adicionar à lista atual"}
        </button>
        <button type="button" onClick={() => onImport(true)} disabled={parsedPreview.items.length === 0 || isImporting} data-testid="button-import-prizes-replace" className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-50 transition">
          Substituir toda a lista
        </button>
      </div>
    </>
  );
}

export function PrizeBulkImportCard(props: {
  rawPrizePaste: string;
  onChangePaste: (val: string) => void;
  importDefaultGroupId: string;
  onSelectGroup: (id: string) => void;
  importDefaultTier: PrizeTier;
  onSelectTier: (tier: PrizeTier) => void;
  isImporting: boolean;
  orderedGroups: PrizeGroup[];
  groupById: Map<string, PrizeGroup>;
  parsedPreview: ParsedPrizePreview;
  onLoadFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onImport: (replaceAll: boolean) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  return (
    <section className="rounded-2xl bg-white border border-[#DFDDD3] shadow-sm p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-bold text-[#0F2933] flex items-center gap-2"><FileSpreadsheet className="w-4 h-4 text-[#0D6E6E] shrink-0" />Importação Rápida (Colar Lista)</h2>
        <div className="flex items-center gap-1.5">
          <input ref={fileInputRef} type="file" accept=".csv,.txt,text/csv,text/plain" onChange={props.onLoadFile} className="hidden" data-testid="input-prize-csv-file" />
          <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3 py-1.5 text-xs font-bold text-[#0F2933] transition">
            <Upload className="w-3.5 h-3.5 text-[#0D6E6E]" />Carregar CSV/TXT
          </button>
        </div>
      </div>
      <p className="text-xs font-medium text-[#4E636C]">
        Cole 1 prêmio por linha (ex.: <code>3x Caneca</code>) ou use colunas separadas por <code>;</code>, <code>,</code>, <code>|</code> ou Tab: <code>Título; Qtd; Grupo; Patrocinador; Setor</code>. Grupos novos mencionados na lista são criados automaticamente.
      </p>
      <PrizeImportExampleBox onFillExample={() => props.onChangePaste(PRIZE_IMPORT_EXAMPLE)} />
      <PrizeImportDefaultsRow orderedGroups={props.orderedGroups} groupById={props.groupById} importDefaultGroupId={props.importDefaultGroupId} importDefaultTier={props.importDefaultTier} onSelectGroup={props.onSelectGroup} onSelectTier={props.onSelectTier} />
      <textarea value={props.rawPrizePaste} onChange={(e) => props.onChangePaste(e.target.value)} rows={5} data-testid="textarea-prize-import" placeholder={"Kit Café Especial; 3; Brindes; Padaria Central\n3x Caneca Personalizada\nSmart TV 55\"; 1; Grande Prêmio"} className="w-full rounded-xl border border-[#C6C2B5] bg-white p-3 text-xs font-mono font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
      <PrizeImportPreviewAndActions parsedPreview={props.parsedPreview} isImporting={props.isImporting} onImport={props.onImport} />
    </section>
  );
}
