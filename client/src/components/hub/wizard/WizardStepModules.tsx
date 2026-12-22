import { MODULE_CATALOG, MODULE_GROUP_LABELS, type CampaignModules, type ModuleCatalogItem, type ModuleGroup, type ModuleId } from "@shared/campaignSchema";
import type { WizardDraft } from "./wizardHelpers";

interface WizardStepModulesProps {
  draft: WizardDraft;
  onToggle: (moduleId: ModuleId) => void;
  onUpdateConfig: <K extends ModuleId>(moduleId: K, patch: Partial<CampaignModules[K]>) => void;
}

const GROUPS: ModuleGroup[] = ["essenciais", "pessoas", "experiencia", "palco", "pos_evento"];

function SubSelect({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (v: string) => void }) {
  return (
    <div onClick={(e) => e.stopPropagation()} className="mt-2.5 pt-2.5 border-t border-dashed border-[#C7DFDF] flex items-center justify-between gap-2 text-xs font-bold text-[#0D6E6E]">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-[38px] rounded-lg border border-[#B1D4D4] bg-white px-2 text-xs font-bold text-[#0F2933]">
        {options.map(([optVal, optLabel]) => <option key={optVal} value={optVal}>{optLabel}</option>)}
      </select>
    </div>
  );
}

function ModuleSubConfig({ moduleId, draft, onUpdateConfig }: { moduleId: ModuleId; draft: WizardDraft; onUpdateConfig: WizardStepModulesProps["onUpdateConfig"] }) {
  if (moduleId === "inscricao") return <SubSelect label="Modo" value={draft.modules.inscricao.mode} onChange={(v) => onUpdateConfig("inscricao", { mode: v as CampaignModules["inscricao"]["mode"] })} options={[["aberta", "Aberta"], ["pre_lista", "Pré-lista"], ["aprovacao", "Aprovação"]]} />;
  if (moduleId === "cracha") return <SubSelect label="Saída" value={draft.modules.cracha.printFormat} onChange={(v) => onUpdateConfig("cracha", { printFormat: v as CampaignModules["cracha"]["printFormat"] })} options={[["digital", "Só digital"], ["termica_100x150", "Térmica 100×150"], ["a4_8", "A4 (8/folha)"]]} />;
  if (moduleId === "convidados") return <SubSelect label="Limite acomp." value={String(draft.modules.convidados.maxCompanions)} onChange={(v) => onUpdateConfig("convidados", { maxCompanions: Number(v) })} options={[["0", "Só VIP"], ["1", "1 acomp."], ["2", "Até 2"], ["3", "Até 3"]]} />;
  if (moduleId === "buffet") return <SubSelect label="Cardápio" value={draft.modules.buffet.menuPreset} onChange={(v) => onUpdateConfig("buffet", { menuPreset: v as CampaignModules["buffet"]["menuPreset"] })} options={[["coquetel", "Coquetel"], ["coffee_almoco", "Coffee + Almoço"], ["coffee", "Coffee"], ["jantar", "Jantar"]]} />;
  if (moduleId === "sorteio") return <SubSelect label="Mídia BT" value={draft.modules.sorteio.printMedia} onChange={(v) => onUpdateConfig("sorteio", { printMedia: v as CampaignModules["sorteio"]["printMedia"] })} options={[["digital", "Só digital"], ["ticket_58mm", "Ticket 58mm"], ["pulseira_tyvek", "Pulseira Tyvek"]]} />;
  if (moduleId === "certificados") return <SubSelect label="Freq. mínima" value={String(draft.modules.certificados.minAttendancePercent)} onChange={(v) => onUpdateConfig("certificados", { minAttendancePercent: Number(v) })} options={[["75", "75%"], ["100", "100%"], ["50", "50%"], ["0", "Manual"]]} />;
  return null;
}

function ModuleToggleCard({ item, draft, onToggle, onUpdateConfig }: { item: ModuleCatalogItem; draft: WizardDraft; onToggle: (id: ModuleId) => void; onUpdateConfig: WizardStepModulesProps["onUpdateConfig"] }) {
  const on = draft.modules[item.id].enabled;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onToggle(item.id)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(item.id); } }}
      data-testid={`wizard-module-${item.id}`}
      className={`rounded-xl border-2 p-3 cursor-pointer transition min-h-[56px] ${on ? "border-[#0D6E6E] bg-[#F4FBFB]" : "border-[#DFDDD3] bg-white"}`}
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <strong className="block text-xs sm:text-sm font-extrabold text-[#0F2933]">{item.name}</strong>
          <p className="text-[11px] text-[#4E636C] leading-snug">{item.description}</p>
        </div>
        <span aria-hidden="true" className={`w-11 h-6 rounded-full relative shrink-0 transition ${on ? "bg-[#0D6E6E]" : "bg-[#CECAC0]"}`}>
          <span className={`w-5 h-5 rounded-full bg-white shadow absolute top-0.5 transition ${on ? "translate-x-[22px]" : "translate-x-0.5"}`} />
        </span>
      </div>
      {on && <ModuleSubConfig moduleId={item.id} draft={draft} onUpdateConfig={onUpdateConfig} />}
    </div>
  );
}

export function WizardStepModules({ draft, onToggle, onUpdateConfig }: WizardStepModulesProps) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 sm:p-5 space-y-5 shadow-sm">
      {GROUPS.map((group) => (
        <div key={group} className="space-y-2">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71858E]">{MODULE_GROUP_LABELS[group]}</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {MODULE_CATALOG.filter((m) => m.group === group).map((item) => (
              <ModuleToggleCard key={item.id} item={item} draft={draft} onToggle={onToggle} onUpdateConfig={onUpdateConfig} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
