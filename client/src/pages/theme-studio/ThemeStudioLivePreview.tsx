import { Disc3, Gift, Monitor, QrCode, Sparkles, Volume2 } from "lucide-react";
import { withBase } from "@/lib/basePath";
import { speakCustomMessage } from "@/lib/speechService";
import { isDarkUiStyle, type CheckinMode, type StageType, type ThemePack, type UiStyle } from "@shared/campaignSchema";

export type PreviewMode = "stage" | "voice" | "qr";

const UI_STYLE_LABEL: Record<UiStyle, string> = {
  clay: "Clay 3D",
  gala: "Gala Bordô",
  natal_luxo: "Natal Luxo",
  editorial_gold: "Editorial Ouro",
  corporate: "Institucional",
  neon: "Neon Show",
  minimal: "Minimalista",
};

const STAGE_TYPE_LABEL: Record<StageType, string> = {
  gift_box_3d: "Caixa 3D",
  crystal_ball_3d: "Bola de Cristal 3D",
  wheel_3d: "Roleta 3D",
  corporate_stage: "Palco LED",
};

const CHECKIN_MODE_LABEL: Record<CheckinMode, string> = {
  pre_registered: "Pré-registrado (busca nome na lista)",
  open_registration: "Aberto para inscrição na hora",
  disabled: "Desativado",
};

function StagePreviewCard({ draftTheme, prizesCount, participantsCount }: { draftTheme: ThemePack; prizesCount: number; participantsCount: number }) {
  const { branding, palette, stage } = draftTheme;
  const isDark = isDarkUiStyle(stage.uiStyle);
  const StageIcon = stage.stageType === "crystal_ball_3d" ? Sparkles : stage.stageType === "wheel_3d" ? Disc3 : stage.stageType === "corporate_stage" ? Monitor : Gift;
  return (
    <div className="rounded-2xl p-4 border border-slate-900/10 min-h-[340px] flex flex-col justify-between gap-3 transition-colors" style={{ background: `linear-gradient(155deg, ${palette.background}, ${palette.backgroundEnd})`, color: palette.foreground }}>
      <div className="space-y-2.5">
        {stage.showFairyLights && (
          <div className="flex justify-around pb-1">
            {palette.fairyLightColors.slice(0, 6).map((c, idx) => <span key={idx} className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c, boxShadow: `0 0 8px ${c}` }} />)}
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <img src={withBase(branding.logoUrl || "/pmm.svg")} alt="Logo" className="h-7 w-auto rounded-md bg-white/90 p-1" />
          {branding.yearBadge && <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full text-white" style={{ backgroundColor: palette.secondary }}>{branding.yearBadge}</span>}
        </div>
      </div>
      <div className={`rounded-2xl p-4 text-center backdrop-blur-md border space-y-2.5 shadow-sm ${isDark ? "bg-black/30 border-[#e6bc5c]/40 text-[#fff8eb]" : "bg-white/75 border-white/85 text-slate-900"}`}>
        <div className="text-base font-extrabold leading-tight">{branding.eventTitle} <span style={{ color: palette.primary }}>{branding.accentText}</span> {branding.titleSuffix}</div>
        <div className={`w-16 h-16 mx-auto flex items-center justify-center text-white shadow-md ${stage.stageType === "crystal_ball_3d" ? "rounded-full ring-2 ring-[#ffe28a]" : "rounded-2xl"}`} style={{ backgroundColor: stage.stageType === "crystal_ball_3d" ? palette.primary : palette.secondary }}>
          <StageIcon className="w-8 h-8" />
        </div>
        <div className={`text-[11px] font-bold ${isDark ? "text-[#ffe6a8]/85" : "text-slate-600"}`}>{UI_STYLE_LABEL[stage.uiStyle]} · {STAGE_TYPE_LABEL[stage.stageType]} · {prizesCount} prêmios · {participantsCount} inscritos</div>
      </div>
      <div className={`flex items-center justify-between gap-2 text-[10.5px] font-bold opacity-80 border-t pt-2 ${isDark ? "border-white/15" : "border-slate-900/10"}`}>
        <span className="truncate">{branding.footerEyebrow}</span><span className="truncate">{branding.footerMeta}</span>
      </div>
    </div>
  );
}

function VoicePreviewCard({ draftTheme }: { draftTheme: ThemePack }) {
  const testVoice = () =>
    void speakCustomMessage(draftTheme.voice.openingMessage || "Teste de voz do sorteio!", {
      mode: "message",
      voice: draftTheme.voice.voiceSlot,
      customVoiceId: draftTheme.voice.customVoiceId,
      pronunciationGlossary: draftTheme.voice.pronunciationGlossary,
    });

  return (
    <div className="rounded-2xl p-5 min-h-[340px] bg-[#0F2933] text-white flex flex-col justify-between gap-4">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-teal-300">
          <Volume2 className="w-3.5 h-3.5" /> Locução ElevenLabs · {draftTheme.voice.tone}
        </div>
        <p className="text-sm font-bold leading-relaxed text-white/95">
          "{draftTheme.voice.openingMessage || "Mensagem de abertura vazia"}"
        </p>
      </div>
      <div className="space-y-2">
        <div className="text-[11px] text-white/70 font-semibold">
          {draftTheme.voice.announcementTemplates.length} frase(s) de anúncio · {Object.keys(draftTheme.voice.pronunciationGlossary).length} sigla(s) no glossário
        </div>
        <button type="button" onClick={testVoice} className="w-full rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white py-2.5 px-4 text-xs font-bold transition">
          ▶ Ouvir Prévia Agora
        </button>
      </div>
    </div>
  );
}

function QrPreviewCard({
  campaignName, checkinMode, requireCheckin, allowRepeat, checkedInCount, participantsCount,
}: {
  campaignName: string;
  checkinMode: CheckinMode;
  requireCheckin: boolean;
  allowRepeat: boolean;
  checkedInCount: number;
  participantsCount: number;
}) {
  return (
    <div className="rounded-2xl p-5 min-h-[340px] bg-[#F4F3EE] border border-[#DFDDD3] flex flex-col items-center justify-center text-center gap-3">
      <div className="w-14 h-14 rounded-2xl bg-[#E3F2F2] text-[#0D6E6E] flex items-center justify-center">
        <QrCode className="w-7 h-7" />
      </div>
      <div className="space-y-1">
        <div className="text-sm font-extrabold text-[#0F2933]">Check-in QR · {campaignName}</div>
        <p className="text-xs font-semibold text-[#4E636C]">{CHECKIN_MODE_LABEL[checkinMode]}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white border border-[#DFDDD3] text-[#0F2933]">
          {checkedInCount}/{participantsCount} presentes
        </span>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white border border-[#DFDDD3] text-[#0F2933]">
          {requireCheckin ? "Exige check-in" : "Todos concorrem"}
        </span>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white border border-[#DFDDD3] text-[#0F2933]">
          {allowRepeat ? "Permite repetir" : "Sem repetição"}
        </span>
      </div>
    </div>
  );
}

export function ThemeStudioLivePreview(props: {
  previewMode: PreviewMode; onChangePreviewMode: (mode: PreviewMode) => void;
  campaignName: string; draftTheme: ThemePack; prizesCount: number; participantsCount: number;
  checkedInCount: number; checkinMode: CheckinMode; requireCheckin: boolean; allowRepeat: boolean;
}) {
  const modes: { id: PreviewMode; label: string }[] = [
    { id: "stage", label: "Palco" }, { id: "voice", label: "Voz" }, { id: "qr", label: "Check-in" },
  ];
  return (
    <aside className="xl:sticky xl:top-[76px] rounded-2xl border border-[#DFDDD3] bg-white shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#71858E]">Prévia ao Vivo</span>
        <div className="flex gap-1 bg-[#F4F3EE] border border-[#DFDDD3] p-1 rounded-xl">
          {modes.map((m) => (
            <button key={m.id} type="button" onClick={() => props.onChangePreviewMode(m.id)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${props.previewMode === m.id ? "bg-white text-[#0F2933] shadow-sm" : "text-[#4E636C] hover:text-[#0F2933]"}`}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {props.previewMode === "stage" && <StagePreviewCard draftTheme={props.draftTheme} prizesCount={props.prizesCount} participantsCount={props.participantsCount} />}
      {props.previewMode === "voice" && <VoicePreviewCard draftTheme={props.draftTheme} />}
      {props.previewMode === "qr" && <QrPreviewCard campaignName={props.campaignName} checkinMode={props.checkinMode} requireCheckin={props.requireCheckin} allowRepeat={props.allowRepeat} checkedInCount={props.checkedInCount} participantsCount={props.participantsCount} />}
    </aside>
  );
}
