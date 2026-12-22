import { MODULE_CATALOG } from "@shared/campaignSchema";
import { countDraftActiveModules, listDraftActiveLabels, type WizardDraft } from "./wizardHelpers";

export function WizardLivePreview({ draft }: { draft: WizardDraft }) {
  const count = countDraftActiveModules(draft);
  const labels = listDraftActiveLabels(draft);
  const meta = [draft.eventDate, draft.eventLocation].filter(Boolean).join(" · ") || "Data e local a definir";

  return (
    <aside
      className="rounded-2xl text-white p-4 sm:p-5 shadow-md lg:sticky lg:top-20"
      style={{ background: `linear-gradient(155deg, ${draft.accentColor}, #0F2933)` }}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-bold text-lg leading-tight break-words">{draft.name.trim() || "Novo Evento Modular"}</h3>
        <span className="shrink-0 font-mono text-[10px] font-bold bg-white/20 px-2.5 py-1 rounded-full">
          {count} ativos
        </span>
      </div>
      <p className="text-xs opacity-85 mt-1">{meta}</p>
      <div className="flex flex-wrap gap-1.5 mt-3">
        {labels.map((lbl) => (
          <span key={lbl} className="text-[11px] font-semibold bg-white/15 px-2.5 py-1 rounded-lg">
            {lbl}
          </span>
        ))}
      </div>
    </aside>
  );
}

export function WizardStepReview({ draft }: { draft: WizardDraft }) {
  const activeItems = MODULE_CATALOG.filter((m) => draft.modules[m.id].enabled);
  const inactiveItems = MODULE_CATALOG.filter((m) => !draft.modules[m.id].enabled);

  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 sm:p-5 space-y-3 shadow-sm">
      <div>
        <h2 className="font-bold text-lg text-[#0F2933]">Resumo do evento</h2>
        <p className="text-xs text-[#4E636C]">
          Apenas os módulos ativos aparecerão no painel, no portal mobile e nos relatórios.
        </p>
      </div>
      <div className="divide-y divide-[#DFDDD3]">
        {activeItems.map((item) => (
          <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
            <strong className="text-[#0F2933]">{item.name}</strong>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E5F4EE] text-[#177E5B] font-bold shrink-0">Ativo</span>
          </div>
        ))}
        {inactiveItems.length > 0 && (
          <div className="pt-3 text-[11px] text-[#71858E]">
            Desligados ({inactiveItems.length}): {inactiveItems.map((i) => i.shortLabel).join(", ")}
          </div>
        )}
      </div>
    </div>
  );
}
