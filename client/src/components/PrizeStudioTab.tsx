import { useRef, useState } from "react";
import { FileSpreadsheet, Layers, Plus, Upload } from "lucide-react";
import type { PublicCampaign } from "@/lib/campaignApi";
import type { PrizeGroup, PrizeTier } from "@shared/campaignSchema";
import type { PrizeStudioTabProps } from "./prize-studio/prizeStudioTypes";
import {
  usePrizeBulkImportActions,
  usePrizeDerivedData,
  usePrizeGroupActions,
  usePrizeItemActions,
} from "./prize-studio/usePrizeStudioActions";
import { PrizeBulkImportCard } from "./prize-studio/PrizeBulkImportCard";
import { PrizeGroupsManagerCard } from "./prize-studio/PrizeGroupsManagerCard";
import { PrizeQueueColumn } from "./prize-studio/PrizeQueueColumn";

function PrizeQuickAddCard({
  orderedGroups, groupById, itemActions,
}: {
  orderedGroups: PrizeGroup[];
  groupById: Map<string, PrizeGroup>;
  itemActions: ReturnType<typeof usePrizeItemActions>;
}) {
  const handleGroupChange = (nextId: string) => {
    itemActions.setPrizeGroupId(nextId);
    const found = groupById.get(nextId);
    if (found) itemActions.setPrizeTier(found.defaultTier);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 p-3 rounded-xl bg-[#F4F3EE] border border-[#DFDDD3]">
        <input
          value={itemActions.prizeTitle}
          onChange={(e) => itemActions.setPrizeTitle(e.target.value)}
          placeholder="Nome do prêmio (ex: TV 50'', Kit Café)"
          data-testid="input-prize-title"
          className="flex-1 min-w-[180px] rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none"
        />
        <select value={itemActions.prizeGroupId} onChange={(e) => handleGroupChange(e.target.value)} data-testid="select-prize-group" className="rounded-xl border border-[#C6C2B5] bg-white px-2.5 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none">
          <option value="">Sem grupo</option>
          {orderedGroups.map((g) => (<option key={g.id} value={g.id}>{g.name}</option>))}
        </select>
        <input type="number" min={1} max={500} value={itemActions.prizeQty} onChange={(e) => itemActions.setPrizeQty(Number(e.target.value) || 1)} className="w-16 rounded-xl border border-[#C6C2B5] bg-white px-2.5 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
        <button type="button" onClick={() => void itemActions.handleAddPrize()} disabled={!itemActions.prizeTitle.trim()} data-testid="button-add-prize" className="inline-flex items-center gap-1 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white px-4 py-2 text-xs font-bold disabled:opacity-50 transition">
          <Plus className="w-3.5 h-3.5" />Adicionar
        </button>
      </div>
      <details className="rounded-xl border border-dashed border-[#C6C2B5] bg-[#F4F3EE]/70 p-3">
        <summary className="cursor-pointer text-xs font-extrabold text-[#0D6E6E]">Mais opções (descrição, suspense, patrocinador, setor)</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3">
          <input value={itemActions.prizeDesc} onChange={(e) => itemActions.setPrizeDesc(e.target.value)} placeholder="Descrição opcional" className="rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
          <select value={itemActions.prizeTier} onChange={(e) => itemActions.setPrizeTier(e.target.value as PrizeTier)} className="rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none">
            <option value="standard">Padrão</option>
            <option value="special">Especial (+suspense)</option>
            <option value="master">Master (Grande Prêmio)</option>
          </select>
          <input value={itemActions.prizeSponsor} onChange={(e) => itemActions.setPrizeSponsor(e.target.value)} placeholder="Patrocinador (opcional)" className="rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
          <input value={itemActions.prizeSector} onChange={(e) => itemActions.setPrizeSector(e.target.value)} placeholder="Restringir a setor (opcional)" className="rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
        </div>
      </details>
    </div>
  );
}

function PrizeStudioHeader({
  prizesCount, totalUnits, groupsCount, showGroups, showBulk, onToggleGroups, onToggleBulk, onOpenCsvPicker,
}: {
  prizesCount: number;
  totalUnits: number;
  groupsCount: number;
  showGroups: boolean;
  showBulk: boolean;
  onToggleGroups: () => void;
  onToggleBulk: () => void;
  onOpenCsvPicker: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Estúdio · Premiação</span>
        <h2 className="text-xl font-bold text-[#0F2933] leading-tight">Prêmios ({prizesCount})</h2>
        <p className="text-xs text-[#4E636C]">{totalUnits} unidade(s) no total · adição rápida em uma linha.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onToggleGroups} className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${showGroups ? "border-[#0D6E6E] bg-[#E3F2F2] text-[#0D6E6E]" : "border-[#C6C2B5] bg-white text-[#0F2933] hover:bg-[#F4F3EE]"}`}>
          <Layers className="w-3.5 h-3.5" />Grupos ({groupsCount})
        </button>
        <button type="button" onClick={onOpenCsvPicker} data-testid="button-import-prizes-csv" className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6C2B5] bg-white text-[#0F2933] hover:bg-[#F4F3EE] px-3 py-1.5 text-xs font-bold transition">
          <Upload className="w-3.5 h-3.5 text-[#0D6E6E]" />Importar CSV
        </button>
        <button type="button" onClick={onToggleBulk} className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${showBulk ? "border-[#0D6E6E] bg-[#E3F2F2] text-[#0D6E6E]" : "border-[#C6C2B5] bg-white text-[#0F2933] hover:bg-[#F4F3EE]"}`}>
          <FileSpreadsheet className="w-3.5 h-3.5" />{showBulk ? "Fechar lista" : "Colar lista"}
        </button>
      </div>
    </div>
  );
}

export default function PrizeStudioTab({ slug, campaign, pin, onCampaignUpdated }: PrizeStudioTabProps) {
  const [queueFilterGroupId, setQueueFilterGroupId] = useState<string>("all");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showBulk, setShowBulk] = useState(false);
  const [showGroups, setShowGroups] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bulk = usePrizeBulkImportActions(slug, pin, campaign.prizeGroups ?? [], onCampaignUpdated);
  const derived = usePrizeDerivedData(campaign, bulk.rawPrizePaste, queueFilterGroupId);
  const itemActions = usePrizeItemActions(slug, pin, campaign.prizes, onCampaignUpdated);
  const groupActions = usePrizeGroupActions(slug, pin, derived.orderedGroups, onCampaignUpdated, (deletedId) => {
    if (itemActions.prizeGroupId === deletedId) itemActions.setPrizeGroupId("");
    if (bulk.importDefaultGroupId === deletedId) bulk.setImportDefaultGroupId("");
    if (queueFilterGroupId === deletedId) setQueueFilterGroupId("all");
  });

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[#DFDDD3] bg-white shadow-sm p-5 sm:p-6 space-y-4">
        <input ref={fileInputRef} type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => bulk.handleLoadPrizeFile(e, () => setShowBulk(true))} className="hidden" data-testid="input-prizes-csv-file-direct" />
        <PrizeStudioHeader prizesCount={campaign.prizes.length} totalUnits={derived.totalPrizeUnits} groupsCount={derived.orderedGroups.length} showGroups={showGroups} showBulk={showBulk} onToggleGroups={() => setShowGroups((v) => !v)} onToggleBulk={() => setShowBulk((v) => !v)} onOpenCsvPicker={() => fileInputRef.current?.click()} />
        <PrizeQuickAddCard orderedGroups={derived.orderedGroups} groupById={derived.groupById} itemActions={itemActions} />
      </section>
      {showBulk && (
        <PrizeBulkImportCard
          rawPrizePaste={bulk.rawPrizePaste} onChangePaste={bulk.setRawPrizePaste} importDefaultGroupId={bulk.importDefaultGroupId} onSelectGroup={bulk.setImportDefaultGroupId}
          importDefaultTier={bulk.importDefaultTier} onSelectTier={bulk.setImportDefaultTier} isImporting={bulk.isImporting} orderedGroups={derived.orderedGroups} groupById={derived.groupById}
          parsedPreview={derived.parsedPreview} onLoadFile={bulk.handleLoadPrizeFile} onImport={(replaceAll) => void bulk.handleImportPrizes(derived.parsedPreview, replaceAll)}
        />
      )}
      {showGroups && (
        <PrizeGroupsManagerCard
          orderedGroups={derived.orderedGroups} prizes={campaign.prizes} groupNameInput={groupActions.groupNameInput} setGroupNameInput={groupActions.setGroupNameInput}
          groupTierInput={groupActions.groupTierInput} setGroupTierInput={groupActions.setGroupTierInput} groupColorInput={groupActions.groupColorInput} setGroupColorInput={groupActions.setGroupColorInput}
          editingGroupId={groupActions.editingGroupId} editGroupName={groupActions.editGroupName} setEditGroupName={groupActions.setEditGroupName}
          editGroupColor={groupActions.editGroupColor} setEditGroupColor={groupActions.setEditGroupColor} editGroupTier={groupActions.editGroupTier} setEditGroupTier={groupActions.setEditGroupTier}
          onCreateGroup={() => void groupActions.handleCreateGroup()} onStartEditGroup={groupActions.startEditGroup} onSaveEditGroup={() => void groupActions.handleSaveEditGroup()}
          onCancelEditGroup={() => groupActions.setEditingGroupId(null)} onMoveGroup={(idx, dir) => void groupActions.handleMoveGroup(idx, dir)} onDeleteGroup={(g) => void groupActions.handleDeleteGroup(g)}
        />
      )}
      <PrizeQueueColumn
        totalPrizes={campaign.prizes.length} totalPrizeUnits={derived.totalPrizeUnits} orderedGroups={derived.orderedGroups} groupedQueueSections={derived.groupedQueueSections}
        visibleSections={derived.visibleSections} queueFilterGroupId={queueFilterGroupId} setQueueFilterGroupId={setQueueFilterGroupId} collapsedGroups={collapsedGroups}
        toggleGroupCollapse={(key) => setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }))}
        onMovePrize={(entries, localIdx, dir) => void itemActions.handleMovePrizeWithinGroup(entries, localIdx, dir)}
        onDeletePrize={(id) => void itemActions.handleDeletePrize(id)} onChangeQty={(prize, delta) => void itemActions.handleChangePrizeQty(prize, delta)}
        onChangeGroup={(prize, nextGroup) => void itemActions.handleChangePrizeGroup(prize, nextGroup)}
      />
    </div>
  );
}
