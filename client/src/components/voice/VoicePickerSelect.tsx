import { useMemo, useState } from "react";
import { AlertTriangle, Keyboard, ListMusic, Loader2, Play, RefreshCw, Square } from "lucide-react";
import type { ElevenLabsVoiceSummary } from "@/lib/elevenlabsApi";
import { useAudioPreviewPlayer } from "@/hooks/useElevenLabsVoices";
import { useToast } from "@/hooks/use-toast";

interface VoicePickerSelectProps {
  label: string;
  value: string;
  onChange: (voiceId: string) => void;
  voices: ElevenLabsVoiceSummary[];
  loading?: boolean;
  emptyLabel?: string;
  allowManualFallback?: boolean;
  variant?: "minimal" | "studio";
  testId?: string;
  onSyncClick?: () => void;
  disabled?: boolean;
  isFreeTier?: boolean;
  placeholder?: string;
}

function formatVoiceOptionLabel(voice: ElevenLabsVoiceSummary): string {
  const lang = voice.languages[0] || voice.labels.language;
  const accent = voice.labels.accent;
  const meta = [lang, accent].filter(Boolean).join(" · ");
  return meta ? `${voice.name} (${meta})` : voice.name;
}

export default function VoicePickerSelect({
  label,
  value,
  onChange,
  voices,
  loading = false,
  emptyLabel = "Usar voz padrão",
  allowManualFallback = true,
  variant = "minimal",
  testId,
  onSyncClick,
  disabled = false,
  isFreeTier = false,
  placeholder = "Ex: JBFqnCBsd6RMkjVDRZzb",
}: VoicePickerSelectProps) {
  const { toast } = useToast();
  const [manualMode, setManualMode] = useState(false);

  const { playingId, playUrl, stop } = useAudioPreviewPlayer((message) => {
    toast({ title: "Erro no preview", description: message, variant: "destructive" });
  });

  const { customVoices, premadeVoices, otherVoices, selectedVoice } = useMemo(() => {
    const custom: ElevenLabsVoiceSummary[] = [];
    const premade: ElevenLabsVoiceSummary[] = [];
    const other: ElevenLabsVoiceSummary[] = [];
    let matched: ElevenLabsVoiceSummary | undefined;

    for (const voice of voices) {
      if (voice.voiceId === value) matched = voice;
      if (voice.isCustom) {
        custom.push(voice);
      } else if (voice.category === "premade") {
        premade.push(voice);
      } else {
        other.push(voice);
      }
    }

    return {
      customVoices: custom,
      premadeVoices: premade,
      otherVoices: other,
      selectedVoice: matched,
    };
  }, [voices, value]);

  const hasUnknownValue = Boolean(value.trim()) && voices.length > 0 && !selectedVoice;
  const showFreeTierWarning = Boolean(
    isFreeTier && selectedVoice && !selectedVoice.isCustom && selectedVoice.category !== "premade"
  );

  const isStudio = variant === "studio";
  const labelClass = isStudio
    ? "text-xs font-bold text-[#4E636C]"
    : "text-xs font-semibold text-[#4E636C]";
  const inputClass = isStudio
    ? "w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none"
    : "w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-medium text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none";
  const btnClass = isStudio
    ? "inline-flex items-center justify-center rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-2.5 py-2 text-xs font-bold text-[#0F2933] transition disabled:opacity-45 shrink-0"
    : "inline-flex items-center justify-center rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-2.5 py-2 text-xs font-semibold text-[#4E636C] transition disabled:opacity-45 shrink-0";

  const isPlaying = playingId === `picker-${value}`;
  const canPreview = Boolean(selectedVoice?.previewUrl);

  const handleTogglePreview = () => {
    if (!selectedVoice?.previewUrl) return;
    if (isPlaying) {
      stop();
    } else {
      void playUrl(`picker-${value}`, selectedVoice.previewUrl);
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label className={labelClass}>{label}</label>
        <div className="flex items-center gap-2">
          {onSyncClick && (
            <button
              type="button"
              onClick={onSyncClick}
              disabled={loading || disabled}
              title="Sincronizar vozes da ElevenLabs"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D6E6E] hover:underline disabled:opacity-45"
            >
              {loading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              Sincronizar
            </button>
          )}
          {allowManualFallback && (
            <button
              type="button"
              onClick={() => setManualMode((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#71858E] hover:text-[#0F2933]"
            >
              {manualMode ? (
                <>
                  <ListMusic className="w-3 h-3" />
                  Lista
                </>
              ) : (
                <>
                  <Keyboard className="w-3 h-3" />
                  ID manual
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {manualMode || voices.length === 0 ? (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            data-testid={testId}
            placeholder={
              loading ? "Sincronizando vozes..." : placeholder
            }
            className={`${inputClass} font-mono`}
          />
        ) : (
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            data-testid={testId}
            className={inputClass}
          >
            <option value="">{emptyLabel}</option>
            {hasUnknownValue && (
              <option value={value}>{`ID manual atual (${value})`}</option>
            )}
            {customVoices.length > 0 && (
              <optgroup label="Minhas Vozes (Clonadas / Criadas)">
                {customVoices.map((voice) => (
                  <option key={voice.voiceId} value={voice.voiceId}>
                    {formatVoiceOptionLabel(voice)}
                  </option>
                ))}
              </optgroup>
            )}
            {premadeVoices.length > 0 && (
              <optgroup label="Vozes Pré-prontas (Premade)">
                {premadeVoices.map((voice) => (
                  <option key={voice.voiceId} value={voice.voiceId}>
                    {formatVoiceOptionLabel(voice)}
                  </option>
                ))}
              </optgroup>
            )}
            {otherVoices.length > 0 && (
              <optgroup label="Biblioteca / Outras">
                {otherVoices.map((voice) => (
                  <option key={voice.voiceId} value={voice.voiceId}>
                    {formatVoiceOptionLabel(voice)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}

        <button
          type="button"
          onClick={handleTogglePreview}
          disabled={!canPreview || disabled}
          title={
            canPreview
              ? isPlaying
                ? "Parar preview"
                : "Ouvir preview gratuito (0 créditos)"
              : "Preview gratuito indisponível para este ID"
          }
          className={btnClass}
        >
          {isPlaying ? (
            <Square className="w-3.5 h-3.5 text-rose-600" />
          ) : (
            <Play className="w-3.5 h-3.5 text-[#0D6E6E]" />
          )}
        </button>
      </div>

      {hasUnknownValue && (
        <p className="text-[11px] text-amber-700 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          ID não encontrado nas vozes sincronizadas desta conta.
        </p>
      )}
      {showFreeTierWarning && (
        <p className="text-[11px] text-amber-700 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          Conta Free: vozes da biblioteca podem falhar com erro 402; prefira vozes Premade.
        </p>
      )}
    </div>
  );
}
