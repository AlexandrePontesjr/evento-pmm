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
        className={`rounded-full px-3 py-1 text-[11px] font-black border transition ${queueFilterGroupId === "all" ? "bg-[#1e7880] text-white border-[#1e7880]" : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"}`}
      >
        Todos ({totalCount})
      </button>
      {groupedQueueSections.map((sec) => (
        <button
          key={sec.key}
          type="button"
          onClick={() => onSelectFilter(sec.key)}
          className={`rounded-full px-3 py-1 text-[11px] font-black border inline-flex items-center gap-1.5 transition ${queueFilterGroupId === sec.key ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"}`}
        >
          {sec.group && <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: sec.group.color ?? "#1e7880" }} />}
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
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
      <div className="inline-flex items-center gap-1">
        <span className="text-[10px] font-black uppercase text-slate-400 mr-1">Qtd:</span>
        <button type="button" onClick={() => onChangeQty(-1)} disabled={p.quantity <= 1} aria-label="Diminuir quantidade" className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 disabled:opacity-35 flex items-center justify-center"><Minus className="w-3 h-3" /></button>
        <span className="font-mono text-xs font-black min-w-[26px] text-center tabular-nums">{p.quantity}x</span>
        <button type="button" onClick={() => onChangeQty(1)} disabled={p.quantity >= 500} aria-label="Aumentar quantidade" className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 disabled:opacity-35 flex items-center justify-center"><Plus className="w-3 h-3" /></button>
      </div>
      {orderedGroups.length > 0 && (
        <select value={p.groupId ?? ""} onChange={(e) => onChangeGroup(e.target.value)} aria-label={`Grupo do prêmio ${p.title}`} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 max-w-[180px]">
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
    <div data-testid={`prize-row-${p.id}`} className="rounded-xl bg-white border border-slate-200 p-3 space-y-2 text-slate-900">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono text-xs font-black text-slate-400">{globalIndex + 1}.</span>
            {p.tier === "master" && <Crown className="w-4 h-4 text-amber-500 shrink-0" />}
            <span className="font-black text-sm">{p.title}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${TIER_BADGE_CLASS[p.tier]}`}>{TIER_LABEL[p.tier]}</span>
          </div>
          {metadata && <div className="text-[11px] font-bold text-slate-500 mt-0.5">{metadata}</div>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => onMove(-1)} disabled={localIndex === 0} aria-label="Mover prêmio para cima" className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => onMove(1)} disabled={localIndex === sectionLength - 1} aria-label="Mover prêmio para baixo" className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={onDelete} aria-label="Remover prêmio" className="w-8 h-8 flex items-center justify-center rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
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
    <div className={showGroupHeader ? "rounded-2xl border border-slate-200/90 bg-slate-50/75 overflow-hidden" : "space-y-2.5"}>
      {showGroupHeader && (
        <button type="button" onClick={onToggleCollapse} className="w-full px-3.5 py-2.5 bg-white/90 border-b border-slate-200/80 flex items-center justify-between gap-2 text-left text-slate-900 hover:bg-slate-50 transition" style={{ borderLeft: `4px solid ${section.group?.color ?? "#94a3b8"}` }}>
          <div className="flex items-center gap-2 min-w-0">
            {isCollapsed ? <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
            <span className="font-black text-xs sm:text-sm truncate">{section.group ? section.group.name : "Sem grupo"}</span>
            {section.group && <span className={`rounded-full px-2 py-0.5 text-[10px] font-black shrink-0 ${TIER_BADGE_CLASS[section.group.defaultTier]}`}>{TIER_LABEL[section.group.defaultTier]}</span>}
          </div>
          <span className="text-[11px] font-bold text-slate-500 shrink-0 tabular-nums">{section.prizes.length} itens • {sectionUnits} un.</span>
        </button>
      )}
      {!isCollapsed && (
        <div className={showGroupHeader ? "p-2.5 space-y-2" : "space-y-2.5"}>
          {section.prizes.length === 0 ? (
            <p className="text-[11px] font-bold text-slate-400 text-center py-3">Nenhum prêmio neste grupo.</p>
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
    <section className="clay-card p-4 sm:p-6 space-y-4 lg:sticky lg:top-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl">Fila de Premiação ({props.totalPrizes})</h2>
        <span className="rounded-full bg-amber-100 text-amber-900 px-3 py-1 text-xs font-black">
          {props.totalPrizeUnits} {props.totalPrizeUnits === 1 ? "unidade" : "unidades"}
        </span>
      </div>
      {props.orderedGroups.length > 0 && props.totalPrizes > 0 && (
        <QueueFilterPills totalCount={props.totalPrizes} groupedQueueSections={props.groupedQueueSections} queueFilterGroupId={props.queueFilterGroupId} onSelectFilter={props.setQueueFilterGroupId} />
      )}
      {props.totalPrizes === 0 ? (
        <p className="text-xs font-bold opacity-60 py-10 text-center">Nenhum prêmio cadastrado ainda. Cole uma lista ao lado ou cadastre manualmente.</p>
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
