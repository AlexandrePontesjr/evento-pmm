import { Plus } from "lucide-react";
import type { PrizeGroup, PrizeTier } from "@shared/campaignSchema";

function PrizeManualFieldsGrid(props: {
  orderedGroups: PrizeGroup[];
  groupById: Map<string, PrizeGroup>;
  prizeGroupId: string;
  setPrizeGroupId: (v: string) => void;
  prizeTier: PrizeTier;
  setPrizeTier: (v: PrizeTier) => void;
  prizeQty: number;
  setPrizeQty: (v: number) => void;
  prizeSponsor: string;
  setPrizeSponsor: (v: string) => void;
  prizeSector: string;
  setPrizeSector: (v: string) => void;
}) {
  const handleSelectGroup = (nextId: string) => {
    props.setPrizeGroupId(nextId);
    const found = props.groupById.get(nextId);
    if (found) props.setPrizeTier(found.defaultTier);
  };
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select value={props.prizeGroupId} onChange={(e) => handleSelectGroup(e.target.value)} data-testid="select-prize-group" className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900">
          <option value="">Sem grupo</option>
          {props.orderedGroups.map((g) => (<option key={g.id} value={g.id}>{g.name}</option>))}
        </select>
        <select value={props.prizeTier} onChange={(e) => props.setPrizeTier(e.target.value as PrizeTier)} className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900">
          <option value="standard">Padrão</option>
          <option value="special">Especial (+suspense)</option>
          <option value="master">Master (Grande Prêmio)</option>
        </select>
        <input type="number" min={1} max={500} value={props.prizeQty} onChange={(e) => props.setPrizeQty(Number(e.target.value) || 1)} placeholder="Quantidade" className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input value={props.prizeSponsor} onChange={(e) => props.setPrizeSponsor(e.target.value)} placeholder="Patrocinador / Oferecimento (opcional)" className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900" />
        <input value={props.prizeSector} onChange={(e) => props.setPrizeSector(e.target.value)} placeholder="Restringir a setor (opcional)" className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900" />
      </div>
    </>
  );
}

export function PrizeManualAddCard(props: {
  orderedGroups: PrizeGroup[];
  groupById: Map<string, PrizeGroup>;
  prizeTitle: string;
  setPrizeTitle: (v: string) => void;
  prizeDesc: string;
  setPrizeDesc: (v: string) => void;
  prizeGroupId: string;
  setPrizeGroupId: (v: string) => void;
  prizeTier: PrizeTier;
  setPrizeTier: (v: PrizeTier) => void;
  prizeQty: number;
  setPrizeQty: (v: number) => void;
  prizeSponsor: string;
  setPrizeSponsor: (v: string) => void;
  prizeSector: string;
  setPrizeSector: (v: string) => void;
  onAddPrize: () => void;
}) {
  return (
    <section className="clay-card p-4 sm:p-6 space-y-3">
      <h2 className="font-display text-xl flex items-center gap-2"><Plus className="w-5 h-5 text-[#1e7880]" />Cadastrar Prêmio Manualmente</h2>
      <input value={props.prizeTitle} onChange={(e) => props.setPrizeTitle(e.target.value)} placeholder="Nome do prêmio (ex: TV 50'', Kit Café, Vale Jantar)" data-testid="input-prize-title" className="w-full rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900" />
      <input value={props.prizeDesc} onChange={(e) => props.setPrizeDesc(e.target.value)} placeholder="Descrição opcional" className="w-full rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900" />
      <PrizeManualFieldsGrid
        orderedGroups={props.orderedGroups} groupById={props.groupById}
        prizeGroupId={props.prizeGroupId} setPrizeGroupId={props.setPrizeGroupId}
        prizeTier={props.prizeTier} setPrizeTier={props.setPrizeTier}
        prizeQty={props.prizeQty} setPrizeQty={props.setPrizeQty}
        prizeSponsor={props.prizeSponsor} setPrizeSponsor={props.setPrizeSponsor}
        prizeSector={props.prizeSector} setPrizeSector={props.setPrizeSector}
      />
      <button type="button" onClick={props.onAddPrize} disabled={!props.prizeTitle.trim()} data-testid="button-add-prize" className="clay-btn clay-btn-teal rounded-xl px-5 py-2.5 text-xs font-black disabled:opacity-50">
        Adicionar à Fila de Prêmios
      </button>
    </section>
  );
}
