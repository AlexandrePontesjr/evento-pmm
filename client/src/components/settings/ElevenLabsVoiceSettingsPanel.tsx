import { useState } from "react";
import { ChevronDown, ChevronUp, Info, SlidersHorizontal } from "lucide-react";
import {
  VOICE_SETTINGS_PRESETS,
  type ElevenLabsVoiceSettingsOverride,
} from "@/lib/elevenlabsApi";

interface ElevenLabsVoiceSettingsPanelProps {
  modelId: string;
  value: ElevenLabsVoiceSettingsOverride;
  onChange: (next: ElevenLabsVoiceSettingsOverride) => void;
}

export default function ElevenLabsVoiceSettingsPanel({
  modelId,
  value,
  onChange,
}: ElevenLabsVoiceSettingsPanelProps) {
  const [expanded, setExpanded] = useState(value.enabled);
  const isV4 = modelId.startsWith("eleven_v4");
  const isFlash = modelId.startsWith("eleven_flash");

  const updateField = <K extends keyof ElevenLabsVoiceSettingsOverride>(
    key: K,
    fieldValue: ElevenLabsVoiceSettingsOverride[K]
  ) => {
    onChange({ ...value, [key]: fieldValue });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/50">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        data-testid="toggle-voice-settings-panel"
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left"
      >
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#1e7880]" />
          <span className="text-xs font-semibold text-slate-800">
            Ajustes Finos de Voz (<code className="font-mono">voice_settings</code>)
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              value.enabled
                ? "bg-[#eef8f8] text-[#165e65] border border-[#1e7880]/25"
                : "bg-slate-200/70 text-slate-600"
            }`}
          >
            {value.enabled ? "Manual ativo" : "Automático por modo"}
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-slate-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-500" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-slate-200 p-3.5 space-y-3.5 bg-white rounded-b-xl">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-slate-800">
                Usar ajustes manuais globais
              </div>
              <div className="text-[11px] text-slate-500">
                Sobrescreve os presets automáticos de cada modo do sorteio (festivo, mensagem, etc.).
              </div>
            </div>
            <input
              type="checkbox"
              checked={value.enabled}
              onChange={(e) => updateField("enabled", e.target.checked)}
              data-testid="checkbox-voice-settings-enabled"
              className="h-4 w-4 rounded border-slate-300 text-[#1e7880] focus:ring-[#1e7880]"
            />
          </label>

          <div className="flex flex-wrap gap-1.5">
            {VOICE_SETTINGS_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ ...preset.settings })}
                title={preset.description}
                className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {value.enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Estabilidade</span>
                  <span className="font-mono text-slate-600">{value.stability.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={value.stability}
                  onChange={(e) => updateField("stability", parseFloat(e.target.value))}
                  className="w-full accent-[#1e7880]"
                />
                <p className="text-[11px] text-slate-500">
                  Menor = mais expressivo; maior = tom mais estável.
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Similaridade</span>
                  <span className="font-mono text-slate-600">
                    {value.similarityBoost.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={value.similarityBoost}
                  onChange={(e) => updateField("similarityBoost", parseFloat(e.target.value))}
                  className="w-full accent-[#1e7880]"
                />
                <p className="text-[11px] text-slate-500">
                  Fidelidade à amostra original da voz.
                </p>
              </div>

              {!isV4 && (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">Estilo</span>
                      <span className="font-mono text-slate-600">
                        {(value.style ?? 0).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={value.style ?? 0}
                      onChange={(e) => updateField("style", parseFloat(e.target.value))}
                      className="w-full accent-[#1e7880]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">Velocidade</span>
                      <span className="font-mono text-slate-600">
                        {(value.speed ?? 1).toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={1.2}
                      step={0.02}
                      value={value.speed ?? 1}
                      onChange={(e) => updateField("speed", parseFloat(e.target.value))}
                      className="w-full accent-[#1e7880]"
                    />
                    <p className="text-[11px] text-slate-500">
                      Faixa natural 0.70x–1.20x (API REST suporta 0.25–4.0).
                    </p>
                  </div>

                  <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={value.useSpeakerBoost ?? true}
                      onChange={(e) => updateField("useSpeakerBoost", e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#1e7880]"
                    />
                    Ativar Speaker Boost (realça clareza e timbre)
                  </label>
                </>
              )}
            </div>
          )}

          {isV4 && (
            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <Info className="w-3.5 h-3.5 text-[#1e7880] shrink-0 mt-0.5" />
              <span>
                No <strong>Eleven v4</strong>, apenas Estabilidade e Similaridade são aplicados pela API; controle ritmo e emoção por pontuação e tags de áudio como{" "}
                <code className="font-mono">[excited]</code> ou <code className="font-mono">[warm]</code>.
              </span>
            </div>
          )}

          {isFlash && (
            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <Info className="w-3.5 h-3.5 text-[#1e7880] shrink-0 mt-0.5" />
              <span>
                Modelos <strong>Flash</strong> priorizam latência mínima (~75ms) e podem ignorar parte dos ajustes finos de estilo.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
