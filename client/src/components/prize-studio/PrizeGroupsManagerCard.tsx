import { ArrowDown, ArrowUp, Check, FolderPlus, Layers, Pencil, Trash2, X } from "lucide-react";
import { PRIZE_GROUP_DEFAULT_COLORS, type Prize, type PrizeGroup, type PrizeTier } from "@shared/campaignSchema";
import { TIER_BADGE_CLASS, TIER_LABEL } from "./prizeStudioTypes";

function PrizeGroupColorSwatches({ selected, onSelect }: { selected: string; onSelect: (hex: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-mono text-[10px] font-bold uppercase text-[#71858E] mr-1">Cores:</span>
      {PRIZE_GROUP_DEFAULT_COLORS.map((hex) => (
        <button key={hex} type="button" onClick={() => onSelect(hex)} aria-label={`Selecionar cor ${hex}`} className={`w-5 h-5 rounded-full border-2 transition ${selected.toLowerCase() === hex.toLowerCase() ? "border-[#0F2933] scale-110" : "border-white shadow-sm"}`} style={{ backgroundColor: hex }} />
      ))}
    </div>
  );
}

function PrizeGroupCreateForm({
  groupNameInput, setGroupNameInput, groupTierInput, setGroupTierInput, groupColorInput, setGroupColorInput, onCreateGroup,
}: {
  groupNameInput: string;
  setGroupNameInput: (val: string) => void;
  groupTierInput: PrizeTier;
  setGroupTierInput: (val: PrizeTier) => void;
  groupColorInput: string;
  setGroupColorInput: (val: string) => void;
  onCreateGroup: () => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input value={groupNameInput} onChange={(e) => setGroupNameInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onCreateGroup(); } }} placeholder="Nome do grupo (ex: Brindes, Eletrodomésticos, Rodada Final)" data-testid="input-prize-group-name" className="sm:col-span-6 rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
        <select value={groupTierInput} onChange={(e) => setGroupTierInput(e.target.value as PrizeTier)} data-testid="select-prize-group-tier" className="sm:col-span-3 rounded-xl border border-[#C6C2B5] bg-white px-2.5 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none">
          <option value="standard">Padrão</option>
          <option value="special">Especial</option>
          <option value="master">Master</option>
        </select>
        <div className="sm:col-span-3 flex items-center gap-1.5">
          <input type="color" value={groupColorInput} onChange={(e) => setGroupColorInput(e.target.value)} title="Cor do grupo" className="w-9 h-9 rounded-xl border border-[#C6C2B5] cursor-pointer shrink-0 bg-white p-0.5" />
          <button type="button" onClick={onCreateGroup} disabled={!groupNameInput.trim()} data-testid="button-add-prize-group" className="bg-[#0D6E6E] hover:bg-[#095454] text-white flex-1 rounded-xl px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-50 transition">
            <FolderPlus className="w-3.5 h-3.5 shrink-0" />Criar
          </button>
        </div>
      </div>
      <PrizeGroupColorSwatches selected={groupColorInput} onSelect={setGroupColorInput} />
    </div>
  );
}

function PrizeGroupRowItem({
  group, index, total, count, isEditing, editState, onStartEdit, onSaveEdit, onCancelEdit, onMove, onDelete,
}: {
  group: PrizeGroup;
  index: number;
  total: number;
  count: number;
  isEditing: boolean;
  editState: { name: string; setName: (v: string) => void; color: string; setColor: (v: string) => void; tier: PrizeTier; setTier: (v: PrizeTier) => void };
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  return (
    <div data-testid={`prize-group-row-${group.id}`} className="rounded-xl bg-white border border-[#DFDDD3] p-2.5 flex items-center justify-between gap-2 text-[#0F2933]">
      {isEditing ? (
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <input type="color" value={editState.color} onChange={(e) => editState.setColor(e.target.value)} className="w-8 h-8 rounded-lg border border-[#C6C2B5] cursor-pointer shrink-0" />
          <input value={editState.name} onChange={(e) => editState.setName(e.target.value)} className="flex-1 min-w-[120px] rounded-lg border border-[#C6C2B5] px-2.5 py-1.5 text-xs font-bold text-[#0F2933]" />
          <select value={editState.tier} onChange={(e) => editState.setTier(e.target.value as PrizeTier)} className="rounded-lg border border-[#C6C2B5] px-2 py-1.5 text-xs font-bold text-[#0F2933]">
            <option value="standard">Padrão</option><option value="special">Especial</option><option value="master">Master</option>
          </select>
          <button type="button" onClick={onSaveEdit} aria-label="Salvar grupo" className="w-8 h-8 rounded-lg bg-[#E5F4EE] text-[#177E5B] hover:bg-emerald-100 flex items-center justify-center"><Check className="w-4 h-4" /></button>
          <button type="button" onClick={onCancelEdit} aria-label="Cancelar edição" className="w-8 h-8 rounded-lg bg-[#F4F3EE] text-[#4E636C] hover:bg-[#EAE8E0] flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: group.color ?? "#0D6E6E" }} />
            <span className="font-bold text-xs sm:text-sm truncate">{group.name}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${TIER_BADGE_CLASS[group.defaultTier]}`}>{TIER_LABEL[group.defaultTier]}</span>
            <span className="text-[11px] font-semibold text-[#71858E] shrink-0">({count})</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={onStartEdit} aria-label={`Editar grupo ${group.name}`} className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#F4F3EE] hover:bg-[#EAE8E0] text-[#4E636C]"><Pencil className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Mover grupo para cima" className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#F4F3EE] hover:bg-[#EAE8E0] text-[#0F2933] disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => onMove(1)} disabled={index === total - 1} aria-label="Mover grupo para baixo" className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#F4F3EE] hover:bg-[#EAE8E0] text-[#0F2933] disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={onDelete} aria-label={`Remover grupo ${group.name}`} title="Remover grupo (os prêmios ficam em Sem grupo)" className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#FCEBEC] hover:bg-rose-100 text-[#C23640]"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        </>
      )}
    </div>
  );
}

export function PrizeGroupsManagerCard(props: {
  orderedGroups: PrizeGroup[];
  prizes: Prize[];
  groupNameInput: string;
  setGroupNameInput: (v: string) => void;
  groupTierInput: PrizeTier;
  setGroupTierInput: (v: PrizeTier) => void;
  groupColorInput: string;
  setGroupColorInput: (v: string) => void;
  editingGroupId: string | null;
  editGroupName: string;
  setEditGroupName: (v: string) => void;
  editGroupColor: string;
  setEditGroupColor: (v: string) => void;
  editGroupTier: PrizeTier;
  setEditGroupTier: (v: PrizeTier) => void;
  onCreateGroup: () => void;
  onStartEditGroup: (group: PrizeGroup) => void;
  onSaveEditGroup: () => void;
  onCancelEditGroup: () => void;
  onMoveGroup: (idx: number, dir: -1 | 1) => void;
  onDeleteGroup: (group: PrizeGroup) => void;
}) {
  const { orderedGroups, prizes } = props;
  const editState = { name: props.editGroupName, setName: props.setEditGroupName, color: props.editGroupColor, setColor: props.setEditGroupColor, tier: props.editGroupTier, setTier: props.setEditGroupTier };
  return (
    <section className="rounded-2xl bg-white border border-[#DFDDD3] shadow-sm p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-bold text-[#0F2933] flex items-center gap-2"><Layers className="w-4 h-4 text-[#0D6E6E] shrink-0" />Grupos de Prêmios ({orderedGroups.length})</h2>
        <span className="text-[11px] font-semibold text-[#71858E]">A ordem dos grupos define a ordem da fila</span>
      </div>
      <PrizeGroupCreateForm groupNameInput={props.groupNameInput} setGroupNameInput={props.setGroupNameInput} groupTierInput={props.groupTierInput} setGroupTierInput={props.setGroupTierInput} groupColorInput={props.groupColorInput} setGroupColorInput={props.setGroupColorInput} onCreateGroup={props.onCreateGroup} />
      {orderedGroups.length === 0 ? (
        <p className="text-xs font-semibold text-[#71858E] py-2">Nenhum grupo criado ainda. Crie grupos aqui ou informe a coluna Grupo na importação em lote.</p>
      ) : (
        <div className="space-y-2">
          {orderedGroups.map((g, idx) => (
            <PrizeGroupRowItem key={g.id} group={g} index={idx} total={orderedGroups.length} count={prizes.filter((p) => p.groupId === g.id).length} isEditing={props.editingGroupId === g.id} editState={editState} onStartEdit={() => props.onStartEditGroup(g)} onSaveEdit={props.onSaveEditGroup} onCancelEdit={props.onCancelEditGroup} onMove={(dir) => props.onMoveGroup(idx, dir)} onDelete={() => props.onDeleteGroup(g)} />
          ))}
        </div>
      )}
    </section>
  );
}
