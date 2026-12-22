import { useEffect, useState } from "react";
import { Clapperboard, ExternalLink, Mic } from "lucide-react";
import type { CustomAvatar } from "@shared/campaignSchema";
import type { StageAvatarConfig } from "@/lib/avatarCatalog";
import { cancelSpeech, speakCustomMessage, type SpeechVoiceSlot } from "@/lib/speechService";
import Botelinho3D, { type BotelinhoModelStatus } from "@/components/Botelinho3D";
import { getAvatarRigSummary, resolveStageStatusBadge } from "./avatarStudioHelpers";

interface AvatarHeroStageProps {
  avatar: StageAvatarConfig;
  customAvatar?: CustomAvatar;
  effectiveVoiceSlot: SpeechVoiceSlot;
  effectiveCustomVoiceId?: string;
  selectedCampaignSlug: string;
  selectedCampaignName?: string;
  onOpenStage: (slug: string) => void;
}

const BADGE_CLASSES: Record<"idle" | "clap" | "speak" | "loading" | "error", string> = {
  idle: "bg-teal-400/15 text-teal-200 border-teal-400/30",
  clap: "bg-amber-400/20 text-amber-200 border-amber-300/35",
  speak: "bg-emerald-400/20 text-emerald-200 border-emerald-300/40 animate-pulse",
  loading: "bg-slate-400/20 text-slate-200 border-slate-300/25",
  error: "bg-rose-500/25 text-rose-200 border-rose-400/40",
};

function StageHeaderBar({
  avatar, customAvatar, modelStatus, isClapping, isSpeaking,
}: {
  avatar: StageAvatarConfig;
  customAvatar?: CustomAvatar;
  modelStatus: BotelinhoModelStatus | null;
  isClapping: boolean;
  isSpeaking: boolean;
}) {
  const rigLabel = getAvatarRigSummary(avatar, customAvatar);
  const clipDetail =
    modelStatus?.state === "ready" && typeof modelStatus.clipCount === "number"
      ? ` · ${modelStatus.clipCount} clips`
      : "";
  const badge = resolveStageStatusBadge({ isClapping, isSpeaking, modelState: modelStatus?.state });

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 data-testid="hero-stage-avatar-name" className="text-xl sm:text-[22px] font-extrabold tracking-tight text-white truncate">
          {avatar.displayName}
        </h2>
        <p className="text-xs text-slate-400 mt-0.5 truncate">
          {rigLabel}{clipDetail} · Pronto para sorteios ao vivo
        </p>
      </div>
      <span data-testid="hero-stage-status-badge" className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${BADGE_CLASSES[badge.tone]}`}>
        {badge.label}
      </span>
    </div>
  );
}

function StageActionDock(props: {
  isClapping: boolean;
  isSpeaking: boolean;
  selectedCampaignSlug: string;
  selectedCampaignName?: string;
  onToggleClap: () => void;
  onToggleSpeak: () => void;
  onOpenStage: (slug: string) => void;
}) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-[10px] border px-3.5 py-2 text-xs font-bold transition";
  const idle = "bg-white/10 hover:bg-white/20 border-white/15 text-white";
  const active = "bg-[#1e7880] border-teal-300/50 text-white shadow-sm";
  const title = props.selectedCampaignName ? `Abrir palco de ${props.selectedCampaignName}` : "Nenhum evento disponível";

  return (
    <div className="rounded-[14px] bg-white/[0.08] border border-white/[0.12] p-2.5 flex flex-wrap justify-center gap-2">
      <button type="button" onClick={props.onToggleClap} data-testid="button-preview-test-clap" className={`${base} ${props.isClapping ? active : idle}`}>
        <Clapperboard className="w-3.5 h-3.5 shrink-0" />
        {props.isClapping ? "Parar Aplauso" : "Testar Aplauso"}
      </button>
      <button type="button" onClick={props.onToggleSpeak} data-testid="button-preview-test-speak" className={`${base} ${props.isSpeaking ? active : idle}`}>
        <Mic className="w-3.5 h-3.5 shrink-0" />
        {props.isSpeaking ? "Parar Fala" : "Testar Fala"}
      </button>
      <button type="button" onClick={() => props.selectedCampaignSlug && props.onOpenStage(props.selectedCampaignSlug)} disabled={!props.selectedCampaignSlug} title={title} data-testid="button-open-stage" className={`${base} ${idle} disabled:opacity-40`}>
        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        Ver no Evento
      </button>
    </div>
  );
}

function useStagePreviewControls(
  avatar: StageAvatarConfig,
  effectiveVoiceSlot: SpeechVoiceSlot,
  effectiveCustomVoiceId?: string
) {
  const [testClapping, setTestClapping] = useState(false);
  const [testSpeaking, setTestSpeaking] = useState(false);
  const [modelStatus, setModelStatus] = useState<BotelinhoModelStatus | null>(null);

  useEffect(() => {
    setTestClapping(false);
    setTestSpeaking(false);
    setModelStatus(null);
    cancelSpeech();
    return () => cancelSpeech();
  }, [avatar.id]);

  const toggleClap = () => {
    if (testSpeaking) { cancelSpeech(); setTestSpeaking(false); }
    setTestClapping((prev) => !prev);
  };

  const toggleSpeak = () => {
    if (testSpeaking) { cancelSpeech(); setTestSpeaking(false); return; }
    setTestClapping(false);
    setTestSpeaking(true);
    void speakCustomMessage(`Olá! Eu sou ${avatar.displayName}, pronto para apresentar o sorteio ao vivo!`, {
      mode: "festive", voice: effectiveVoiceSlot, customVoiceId: effectiveCustomVoiceId?.trim() || undefined,
      onStateChange: (state) => setTestSpeaking(state === "speaking"),
    }).catch(() => window.setTimeout(() => setTestSpeaking(false), 3200));
  };

  return { testClapping, testSpeaking, modelStatus, setModelStatus, toggleClap, toggleSpeak };
}

/** Center dark 3D protagonist stage with interactive clap, speech, and event jump dock. */
export default function AvatarHeroStage(props: AvatarHeroStageProps) {
  const ctrl = useStagePreviewControls(props.avatar, props.effectiveVoiceSlot, props.effectiveCustomVoiceId);

  return (
    <section
      data-testid="avatar-hero-stage"
      style={{ background: "linear-gradient(160deg, #0f172a 0%, #152b34 100%)" }}
      className="text-white rounded-[22px] p-5 min-h-[490px] lg:min-h-[540px] flex flex-col justify-between shadow-[0_22px_44px_-24px_rgba(15,23,42,0.5)]"
    >
      <StageHeaderBar avatar={props.avatar} customAvatar={props.customAvatar} modelStatus={ctrl.modelStatus} isClapping={ctrl.testClapping} isSpeaking={ctrl.testSpeaking} />
      <div className="relative flex-1 flex flex-col items-center justify-center py-3 min-h-[320px] sm:min-h-[360px]">
        <div className="relative w-full h-[300px] sm:h-[350px] z-10">
          <Botelinho3D
            key={props.avatar.modelPath}
            avatarId={props.avatar.id}
            modelPath={props.avatar.modelPath}
            isClapping={ctrl.testClapping}
            isSpeaking={ctrl.testSpeaking}
            embedded
            onModelStatusChange={ctrl.setModelStatus}
          />
        </div>
        <div aria-hidden="true" style={{ background: "radial-gradient(ellipse at center, rgba(45,212,191,0.26) 0%, transparent 70%)" }} className="w-[220px] h-[44px] rounded-full -mt-8 pointer-events-none" />
      </div>
      <StageActionDock
        isClapping={ctrl.testClapping}
        isSpeaking={ctrl.testSpeaking}
        selectedCampaignSlug={props.selectedCampaignSlug}
        selectedCampaignName={props.selectedCampaignName}
        onToggleClap={ctrl.toggleClap}
        onToggleSpeak={ctrl.toggleSpeak}
        onOpenStage={props.onOpenStage}
      />
    </section>
  );
}
