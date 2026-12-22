import { X } from "lucide-react";
import { MODULE_CATALOG, MODULE_GROUP_LABELS, type CampaignModules, type ModuleGroup, type ModuleId } from "@shared/campaignSchema";

interface ModulesBottomSheetProps {
  open: boolean;
  modules: CampaignModules;
  canEdit: boolean;
  savingId: ModuleId | null;
  onToggle: (moduleId: ModuleId) => void;
  onClose: () => void;
}

const GROUPS: ModuleGroup[] = ["essenciais", "pessoas", "experiencia", "palco", "pos_evento"];

function ToggleRow({
  item,
  enabled,
  canEdit,
  busy,
  onToggle,
}: {
  item: (typeof MODULE_CATALOG)[number];
  enabled: boolean;
  canEdit: boolean;
  busy: boolean;
  onToggle: (id: ModuleId) => void;
}) {
  return (
    <button
      type="button"
      disabled={!canEdit || busy}
      onClick={() => onToggle(item.id)}
      data-testid={`sheet-toggle-${item.id}`}
      className={`w-full min-h-[48px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition disabled:opacity-60 ${
        enabled
          ? "bg-[#E3F2F2] border-[#0D6E6E] text-[#0D6E6E]"
          : "bg-[#F4F3EE] border-[#DFDDD3] text-[#4E636C]"
      }`}
    >
      <div className="min-w-0">
        <strong className="block text-xs font-extrabold truncate">{item.name}</strong>
        <span className="block text-[10.5px] opacity-80 truncate">{item.description}</span>
      </div>
      <span className={`w-10 h-5 rounded-full relative shrink-0 transition ${enabled ? "bg-[#0D6E6E]" : "bg-[#CCC8BD]"}`}>
        <span className={`w-4 h-4 rounded-full bg-white shadow absolute top-0.5 transition ${enabled ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </span>
    </button>
  );
}

export function ModulesBottomSheet({ open, modules, canEdit, savingId, onToggle, onClose }: ModulesBottomSheetProps) {
  if (!open) return null;
  return (
    <div onClick={onClose} className="fixed inset-0 z-50 bg-[#0F2933]/50 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[84dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl p-4 pb-8 sm:pb-5 shadow-2xl space-y-3"
      >
        <div className="w-10 h-1 rounded-full bg-[#D2CFC5] mx-auto sm:hidden" />
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-lg text-[#0F2933]">Módulos do evento</h2>
            {!canEdit && <p className="text-[11px] text-[#71858E]">Visualização somente leitura</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-10 h-10 rounded-xl border border-[#DFDDD3] flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
        {GROUPS.map((group) => (
          <div key={group} className="space-y-1.5">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71858E]">
              {MODULE_GROUP_LABELS[group]}
            </div>
            {MODULE_CATALOG.filter((m) => m.group === group).map((item) => (
              <ToggleRow key={item.id} item={item} enabled={modules[item.id].enabled} canEdit={canEdit} busy={savingId === item.id} onToggle={onToggle} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
