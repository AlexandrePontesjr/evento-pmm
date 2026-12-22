import { ShieldOff } from "lucide-react";
import { MODULE_CATALOG, type ModuleId } from "@shared/campaignSchema";

interface ModuleDisabledEmptyStateProps {
  moduleId: ModuleId;
  canManage: boolean;
  onEnable: (moduleId: ModuleId) => void;
  onBack: () => void;
}

export function ModuleDisabledEmptyState({
  moduleId,
  canManage,
  onEnable,
  onBack,
}: ModuleDisabledEmptyStateProps) {
  const item = MODULE_CATALOG.find((m) => m.id === moduleId);
  return (
    <div className="rounded-2xl bg-white border border-dashed border-[#C6C2B5] p-8 text-center max-w-md mx-auto my-8 space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-[#F4F3EE] text-[#71858E] mx-auto flex items-center justify-center">
        <ShieldOff className="w-6 h-6" />
      </div>
      <h2 className="text-lg font-bold text-[#0F2933]">
        Módulo {item?.shortLabel ?? moduleId} desligado
      </h2>
      <p className="text-xs text-[#4E636C] leading-relaxed">
        Este módulo não está ativo neste evento. Nenhuma rota, coluna ou validação dele está sendo exposta.
      </p>
      <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-4 rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold text-[#0F2933]"
        >
          Voltar ao Resumo
        </button>
        {canManage && (
          <button
            type="button"
            onClick={() => onEnable(moduleId)}
            className="min-h-[44px] px-4 rounded-xl bg-[#0D6E6E] text-xs font-bold text-white"
          >
            Ativar {item?.shortLabel ?? moduleId}
          </button>
        )}
      </div>
    </div>
  );
}
