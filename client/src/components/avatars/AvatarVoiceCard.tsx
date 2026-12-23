import { useEffect, useState } from "react";
import { Loader2, Mic } from "lucide-react";
import type { CustomAvatar } from "@shared/campaignSchema";
import type { StageAvatarConfig } from "@/lib/avatarCatalog";
import { campaignApi } from "@/lib/campaignApi";
import { updateIntegrationsSettings, type ElevenLabsStatus } from "@/lib/settingsApi";
import type { ElevenLabsSubscriptionSummary, ElevenLabsVoiceSummary } from "@/lib/elevenlabsApi";
import { clearMessageAudioCache } from "@/lib/speechService";
import VoicePickerSelect from "@/components/voice/VoicePickerSelect";
import { useToast } from "@/hooks/use-toast";
import { resolveAvatarVoiceSummary } from "./avatarStudioHelpers";

interface AvatarVoiceCardProps {
  avatar: StageAvatarConfig;
  customAvatar?: CustomAvatar;
  voices: ElevenLabsVoiceSummary[];
  subscription: ElevenLabsSubscriptionSummary | null;
  isFetchingVoices: boolean;
  onSyncVoices: () => void;
  elevenLabsStatus: ElevenLabsStatus | null;
  isEditing: boolean;
  onToggleEdit: (open: boolean) => void;
  onAvatarsChanged: (avatars: CustomAvatar[]) => void;
  onElevenLabsUpdated: (next: ElevenLabsStatus) => void;
}

function VoiceFormButtons({ saving, onCancel, onSave }: { saving: boolean; onCancel: () => void; onSave: () => void }) {
  return (
    <div className="flex justify-end gap-1.5 pt-0.5">
      <button type="button" onClick={onCancel} className="rounded-[10px] border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3 py-1.5 text-[11.5px] font-bold text-[#4E636C] transition">
        Cancelar
      </button>
      <button type="button" onClick={onSave} disabled={saving} data-testid="button-save-avatar-voice" className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0D6E6E] hover:bg-[#095454] px-3 py-1.5 text-[11.5px] font-bold text-white transition disabled:opacity-50">
        {saving && <Loader2 className="w-3 h-3 animate-spin" />}
        Salvar voz
      </button>
    </div>
  );
}

function VoiceCardForm(props: {
  isBuiltin: boolean;
  draftVoiceId: string;
  setDraftVoiceId: (v: string) => void;
  draftSlot: "default" | "secret" | "renato" | "beatriz";
  setDraftSlot: (s: "default" | "secret" | "renato" | "beatriz") => void;
  voices: ElevenLabsVoiceSummary[];
  subscription: ElevenLabsSubscriptionSummary | null;
  isFetchingVoices: boolean;
  onSyncVoices: () => void;
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <div className="pt-2.5 border-t border-dashed border-[#DFDDD3] space-y-2.5">
      <VoicePickerSelect
        label="Voz ElevenLabs"
        value={props.draftVoiceId}
        onChange={props.setDraftVoiceId}
        voices={props.voices}
        loading={props.isFetchingVoices}
        emptyLabel="Usar voz padrão do perfil"
        allowManualFallback
        variant="minimal"
        testId="select-avatar-edit-voice"
        isFreeTier={props.subscription?.isFreeTier}
        onSyncClick={props.onSyncVoices}
        placeholder="Usa voz padrão do perfil"
      />
      {!props.isBuiltin && (
        <div className="space-y-1">
          <label className="text-[11.5px] font-bold text-[#4E636C]">Voz Base (Fallback)</label>
          <select value={props.draftSlot} onChange={(e) => props.setDraftSlot(e.target.value as "default" | "secret" | "renato" | "beatriz")} className="w-full rounded-[10px] border border-[#C6C2B5] bg-white px-2.5 py-2 text-xs font-medium text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none">
            <option value="default">Botelhinho (ELEVENLABS_BOTELHINHO_ID)</option>
            <option value="secret">Secreta (Segunda Voz)</option>
            <option value="renato">RenatoJr (ELEVENLABS_RENATO_ID)</option>
            <option value="beatriz">Beatriz (ELEVENLABS_BEATRIZ_ID)</option>
          </select>
        </div>
      )}
      <VoiceFormButtons saving={props.saving} onCancel={props.onCancel} onSave={props.onSave} />
    </div>
  );
}

function useAvatarVoiceEditor(props: AvatarVoiceCardProps) {
  const { toast } = useToast();
  const { avatar, customAvatar, voices, elevenLabsStatus, onToggleEdit } = props;
  const summary = resolveAvatarVoiceSummary({ avatar, custom: customAvatar, voices, elevenLabs: elevenLabsStatus });
  const [draftVoiceId, setDraftVoiceId] = useState(summary.configuredVoiceId);
  const [draftSlot, setDraftSlot] = useState<"default" | "secret" | "renato" | "beatriz">(customAvatar?.voiceSlot ?? "default");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraftVoiceId(summary.configuredVoiceId);
    setDraftSlot(customAvatar?.voiceSlot ?? "default");
  }, [avatar.id, summary.configuredVoiceId, customAvatar?.voiceSlot]);

  const resetDraft = () => {
    setDraftVoiceId(summary.configuredVoiceId);
    setDraftSlot(customAvatar?.voiceSlot ?? "default");
  };

  const saveVoice = async () => {
    setSaving(true);
    try {
      const cleaned = draftVoiceId.trim() || null;
      if (customAvatar) {
        const res = await campaignApi.updateGlobalAvatar(customAvatar.id, { voiceSlot: draftSlot, customVoiceId: cleaned });
        props.onAvatarsChanged(res.avatars);
      } else {
        const patch =
          avatar.id === "secret"
            ? { elevenlabsSecretVoiceId: cleaned }
            : avatar.id === "renatinho"
              ? { elevenlabsRenatoVoiceId: cleaned }
              : avatar.id === "beatriz"
                ? { elevenlabsBeatrizVoiceId: cleaned }
                : { elevenlabsVoiceId: cleaned };
        const res = await updateIntegrationsSettings(patch);
        props.onElevenLabsUpdated(res.elevenlabs);
      }
      clearMessageAudioCache();
      onToggleEdit(false);
      toast({ title: "Voz do avatar salva!", description: `Locução de "${avatar.displayName}" atualizada.` });
    } catch (err) {
      toast({ title: "Erro ao salvar voz", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    } finally { setSaving(false); }
  };

  return { summary, draftVoiceId, setDraftVoiceId, draftSlot, setDraftSlot, saving, resetDraft, saveVoice };
}

/** Contextual inspector card for reading and updating an avatar's voice settings. */
export default function AvatarVoiceCard(props: AvatarVoiceCardProps) {
  const editor = useAvatarVoiceEditor(props);
  const { summary } = editor;
  const fallbackDisplay = summary.isBuiltin
    ? props.elevenLabsStatus?.ready
      ? "ElevenLabs conectado"
      : summary.fallbackLabel
    : summary.fallbackLabel;

  return (
    <article
      data-testid="avatar-voice-card"
      className={`rounded-2xl bg-white border p-4 shadow-sm grid gap-2.5 transition ${
        props.isEditing ? "border-[#0D6E6E] shadow-[0_0_0_3px_rgba(13,110,110,0.12)]" : "border-[#DFDDD3]"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#0F2933]">
          <Mic className="w-3.5 h-3.5 text-[#0D6E6E]" />
          Voz &amp; Locução
        </h3>
        <button type="button" onClick={() => props.onToggleEdit(!props.isEditing)} data-testid="button-toggle-edit-voice" className="rounded-[10px] border border-[#C0E0E0] bg-[#E3F2F2] hover:bg-[#d4ebeb] px-3 py-1.5 text-[11.5px] font-bold text-[#0D6E6E] transition">
          {props.isEditing ? "Fechar" : "Alterar"}
        </button>
      </div>
      <div className="text-[12.5px] text-[#4E636C] leading-relaxed">
        Voz atual: <strong className="text-[#0F2933]">{summary.currentVoiceLabel}</strong>
        <br />
        {summary.isBuiltin ? "Perfil global: " : "Fallback: "}
        <strong className="text-[#0F2933]">{fallbackDisplay}</strong>
      </div>
      {props.isEditing && (
        <VoiceCardForm
          isBuiltin={summary.isBuiltin}
          draftVoiceId={editor.draftVoiceId}
          setDraftVoiceId={editor.setDraftVoiceId}
          draftSlot={editor.draftSlot}
          setDraftSlot={editor.setDraftSlot}
          voices={props.voices}
          subscription={props.subscription}
          isFetchingVoices={props.isFetchingVoices}
          onSyncVoices={props.onSyncVoices}
          saving={editor.saving}
          onCancel={() => { editor.resetDraft(); props.onToggleEdit(false); }}
          onSave={() => void editor.saveVoice()}
        />
      )}
    </article>
  );
}
