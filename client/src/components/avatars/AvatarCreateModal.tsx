import { useEffect } from "react";
import {
  AlertCircle,
  Box,
  CheckCircle2,
  Download,
  ImagePlus,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import type { AvatarJob } from "@shared/campaignSchema";
import type { AvatarCapabilities } from "@/lib/campaignApi";
import type { ElevenLabsSubscriptionSummary, ElevenLabsVoiceSummary } from "@/lib/elevenlabsApi";
import { withBase } from "@/lib/basePath";
import VoicePickerSelect from "@/components/voice/VoicePickerSelect";
import {
  isAvatarJobActive,
  type CreateAvatarMode,
  type useAvatarCreationFlow,
} from "./useAvatarCreationFlow";

type CreationFlow = ReturnType<typeof useAvatarCreationFlow>;

interface AvatarCreateModalProps {
  open: boolean;
  onClose: () => void;
  flow: CreationFlow;
  capabilities: AvatarCapabilities | null;
  voices: ElevenLabsVoiceSummary[];
  subscription: ElevenLabsSubscriptionSummary | null;
  isFetchingVoices: boolean;
  onSyncVoices: () => void;
  onOpenSettings: () => void;
}

const MODE_OPTIONS: Array<{ id: CreateAvatarMode; label: string; testId: string }> = [
  { id: "photo", label: "✦ Foto + IA (2 passos)", testId: "tab-avatar-photo" },
  { id: "direct", label: "⬡ 2D direto → 3D", testId: "tab-avatar-direct" },
  { id: "glb", label: "↑ Subir .GLB", testId: "tab-avatar-glb" },
];

function ModeSelectorRow({
  mode,
  disabled,
  onSelect,
}: {
  mode: CreateAvatarMode;
  disabled: boolean;
  onSelect: (m: CreateAvatarMode) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {MODE_OPTIONS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(opt.id)}
          data-testid={opt.testId}
          className={`rounded-xl border-[1.5px] px-2 py-2.5 text-[11.5px] font-extrabold text-center transition disabled:opacity-50 ${
            mode === opt.id
              ? "border-[#1e7880] bg-[#e6f5f6] text-[#155c63]"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function IntegrationMissingNotice({
  mode,
  capabilities,
  onOpenSettings,
}: {
  mode: CreateAvatarMode;
  capabilities: AvatarCapabilities | null;
  onOpenSettings: () => void;
}) {
  if (!capabilities || mode === "glb") return null;
  const needsGemini = mode === "photo" && !capabilities.geminiConfigured;
  const needsTripo = !capabilities.tripoConfigured;
  if (!needsGemini && !needsTripo) return null;

  const missingText = [
    needsGemini ? "Google Gemini (Prévia 2D)" : null,
    needsTripo ? "Tripo 3D/Rig" : null,
  ]
    .filter(Boolean)
    .join(" e ");

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-900">
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">Pendente: {missingText}</span>
      </span>
      <button
        type="button"
        onClick={onOpenSettings}
        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-white px-2.5 py-1 text-[11px] font-bold shrink-0"
      >
        <Settings className="w-3 h-3" />
        Configurar
      </button>
    </div>
  );
}

function AvatarJobProgressBar({ job }: { job: AvatarJob | null }) {
  if (!job) return null;
  const active = isAvatarJobActive(job);
  if (!active && job.status !== "completed" && job.status !== "failed") return null;

  const barTone =
    job.status === "failed"
      ? "bg-rose-500"
      : job.status === "completed"
        ? "bg-emerald-500"
        : "bg-[#1e7880]";

  return (
    <div
      data-testid="avatar-job-progress"
      className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5"
    >
      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
        <span className="inline-flex items-center gap-1.5">
          {active && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1e7880]" />}
          {job.status === "completed" && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
          {job.stageMessage || job.status}
        </span>
        <span className="font-mono text-slate-500">{job.progress}%</span>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
        <div className={`h-full transition-all duration-500 ${barTone}`} style={{ width: `${Math.max(4, job.progress)}%` }} />
      </div>
      {job.error && <p className="text-xs font-medium text-rose-700">{job.error}</p>}
    </div>
  );
}

function Preview2DPane({
  previewImageUrl,
  displayName,
  isStylizing,
}: {
  previewImageUrl?: string;
  displayName: string;
  isStylizing: boolean;
}) {
  const fileSlug = (displayName.trim() || "avatar-2d").replace(/\s+/g, "-").toLowerCase();
  return (
    <div className="rounded-xl border border-[#1e7880]/30 bg-[#eef8f8]/70 p-2 text-center space-y-1">
      <div className="text-[11px] font-bold text-[#155c63]">Prévia 2D (A-pose)</div>
      {previewImageUrl ? (
        <div className="space-y-1">
          <img src={withBase(previewImageUrl)} alt="Prévia 2D" data-testid="img-avatar-2d-preview" className="mx-auto h-28 w-full object-contain rounded-lg bg-white" />
          <a href={withBase(previewImageUrl)} download={`${fileSlug}.png`} className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1e7880] hover:underline">
            <Download className="w-3 h-3" />
            Baixar 2D
          </a>
        </div>
      ) : (
        <div className="h-28 grid place-items-center text-[11px] text-slate-500 px-1">
          {isStylizing ? "Gerando prévia..." : "Aguardando geração 2D"}
        </div>
      )}
    </div>
  );
}

function PhotoPreviewComparison({
  flow,
  capabilities,
}: {
  flow: CreationFlow;
  capabilities: AvatarCapabilities | null;
}) {
  const job = flow.currentJob;
  if (!flow.sourcePreviewDataUrl && !job?.previewImageUrl) return null;
  const canApprove = Boolean(
    job && (job.status === "ready_for_approval" || job.status === "failed") && job.previewImageUrl
  );

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-center space-y-1">
          <div className="text-[11px] font-bold text-slate-500">Foto Original</div>
          {flow.sourcePreviewDataUrl ? (
            <img src={flow.sourcePreviewDataUrl} alt="Foto original" className="mx-auto h-28 w-full object-contain rounded-lg bg-white" />
          ) : (
            <div className="h-28 grid place-items-center text-[11px] text-slate-400">Sem foto</div>
          )}
        </div>
        <Preview2DPane previewImageUrl={job?.previewImageUrl} displayName={flow.displayName} isStylizing={flow.isStylizing} />
      </div>
      {canApprove && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void flow.regenerate2DPreview()} disabled={flow.isStylizing || flow.isStarting3D} data-testid="button-regenerate-2d" className="inline-flex items-center gap-1.5 rounded-[10px] border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-45">
            <RefreshCw className="w-3.5 h-3.5" />
            Regenerar 2D
          </button>
          <button type="button" onClick={() => void flow.approveAndGenerate3D()} disabled={flow.isStarting3D || flow.isStylizing || capabilities?.tripoConfigured === false} data-testid="button-approve-generate-3d" className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1e7880] hover:bg-[#155c63] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-45">
            {flow.isStarting3D ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Box className="w-3.5 h-3.5" />}
            Aprovar prévia e Gerar 3D + Rig
          </button>
        </div>
      )}
    </div>
  );
}

function PhotoAiFields({
  flow,
  capabilities,
}: {
  flow: CreationFlow;
  capabilities: AvatarCapabilities | null;
}) {
  return (
    <div className="grid gap-2.5">
      <div className="grid gap-1">
        <label className="text-[11.5px] font-bold text-slate-700">Nome do Avatar</label>
        <input type="text" value={flow.displayName} onChange={(e) => flow.setDisplayName(e.target.value)} placeholder="Ex: João (DSTI)" data-testid="input-avatar-name" className="w-full rounded-[10px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900" />
      </div>
      <div className="grid gap-1">
        <label className="text-[11.5px] font-bold text-slate-700">Foto (PNG/JPG/WEBP até 5MB)</label>
        <label className="inline-flex items-center gap-2 rounded-[10px] border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <ImagePlus className="w-4 h-4 text-[#1e7880]" />
          <span className="truncate">{flow.sourcePreviewDataUrl ? "Trocar foto selecionada" : "Escolher foto"}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={flow.handlePhotoChange} className="hidden" />
        </label>
      </div>
      <div className="grid gap-1">
        <label className="text-[11.5px] font-bold text-slate-700">Detalhe opcional de roupa/acessório</label>
        <input type="text" value={flow.styleHint} onChange={(e) => flow.setStyleHint(e.target.value)} placeholder="Ex: blazer azul, crachá" className="w-full rounded-[10px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900" />
      </div>
      <PhotoPreviewComparison flow={flow} capabilities={capabilities} />
    </div>
  );
}

function Direct2DFields({ flow }: { flow: CreationFlow }) {
  return (
    <div className="grid gap-2.5">
      <div className="grid gap-1">
        <label className="text-[11.5px] font-bold text-slate-700">Nome do Avatar</label>
        <input type="text" value={flow.displayName} onChange={(e) => flow.setDisplayName(e.target.value)} placeholder="Ex: Mascote 2D" data-testid="input-avatar-name" className="w-full rounded-[10px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900" />
      </div>
      <div className="grid gap-1">
        <label className="text-[11.5px] font-bold text-slate-700">Imagem 2D pronta em A-pose</label>
        <label className="inline-flex items-center gap-2 rounded-[10px] border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <ImagePlus className="w-4 h-4 text-[#1e7880]" />
          <span className="truncate">{flow.sourcePreviewDataUrl ? "Trocar imagem 2D" : "Escolher imagem 2D"}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={flow.handlePhotoChange} className="hidden" />
        </label>
      </div>
      {flow.sourcePreviewDataUrl && (
        <img src={flow.sourcePreviewDataUrl} alt="Imagem 2D" className="h-32 w-full object-contain rounded-xl border border-slate-200 bg-slate-50 p-1" />
      )}
    </div>
  );
}

function GlbUploadFields({ flow }: { flow: CreationFlow }) {
  return (
    <div className="grid gap-2.5">
      <div className="grid gap-1">
        <label className="text-[11.5px] font-bold text-slate-700">Nome do Avatar</label>
        <input type="text" value={flow.displayName} onChange={(e) => flow.setDisplayName(e.target.value)} placeholder="Ex: Maria (SEMAD)" data-testid="input-avatar-name" className="w-full rounded-[10px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900" />
      </div>
      <div className="grid gap-1">
        <label className="text-[11.5px] font-bold text-slate-700">Arquivo .GLB (até 25MB)</label>
        <label className="inline-flex items-center gap-2 rounded-[10px] border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <Upload className="w-4 h-4 text-[#1e7880]" />
          <span className="truncate">{flow.selectedGlbFile ? flow.selectedGlbFile.name : "Selecionar arquivo .glb"}</span>
          <input type="file" accept=".glb,model/gltf-binary" onChange={flow.handleGlbFileChange} data-testid="input-upload-glb" className="hidden" />
        </label>
      </div>
    </div>
  );
}

function VoiceOptionalDetails({
  flow,
  voices,
  subscription,
  isFetchingVoices,
  onSyncVoices,
}: {
  flow: CreationFlow;
  voices: ElevenLabsVoiceSummary[];
  subscription: ElevenLabsSubscriptionSummary | null;
  isFetchingVoices: boolean;
  onSyncVoices: () => void;
}) {
  return (
    <details className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
      <summary className="cursor-pointer text-[11.5px] font-bold text-slate-700 select-none">
        Voz inicial do avatar (opcional)
      </summary>
      <div className="pt-2.5 grid gap-2.5">
        <VoicePickerSelect
          label="Voz ElevenLabs"
          value={flow.customVoiceId}
          onChange={flow.setCustomVoiceId}
          voices={voices}
          loading={isFetchingVoices}
          emptyLabel="Usar voz padrão / base"
          allowManualFallback
          variant="minimal"
          isFreeTier={subscription?.isFreeTier}
          onSyncClick={onSyncVoices}
          placeholder="Usa voz padrão"
        />
        <div className="grid gap-1">
          <label className="text-[11.5px] font-bold text-slate-700">Voz Base (Fallback)</label>
          <select value={flow.voiceSlot} onChange={(e) => flow.setVoiceSlot(e.target.value as "default" | "secret" | "renato" | "beatriz")} className="w-full rounded-[10px] border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900">
            <option value="default">Botelhinho (ELEVENLABS_BOTELHINHO_ID)</option>
            <option value="secret">Secreta (Segunda Voz)</option>
            <option value="renato">RenatoJr (ELEVENLABS_RENATO_ID)</option>
            <option value="beatriz">Beatriz (ELEVENLABS_BEATRIZ_ID)</option>
          </select>
        </div>
      </div>
    </details>
  );
}

function ModalActionFooter({
  flow,
  capabilities,
  onClose,
}: {
  flow: CreationFlow;
  capabilities: AvatarCapabilities | null;
  onClose: () => void;
}) {
  const busy = flow.isStylizing || flow.isStarting3D || flow.isUploadingGlb || flow.hasActiveJob;
  const label =
    flow.mode === "photo"
      ? "Gerar Prévia 2D (Passo 1)"
      : flow.mode === "direct"
        ? "Gerar 3D + Rig Mixamo"
        : flow.isUploadingGlb
          ? "Importando..."
          : "Importar .GLB";

  const disabled =
    busy ||
    (flow.mode === "photo" && (!flow.sourcePreviewDataUrl || capabilities?.geminiConfigured === false)) ||
    (flow.mode === "direct" && (!flow.sourcePreviewDataUrl || capabilities?.tripoConfigured === false)) ||
    (flow.mode === "glb" && !flow.selectedGlbFile);

  const testId =
    flow.mode === "photo"
      ? "button-generate-2d-preview"
      : flow.mode === "direct"
        ? "button-direct-2d-to-3d"
        : "button-submit-glb";

  const handleSubmit = () => {
    if (flow.mode === "photo") void flow.generate2DPreview();
    else if (flow.mode === "direct") void flow.generateDirect3D();
    else void flow.uploadGlb();
  };

  return (
    <div className="flex justify-end gap-2 pt-2.5 border-t border-slate-200">
      <button type="button" onClick={onClose} className="rounded-[10px] border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition">
        {flow.hasActiveJob ? "Minimizar" : "Cancelar"}
      </button>
      <button type="button" onClick={handleSubmit} disabled={disabled} data-testid={testId} className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1e7880] hover:bg-[#155c63] px-4 py-2 text-xs font-bold text-white transition disabled:opacity-45">
        {(flow.isStylizing || flow.isStarting3D || flow.isUploadingGlb) ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
        {label}
      </button>
    </div>
  );
}

/** Focused creation/import modal supporting Photo+AI, Direct 2D->3D, and .GLB upload. */
export default function AvatarCreateModal(props: AvatarCreateModalProps) {
  const { open, onClose, flow, capabilities } = props;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-create-modal-title"
      data-testid="avatar-create-modal"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[3px] grid place-items-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-[520px] rounded-[20px] bg-white p-5 sm:p-6 shadow-2xl grid gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 id="avatar-create-modal-title" className="text-[17px] font-extrabold text-slate-900">
            Criar / Importar Avatar
          </h3>
          <button type="button" onClick={onClose} aria-label="Fechar modal" className="rounded-[10px] border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500">
          1. Escolha o método · 2. Preencha apenas os campos desse fluxo
        </p>

        <ModeSelectorRow mode={flow.mode} disabled={flow.hasActiveJob} onSelect={flow.setMode} />
        <IntegrationMissingNotice mode={flow.mode} capabilities={capabilities} onOpenSettings={props.onOpenSettings} />

        {flow.mode === "photo" && <PhotoAiFields flow={flow} capabilities={capabilities} />}
        {flow.mode === "direct" && <Direct2DFields flow={flow} />}
        {flow.mode === "glb" && <GlbUploadFields flow={flow} />}

        <VoiceOptionalDetails
          flow={flow}
          voices={props.voices}
          subscription={props.subscription}
          isFetchingVoices={props.isFetchingVoices}
          onSyncVoices={props.onSyncVoices}
        />

        <AvatarJobProgressBar job={flow.currentJob} />
        <ModalActionFooter flow={flow} capabilities={capabilities} onClose={onClose} />
      </div>
    </div>
  );
}
