import { useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { DEFAULT_DSTI_THEME, type EventPresetId, type ModuleId } from "@shared/campaignSchema";
import { campaignApi } from "@/lib/campaignApi";
import { useToast } from "@/hooks/use-toast";
import {
  applyPresetToDraft,
  buildCreateCampaignPayload,
  createInitialWizardDraft,
  toggleDraftModule,
  updateDraftModuleConfig,
  type WizardDraft,
} from "./wizardHelpers";
import { WizardStepIdentity } from "./WizardStepIdentity";
import { WizardStepModules } from "./WizardStepModules";
import { WizardLivePreview, WizardStepReview } from "./WizardStepReview";

const STEP_CAPTIONS = [
  "PASSO 1 DE 3 · IDENTIDADE E MODELO",
  "PASSO 2 DE 3 · MÓDULOS DO EVENTO",
  "PASSO 3 DE 3 · RESUMO E CONFIRMAÇÃO",
];

function WizardHeader({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="flex items-center gap-2.5">
      <button type="button" onClick={onCancel} className="w-11 h-11 rounded-xl border border-[#DFDDD3] bg-white flex items-center justify-center text-[#0F2933] shrink-0" aria-label="Voltar para eventos">
        <ArrowLeft className="w-4 h-4" />
      </button>
      <div>
        <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E] bg-[#E3F2F2] px-2 py-0.5 rounded-full">Novo Evento Modular</span>
        <h1 className="font-bold text-xl sm:text-2xl text-[#0F2933] leading-tight">Monte sob medida.</h1>
      </div>
    </div>
  );
}

function useWizardState(initialPresetId: EventPresetId, onCreated: (slug: string) => void) {
  const { toast } = useToast();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [draft, setDraft] = useState<WizardDraft>(() => createInitialWizardDraft(initialPresetId));
  const [submitting, setSubmitting] = useState(false);

  const handleNext = () => {
    if (step === 1 && draft.name.trim().length < 2) {
      toast({ title: "Informe o nome do evento", variant: "destructive" });
      return;
    }
    if (step < 3) setStep((prev) => (prev + 1) as 1 | 2 | 3);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await campaignApi.createCampaign(buildCreateCampaignPayload(draft, DEFAULT_DSTI_THEME));
      toast({ title: "Evento criado!", description: res.campaign.name });
      onCreated(res.campaign.slug);
    } catch (err) {
      toast({ title: "Erro ao criar evento", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return { step, setStep, draft, setDraft, submitting, handleNext, handleSubmit };
}

export function CreateEventWizard({ initialPresetId = "confra", onCancel, onCreated }: { initialPresetId?: EventPresetId; onCancel: () => void; onCreated: (slug: string) => void }) {
  const { step, setStep, draft, setDraft, submitting, handleNext, handleSubmit } = useWizardState(initialPresetId, onCreated);
  return (
    <section className="space-y-4">
      <WizardHeader onCancel={onCancel} />
      <WizardProgressBar step={step} />
      <div className="flex flex-col lg:grid lg:grid-cols-[1fr_340px] gap-4 lg:gap-5 items-start">
        <div className="w-full space-y-4">
          {step === 1 && <WizardStepIdentity draft={draft} onSelectPreset={(id) => setDraft((d) => applyPresetToDraft(d, id))} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />}
          {step === 2 && <WizardStepModules draft={draft} onToggle={(id: ModuleId) => setDraft((d) => toggleDraftModule(d, id))} onUpdateConfig={(id, patch) => setDraft((d) => updateDraftModuleConfig(d, id, patch))} />}
          {step === 3 && <WizardStepReview draft={draft} />}
          <WizardActionBar step={step} submitting={submitting} onBack={() => (step === 1 ? onCancel() : setStep((s) => (s - 1) as 1 | 2 | 3))} onNext={handleNext} onSubmit={() => void handleSubmit()} />
        </div>
        <WizardLivePreview draft={draft} />
      </div>
    </section>
  );
}

function WizardProgressBar({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1.5">
        {[1, 2, 3].map((seg) => (
          <div key={seg} className={`flex-1 h-1.5 rounded-full transition ${seg < step ? "bg-[#177E5B]" : seg === step ? "bg-[#0D6E6E]" : "bg-[#DFDDD3]"}`} />
        ))}
      </div>
      <div className="font-mono text-[10.5px] font-semibold text-[#71858E]">{STEP_CAPTIONS[step - 1]}</div>
    </div>
  );
}

function WizardActionBar({ step, submitting, onBack, onNext, onSubmit }: { step: 1 | 2 | 3; submitting: boolean; onBack: () => void; onNext: () => void; onSubmit: () => void }) {
  return (
    <div className="grid grid-cols-[1fr_1.5fr] gap-2.5">
      <button type="button" onClick={onBack} className="min-h-[46px] rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] text-sm font-bold text-[#0F2933]">← Voltar</button>
      {step < 3 ? (
        <button type="button" onClick={onNext} data-testid="wizard-button-next" className="min-h-[46px] rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-sm font-bold text-white">
          {step === 1 ? "Módulos →" : "Revisar →"}
        </button>
      ) : (
        <button type="button" disabled={submitting} onClick={onSubmit} data-testid="wizard-button-create" className="min-h-[46px] rounded-xl bg-[#0F2933] hover:bg-[#193b47] text-sm font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60">
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{submitting ? "Criando..." : "Criar & Abrir Painel →"}</span>
        </button>
      )}
    </div>
  );
}
