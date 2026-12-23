import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Crown, Minus, Plus, Trash2 } from "lucide-react";
import type { Prize, PrizeGroup } from "@shared/campaignSchema";
import { TIER_BADGE_CLASS, TIER_LABEL, type QueueSection, type QueueSectionEntry } from "./prizeStudioTypes";

function QueueFilterPills({
  totalCount, groupedQueueSections, queueFilterGroupId, onSelectFilter,
}: {
  totalCount: number;
  groupedQueueSections: QueueSection[];
  queueFilterGroupId: string;
  onSelectFilter: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        onClick={() => onSelectFilter("all")}
        className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${queueFilterGroupId === "all" ? "bg-[#0F2933] text-white border-[#0F2933]" : "bg-white text-[#4E636C] border-[#DFDDD3] hover:border-[#C6C2B5]"}`}
      >
        Todos ({totalCount})
      </button>
      {groupedQueueSections.map((sec) => (
        <button
          key={sec.key}
          type="button"
          onClick={() => onSelectFilter(sec.key)}
          className={`rounded-full px-3 py-1 text-[11px] font-bold border inline-flex items-center gap-1.5 transition ${queueFilterGroupId === sec.key ? "bg-[#0F2933] text-white border-[#0F2933]" : "bg-white text-[#4E636C] border-[#DFDDD3] hover:border-[#C6C2B5]"}`}
        >
          {sec.group && <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: sec.group.color ?? "#0D6E6E" }} />}
          <span>{sec.group ? sec.group.name : "Sem grupo"}</span>
          <span className="opacity-70">({sec.prizes.length})</span>
        </button>
      ))}
    </div>
  );
}

function PrizeQueueRowFooter({
  prize: p, orderedGroups, onChangeQty, onChangeGroup,
}: {
  prize: Prize;
  orderedGroups: PrizeGroup[];
  onChangeQty: (delta: number) => void;
  onChangeGroup: (groupId: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#DFDDD3]">
      <div className="inline-flex items-center gap-1">
        <span className="text-[10px] font-bold uppercase text-[#71858E] mr-1">Qtd:</span>
        <button type="button" onClick={() => onChangeQty(-1)} disabled={p.quantity <= 1} aria-label="Diminuir quantidade" className="w-6 h-6 rounded-md bg-[#F4F3EE] hover:bg-[#EAE8E0] text-[#0F2933] disabled:opacity-35 flex items-center justify-center"><Minus className="w-3 h-3" /></button>
        <span className="font-mono text-xs font-bold min-w-[26px] text-center tabular-nums text-[#0F2933]">{p.quantity}x</span>
        <button type="button" onClick={() => onChangeQty(1)} disabled={p.quantity >= 500} aria-label="Aumentar quantidade" className="w-6 h-6 rounded-md bg-[#F4F3EE] hover:bg-[#EAE8E0] text-[#0F2933] disabled:opacity-35 flex items-center justify-center"><Plus className="w-3 h-3" /></button>
      </div>
      {orderedGroups.length > 0 && (
        <select value={p.groupId ?? ""} onChange={(e) => onChangeGroup(e.target.value)} aria-label={`Grupo do prêmio ${p.title}`} className="rounded-lg border border-[#C6C2B5] bg-[#F4F3EE] px-2 py-1 text-[11px] font-bold text-[#0F2933] max-w-[180px]">
          <option value="">Sem grupo</option>
          {orderedGroups.map((g) => (<option key={g.id} value={g.id}>{g.name}</option>))}
        </select>
      )}
    </div>
  );
}

function PrizeQueueRowCard({
  prize: p, globalIndex, localIndex, sectionLength, orderedGroups, onMove, onDelete, onChangeQty, onChangeGroup,
}: {
  prize: Prize;
  globalIndex: number;
  localIndex: number;
  sectionLength: number;
  orderedGroups: PrizeGroup[];
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
  onChangeQty: (delta: number) => void;
  onChangeGroup: (groupId: string) => void;
}) {
  const metadata = [
    p.description,
    p.sponsorName ? `Patrocínio: ${p.sponsorName}` : "",
    p.eligibilityFilter?.sector ? `Setor: ${p.eligibilityFilter.sector}` : "",
  ].filter(Boolean).join(" • ");

  return (
    <div data-testid={`prize-row-${p.id}`} className="rounded-xl bg-white border border-[#DFDDD3] p-3 space-y-2 text-[#0F2933]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono text-xs font-bold text-[#71858E]">{globalIndex + 1}.</span>
            {p.tier === "master" && <Crown className="w-4 h-4 text-[#C9761F] shrink-0" />}
            <span className="font-bold text-sm">{p.title}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${TIER_BADGE_CLASS[p.tier]}`}>{TIER_LABEL[p.tier]}</span>
          </div>
          {metadata && <div className="text-[11px] font-semibold text-[#71858E] mt-0.5">{metadata}</div>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => onMove(-1)} disabled={localIndex === 0} aria-label="Mover prêmio para cima" className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#F4F3EE] hover:bg-[#EAE8E0] text-[#0F2933] disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => onMove(1)} disabled={localIndex === sectionLength - 1} aria-label="Mover prêmio para baixo" className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#F4F3EE] hover:bg-[#EAE8E0] text-[#0F2933] disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={onDelete} aria-label="Remover prêmio" className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#FCEBEC] hover:bg-rose-100 text-[#C23640]"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      </div>
      <PrizeQueueRowFooter prize={p} orderedGroups={orderedGroups} onChangeQty={onChangeQty} onChangeGroup={onChangeGroup} />
    </div>
  );
}

function PrizeQueueGroupSection({
  section, showGroupHeader, isCollapsed, orderedGroups, onToggleCollapse, onMovePrize, onDeletePrize, onChangeQty, onChangeGroup,
}: {
  section: QueueSection;
  showGroupHeader: boolean;
  isCollapsed: boolean;
  orderedGroups: PrizeGroup[];
  onToggleCollapse: () => void;
  onMovePrize: (entries: QueueSectionEntry[], localIdx: number, dir: -1 | 1) => void;
  onDeletePrize: (id: string) => void;
  onChangeQty: (prize: Prize, delta: number) => void;
  onChangeGroup: (prize: Prize, groupId: string) => void;
}) {
  const sectionUnits = section.prizes.reduce((s, item) => s + item.prize.quantity, 0);
  return (
    <div className={showGroupHeader ? "rounded-2xl border border-[#DFDDD3] bg-[#F4F3EE]/70 overflow-hidden" : "space-y-2.5"}>
      {showGroupHeader && (
        <button type="button" onClick={onToggleCollapse} className="w-full px-3.5 py-2.5 bg-white border-b border-[#DFDDD3] flex items-center justify-between gap-2 text-left text-[#0F2933] hover:bg-[#F4F3EE]/50 transition" style={{ borderLeft: `4px solid ${section.group?.color ?? "#71858E"}` }}>
          <div className="flex items-center gap-2 min-w-0">
            {isCollapsed ? <ChevronRight className="w-4 h-4 text-[#71858E] shrink-0" /> : <ChevronDown className="w-4 h-4 text-[#71858E] shrink-0" />}
            <span className="font-bold text-xs sm:text-sm truncate">{section.group ? section.group.name : "Sem grupo"}</span>
            {section.group && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${TIER_BADGE_CLASS[section.group.defaultTier]}`}>{TIER_LABEL[section.group.defaultTier]}</span>}
          </div>
          <span className="text-[11px] font-semibold text-[#71858E] shrink-0 tabular-nums">{section.prizes.length} itens • {sectionUnits} un.</span>
        </button>
      )}
      {!isCollapsed && (
        <div className={showGroupHeader ? "p-2.5 space-y-2" : "space-y-2.5"}>
          {section.prizes.length === 0 ? (
            <p className="text-[11px] font-semibold text-[#71858E] text-center py-3">Nenhum prêmio neste grupo.</p>
          ) : (
            section.prizes.map(({ prize, globalIndex }, localIdx) => (
              <PrizeQueueRowCard
                key={prize.id} prize={prize} globalIndex={globalIndex} localIndex={localIdx}
                sectionLength={section.prizes.length} orderedGroups={orderedGroups}
                onMove={(dir) => onMovePrize(section.prizes, localIdx, dir)}
                onDelete={() => onDeletePrize(prize.id)}
                onChangeQty={(delta) => onChangeQty(prize, delta)}
                onChangeGroup={(nextGroup) => onChangeGroup(prize, nextGroup)}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function PrizeQueueColumn(props: {
  totalPrizes: number;
  totalPrizeUnits: number;
  orderedGroups: PrizeGroup[];
  groupedQueueSections: QueueSection[];
  visibleSections: QueueSection[];
  queueFilterGroupId: string;
  setQueueFilterGroupId: (key: string) => void;
  collapsedGroups: Record<string, boolean>;
  toggleGroupCollapse: (key: string) => void;
  onMovePrize: (entries: QueueSectionEntry[], localIdx: number, dir: -1 | 1) => void;
  onDeletePrize: (id: string) => void;
  onChangeQty: (prize: Prize, delta: number) => void;
  onChangeGroup: (prize: Prize, groupId: string) => void;
}) {
  return (
    <section className="rounded-2xl bg-white border border-[#DFDDD3] shadow-sm p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-bold text-[#0F2933]">Fila de Premiação ({props.totalPrizes})</h2>
        <span className="rounded-full bg-[#FBF1E4] text-[#9C5A12] px-3 py-1 text-xs font-bold">
          {props.totalPrizeUnits} {props.totalPrizeUnits === 1 ? "unidade" : "unidades"}
        </span>
      </div>
      {props.orderedGroups.length > 0 && props.totalPrizes > 0 && (
        <QueueFilterPills totalCount={props.totalPrizes} groupedQueueSections={props.groupedQueueSections} queueFilterGroupId={props.queueFilterGroupId} onSelectFilter={props.setQueueFilterGroupId} />
      )}
      {props.totalPrizes === 0 ? (
        <p className="text-xs font-semibold text-[#71858E] py-8 text-center rounded-xl border border-dashed border-[#C6C2B5] bg-[#F4F3EE]/60">Nenhum prêmio cadastrado ainda. Cole uma lista acima ou cadastre manualmente.</p>
      ) : (
        <div className="space-y-3.5 max-h-[680px] overflow-y-auto pr-1">
          {props.visibleSections.map((section) => (
            <PrizeQueueGroupSection
              key={section.key} section={section} showGroupHeader={props.orderedGroups.length > 0}
              isCollapsed={Boolean(props.collapsedGroups[section.key])} orderedGroups={props.orderedGroups}
              onToggleCollapse={() => props.toggleGroupCollapse(section.key)}
              onMovePrize={props.onMovePrize} onDeletePrize={props.onDeletePrize}
              onChangeQty={props.onChangeQty} onChangeGroup={props.onChangeGroup}
            />
          ))}
        </div>
      )}
    </section>
  );
}
