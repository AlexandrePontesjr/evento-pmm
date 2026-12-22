import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { AlertCircle, Loader2, Plus, Settings } from "lucide-react";
import type { CustomAvatar } from "@shared/campaignSchema";
import { listAllAvailableAvatars, type StageAvatarConfig } from "@/lib/avatarCatalog";
import { campaignApi, type AvatarCapabilities } from "@/lib/campaignApi";
import { getIntegrationsSettings, type ElevenLabsStatus } from "@/lib/settingsApi";
import { useElevenLabsVoices } from "@/hooks/useElevenLabsVoices";
import { useToast } from "@/hooks/use-toast";
import HubLayout from "@/components/HubLayout";
import AvatarRosterSidebar from "@/components/avatars/AvatarRosterSidebar";
import AvatarHeroStage from "@/components/avatars/AvatarHeroStage";
import AvatarVoiceCard from "@/components/avatars/AvatarVoiceCard";
import AvatarEventScheduleCard from "@/components/avatars/AvatarEventScheduleCard";
import AvatarModelActionsCard from "@/components/avatars/AvatarModelActionsCard";
import AvatarCreateModal from "@/components/avatars/AvatarCreateModal";
import { useAvatarEventSchedule } from "@/components/avatars/useAvatarEventSchedule";
import { useAvatarCreationFlow } from "@/components/avatars/useAvatarCreationFlow";

function StudioSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_325px] xl:grid-cols-[270px_minmax(0,1fr)_340px] gap-4 sm:gap-5 items-start">
      <div className="rounded-[18px] bg-white border border-slate-200 p-4 space-y-2.5 animate-pulse">
        <div className="h-4 w-28 rounded bg-slate-200" />
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 rounded-[13px] bg-slate-100" />)}
      </div>
      <div className="rounded-[22px] bg-slate-900/90 min-h-[490px] p-5 animate-pulse" />
      <div className="grid gap-3.5">
        {[0, 1, 2].map((i) => <div key={i} className="rounded-[18px] bg-white border border-slate-200 p-4 h-28 animate-pulse" />)}
      </div>
    </div>
  );
}

function PendingIntegrationsBanner({ capabilities, onOpenSettings }: { capabilities: AvatarCapabilities; onOpenSettings: () => void }) {
  return (
    <div data-testid="avatars-config-notice" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 text-xs text-slate-600 min-w-0">
        <AlertCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-bold text-slate-900">Integrações para criação por foto:</span>{" "}
          Google IA ({capabilities.geminiConfigured ? "ativo" : "pendente"}) · Tripo 3D/Rig (
          {capabilities.tripoConfigured ? "ativo" : "pendente"}) · Upload <code className="font-mono">.glb</code> já disponível.
        </div>
      </div>
      <button type="button" onClick={onOpenSettings} data-testid="button-avatars-open-settings" className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-white transition shrink-0">
        <Settings className="w-3.5 h-3.5" />
        Abrir Configurações
      </button>
    </div>
  );
}

function ActiveJobPill({ progress, stageMessage, onReopen }: { progress: number; stageMessage: string; onReopen: () => void }) {
  return (
    <div className="rounded-2xl border border-[#1e7880]/30 bg-[#e6f5f6] px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#155c63]">
      <span className="inline-flex items-center gap-2 font-bold min-w-0 truncate">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span className="truncate">Gerando avatar 3D ({progress}%): {stageMessage || "Em andamento..."}</span>
      </span>
      <button type="button" onClick={onReopen} className="rounded-lg bg-[#1e7880] hover:bg-[#155c63] text-white px-3 py-1.5 text-[11px] font-bold shrink-0 transition">
        Acompanhar
      </button>
    </div>
  );
}

function useAvatarsStudioData() {
  const { toast } = useToast();
  const [avatars, setAvatars] = useState<CustomAvatar[]>([]);
  const [capabilities, setCapabilities] = useState<AvatarCapabilities | null>(null);
  const [elevenLabsStatus, setElevenLabsStatus] = useState<ElevenLabsStatus | null>(null);
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>("default");
  const [loading, setLoading] = useState(true);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    try {
      const [avatarRes, settingsRes] = await Promise.all([campaignApi.listAvatars(), getIntegrationsSettings().catch(() => null)]);
      setAvatars(avatarRes.avatars);
      setCapabilities(avatarRes.capabilities);
      if (settingsRes) setElevenLabsStatus(settingsRes.elevenlabs);
    } catch (err) {
      toast({ title: "Erro ao carregar avatares", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    } finally { setLoading(false); }
  }, [toast]);

  useEffect(() => { void loadStudio(); }, [loadStudio]);

  const handleAvatarCreated = useCallback(async (avatar: CustomAvatar) => {
    const res = await campaignApi.listAvatars();
    setAvatars(res.avatars);
    setCapabilities(res.capabilities);
    setSelectedAvatarId(avatar.id);
  }, []);

  return { avatars, setAvatars, capabilities, elevenLabsStatus, setElevenLabsStatus, selectedAvatarId, setSelectedAvatarId, loading, handleAvatarCreated };
}

function resolveEffectiveVoice(selectedAvatar: StageAvatarConfig, customAvatar: CustomAvatar | undefined, elevenLabs: ElevenLabsStatus | null) {
  return {
    voiceSlot: customAvatar?.voiceSlot ?? selectedAvatar.voice,
    customVoiceId: customAvatar
      ? customAvatar.customVoiceId
      : selectedAvatar.id === "secret"
        ? elevenLabs?.secretVoiceId || undefined
        : selectedAvatar.id === "renatinho"
          ? elevenLabs?.renatoVoiceId || undefined
          : selectedAvatar.id === "beatriz"
            ? elevenLabs?.beatrizVoiceId || undefined
            : elevenLabs?.voiceId || undefined,
  };
}

function StudioInspectorSidebar(props: {
  studio: ReturnType<typeof useAvatarsStudioData>;
  schedule: ReturnType<typeof useAvatarEventSchedule>;
  allAvatars: readonly StageAvatarConfig[];
  selectedAvatar: StageAvatarConfig;
  selectedCustomAvatar?: CustomAvatar;
  editingCard: "voice" | "stage" | null;
  setEditingCard: (v: "voice" | "stage" | null) => void;
  voicesHook: ReturnType<typeof useElevenLabsVoices>;
  onOpenCreate: () => void;
}) {
  const { studio, schedule, selectedAvatar, selectedCustomAvatar, voicesHook } = props;
  return (
    <aside className="grid gap-3.5">
      <AvatarVoiceCard
        avatar={selectedAvatar} customAvatar={selectedCustomAvatar} voices={voicesHook.voices}
        subscription={voicesHook.subscription} isFetchingVoices={voicesHook.isFetching}
        onSyncVoices={() => void voicesHook.refetchAll()} elevenLabsStatus={studio.elevenLabsStatus}
        isEditing={props.editingCard === "voice"} onToggleEdit={(open) => props.setEditingCard(open ? "voice" : null)}
        onAvatarsChanged={studio.setAvatars} onElevenLabsUpdated={studio.setElevenLabsStatus}
      />
      <AvatarEventScheduleCard
        avatar={selectedAvatar} allAvatars={props.allAvatars} campaigns={schedule.campaigns}
        selectedSlug={schedule.selectedSlug} onSelectSlug={schedule.setSelectedSlug} campaignName={schedule.campaign?.name}
        draft={schedule.draft} onChangeDraft={schedule.setDraft} loading={schedule.loading} saving={schedule.saving}
        isEditing={props.editingCard === "stage"} onToggleEdit={(open) => props.setEditingCard(open ? "stage" : null)}
        onCancel={schedule.resetDraft} onSave={schedule.saveSchedule}
      />
      <AvatarModelActionsCard
        avatar={selectedAvatar} customAvatar={selectedCustomAvatar} onCreateAnother={props.onOpenCreate}
        onDeleted={(nextAvatars, removedId) => {
          studio.setAvatars(nextAvatars);
          if (studio.selectedAvatarId === removedId) studio.setSelectedAvatarId("default");
        }}
      />
    </aside>
  );
}

function StudioColumnsGrid(props: {
  studio: ReturnType<typeof useAvatarsStudioData>;
  schedule: ReturnType<typeof useAvatarEventSchedule>;
  allAvatars: readonly StageAvatarConfig[];
  selectedAvatar: StageAvatarConfig;
  selectedCustomAvatar?: CustomAvatar;
  editingCard: "voice" | "stage" | null;
  setEditingCard: (v: "voice" | "stage" | null) => void;
  voicesHook: ReturnType<typeof useElevenLabsVoices>;
  onOpenStage: (slug: string) => void;
  onOpenCreate: () => void;
}) {
  const { studio, schedule, selectedAvatar, selectedCustomAvatar } = props;
  const effectiveVoice = resolveEffectiveVoice(selectedAvatar, selectedCustomAvatar, studio.elevenLabsStatus);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_325px] xl:grid-cols-[270px_minmax(0,1fr)_340px] gap-4 sm:gap-5 items-start">
      <AvatarRosterSidebar
        allAvatars={props.allAvatars} customAvatars={studio.avatars} selectedAvatarId={selectedAvatar.id}
        scheduledIds={schedule.draft.selectedIds} scheduleEnabled={schedule.draft.enabled}
        onSelectAvatar={(id) => { studio.setSelectedAvatarId(id); props.setEditingCard(null); }}
      />
      <AvatarHeroStage
        avatar={selectedAvatar} customAvatar={selectedCustomAvatar}
        effectiveVoiceSlot={effectiveVoice.voiceSlot} effectiveCustomVoiceId={effectiveVoice.customVoiceId}
        selectedCampaignSlug={schedule.selectedSlug} selectedCampaignName={schedule.campaign?.name} onOpenStage={props.onOpenStage}
      />
      <StudioInspectorSidebar {...props} />
    </div>
  );
}

export default function AvatarsPage() {
  const [, setLocation] = useLocation();
  const studio = useAvatarsStudioData();
  const [editingCard, setEditingCard] = useState<"voice" | "stage" | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const voicesHook = useElevenLabsVoices(true);
  const schedule = useAvatarEventSchedule(studio.avatars);
  const creationFlow = useAvatarCreationFlow({
    capabilities: studio.capabilities,
    onAvatarCreated: async (avatar) => { await studio.handleAvatarCreated(avatar); setCreateModalOpen(false); },
    onUploadCompleted: () => setCreateModalOpen(false),
  });

  const allAvatars = useMemo(() => listAllAvailableAvatars(studio.avatars), [studio.avatars]);
  const selectedAvatar = allAvatars.find((a) => a.id === studio.selectedAvatarId) ?? allAvatars[0];
  const selectedCustomAvatar = studio.avatars.find((a) => a.id === selectedAvatar.id);
  const hasPendingIntegration = studio.capabilities !== null && (!studio.capabilities.geminiConfigured || !studio.capabilities.tripoConfigured);

  const headerButton = (
    <button type="button" onClick={() => setCreateModalOpen(true)} data-testid="button-open-create-avatar" className="inline-flex items-center gap-1.5 rounded-xl bg-[#1e7880] hover:bg-[#155c63] px-3.5 py-2 min-h-[38px] sm:min-h-[40px] text-xs font-bold text-white shadow-sm transition active:scale-[0.98]">
      <Plus className="w-3.5 h-3.5 shrink-0" />
      <span>Novo Avatar</span>
    </button>
  );

  return (
    <HubLayout activeTab="avatars" headerActions={headerButton}>
      <div className="space-y-4" data-testid="avatars-page">
        {hasPendingIntegration && studio.capabilities && (
          <PendingIntegrationsBanner capabilities={studio.capabilities} onOpenSettings={() => setLocation("/configuracoes")} />
        )}
        {creationFlow.hasActiveJob && !createModalOpen && creationFlow.currentJob && (
          <ActiveJobPill progress={creationFlow.currentJob.progress} stageMessage={creationFlow.currentJob.stageMessage} onReopen={() => setCreateModalOpen(true)} />
        )}
        {studio.loading ? <StudioSkeleton /> : (
          <StudioColumnsGrid
            studio={studio} schedule={schedule} allAvatars={allAvatars} selectedAvatar={selectedAvatar}
            selectedCustomAvatar={selectedCustomAvatar} editingCard={editingCard} setEditingCard={setEditingCard}
            voicesHook={voicesHook} onOpenStage={(slug) => setLocation(`/evento/${slug}`)} onOpenCreate={() => setCreateModalOpen(true)}
          />
        )}
      </div>
      <AvatarCreateModal
        open={createModalOpen} onClose={() => setCreateModalOpen(false)} flow={creationFlow} capabilities={studio.capabilities}
        voices={voicesHook.voices} subscription={voicesHook.subscription} isFetchingVoices={voicesHook.isFetching}
        onSyncVoices={() => void voicesHook.refetchAll()} onOpenSettings={() => { setCreateModalOpen(false); setLocation("/configuracoes"); }}
      />
    </HubLayout>
  );
}
