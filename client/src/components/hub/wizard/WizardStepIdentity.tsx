import { EVENT_PRESETS, type EventPresetId } from "@shared/campaignSchema";
import { WIZARD_COLOR_SWATCHES, type WizardDraft } from "./wizardHelpers";

interface WizardStepIdentityProps {
  draft: WizardDraft;
  onSelectPreset: (id: EventPresetId) => void;
  onChange: (patch: Partial<WizardDraft>) => void;
}

const PRESET_LIST = Object.values(EVENT_PRESETS);

export function WizardStepIdentity({ draft, onSelectPreset, onChange }: WizardStepIdentityProps) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 sm:p-5 space-y-4 shadow-sm">
      <PresetCarousel presetId={draft.presetId} onSelectPreset={onSelectPreset} />
      <IdentityTextFields draft={draft} onChange={onChange} />
      <IdentityExtraFields draft={draft} onChange={onChange} />
    </div>
  );
}

function PresetCarousel({ presetId, onSelectPreset }: { presetId: EventPresetId; onSelectPreset: (id: EventPresetId) => void }) {
  return (
    <div>
      <span className="block text-xs font-extrabold text-[#0F2933] mb-2">Deslize e escolha um modelo base</span>
      <div className="flex gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory md:grid md:grid-cols-5 md:overflow-visible">
        {PRESET_LIST.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelectPreset(preset.id)}
            data-testid={`wizard-preset-${preset.id}`}
            className={`flex-none w-[144px] md:w-auto snap-start rounded-xl border-2 p-3 text-left transition min-h-[84px] ${
              presetId === preset.id ? "border-[#0D6E6E] bg-[#E3F2F2]" : "border-[#DFDDD3] bg-[#F4F3EE] hover:border-[#C6C2B5]"
            }`}
          >
            <span className="inline-block w-3 h-3 rounded-full mb-1.5" style={{ background: preset.accentColor }} />
            <strong className="block text-xs font-extrabold text-[#0F2933]">{preset.label}</strong>
            <span className="block text-[10.5px] text-[#4E636C] mt-0.5 leading-snug">{preset.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function IdentityTextFields({ draft, onChange }: { draft: WizardDraft; onChange: (p: Partial<WizardDraft>) => void }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div className="md:col-span-2">
        <label className="block text-xs font-bold text-[#0F2933] mb-1">Nome do evento *</label>
        <input type="text" value={draft.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="Ex: Confraternização SEMAD 2026" data-testid="wizard-input-name" className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white px-3 text-sm font-medium text-[#0F2933]" />
      </div>
      <div>
        <label className="block text-xs font-bold text-[#0F2933] mb-1">Data e horário</label>
        <input type="text" value={draft.eventDate} onChange={(e) => onChange({ eventDate: e.target.value })} placeholder="Ex: 18 Dez 2026 · 19h" className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white px-3 text-sm" />
      </div>
      <div>
        <label className="block text-xs font-bold text-[#0F2933] mb-1">Local</label>
        <input type="text" value={draft.eventLocation} onChange={(e) => onChange({ eventLocation: e.target.value })} placeholder="Ex: Clube Municipal" className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white px-3 text-sm" />
      </div>
    </div>
  );
}

function IdentityExtraFields({ draft, onChange }: { draft: WizardDraft; onChange: (p: Partial<WizardDraft>) => void }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div>
        <label className="block text-xs font-bold text-[#0F2933] mb-1">Vagas previstas</label>
        <input type="number" inputMode="numeric" min={1} value={draft.maxCapacity} onChange={(e) => onChange({ maxCapacity: e.target.value })} className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white px-3 text-sm" />
      </div>
      <div>
        <label className="block text-xs font-bold text-[#0F2933] mb-1">Modo de check-in</label>
        <select value={draft.checkinMode} onChange={(e) => onChange({ checkinMode: e.target.value as WizardDraft["checkinMode"] })} className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white px-3 text-sm font-medium">
          <option value="pre_registered">Pré-cadastrado (busca nome)</option>
          <option value="open_registration">Aberto na hora</option>
          <option value="disabled">Desativado</option>
        </select>
      </div>
      <div className="md:col-span-2">
        <label className="block text-xs font-bold text-[#0F2933] mb-1.5">Cor principal</label>
        <div className="flex gap-2.5 flex-wrap">
          {WIZARD_COLOR_SWATCHES.map((hex) => (
            <button key={hex} type="button" aria-label={`Selecionar cor ${hex}`} onClick={() => onChange({ accentColor: hex })} className={`w-11 h-11 rounded-xl border-2 transition ${draft.accentColor === hex ? "border-[#0F2933] scale-105" : "border-transparent"}`} style={{ background: hex }} />
          ))}
        </div>
      </div>
    </div>
  );
}
