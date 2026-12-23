import { useEffect, useState } from "react";
import { CheckCircle2, ListMusic, Loader2, Mic, Trash2, Volume2 } from "lucide-react";
import {
  DEFAULT_VOICE_SETTINGS,
  type ElevenLabsVoiceSettingsOverride,
} from "@/lib/elevenlabsApi";
import {
  activateElevenLabsAccount,
  createElevenLabsAccount,
  deleteElevenLabsAccount,
  testElevenLabsVoice,
  updateIntegrationsSettings,
  type ElevenLabsModelOption,
  type ElevenLabsStatus,
} from "@/lib/settingsApi";
import { clearMessageAudioCache } from "@/lib/speechService";
import { useAudioPreviewPlayer, useElevenLabsVoices } from "@/hooks/useElevenLabsVoices";
import { useToast } from "@/hooks/use-toast";
import VoicePickerSelect from "@/components/voice/VoicePickerSelect";
import AccountSwitcherBar from "./AccountSwitcherBar";
import ElevenLabsOAuthPanel from "./ElevenLabsOAuthPanel";
import ElevenLabsSubscriptionBanner from "./ElevenLabsSubscriptionBanner";
import ElevenLabsVoiceList from "./ElevenLabsVoiceList";
import ElevenLabsVoiceCloneModal from "./ElevenLabsVoiceCloneModal";
import ElevenLabsVoiceSettingsPanel from "./ElevenLabsVoiceSettingsPanel";

interface ElevenLabsSettingsCardProps {
  status: ElevenLabsStatus;
  models: ElevenLabsModelOption[];
  onUpdated: (next: ElevenLabsStatus) => void;
  onRefresh?: () => Promise<void> | void;
}

export default function ElevenLabsSettingsCard({
  status,
  models,
  onUpdated,
  onRefresh,
}: ElevenLabsSettingsCardProps) {
  const { toast } = useToast();

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [voiceId, setVoiceId] = useState(status.voiceId);
  const [secretVoiceId, setSecretVoiceId] = useState(status.secretVoiceId);
  const [renatoVoiceId, setRenatoVoiceId] = useState(status.renatoVoiceId);
  const [beatrizVoiceId, setBeatrizVoiceId] = useState(status.beatrizVoiceId);
  const [modelId, setModelId] = useState(status.modelId);
  const [voiceSettings, setVoiceSettings] = useState<ElevenLabsVoiceSettingsOverride>(
    status.voiceSettings ?? DEFAULT_VOICE_SETTINGS
  );
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showVoiceList, setShowVoiceList] = useState(false);
  const [cloneModalOpen, setCloneModalOpen] = useState(false);

  const {
    voices,
    subscription,
    isFetching,
    voicesError,
    subscriptionError,
    refetchAll,
    invalidateVoices,
  } = useElevenLabsVoices(status.apiKeyConfigured);

  const { playBlob } = useAudioPreviewPlayer((msg) => {
    toast({ title: "Erro ao reproduzir teste", description: msg, variant: "destructive" });
  });

  useEffect(() => {
    setVoiceId(status.voiceId);
    setSecretVoiceId(status.secretVoiceId);
    setRenatoVoiceId(status.renatoVoiceId);
    setBeatrizVoiceId(status.beatrizVoiceId);
    setModelId(status.modelId);
    setVoiceSettings(status.voiceSettings ?? DEFAULT_VOICE_SETTINGS);
  }, [status.voiceId, status.secretVoiceId, status.renatoVoiceId, status.beatrizVoiceId, status.modelId, status.voiceSettings]);

  const hasSavedOverrides =
    status.apiKeySource === "saved" ||
    status.voiceIdSource === "saved" ||
    status.secretVoiceIdSource === "saved" ||
    status.renatoVoiceIdSource === "saved" ||
    status.beatrizVoiceIdSource === "saved" ||
    status.modelIdSource === "saved" ||
    Boolean(status.voiceSettings?.enabled);

  const handleSave = async () => {
    setSaving(true);
    const hadNewApiKey = Boolean(apiKeyInput.trim());
    try {
      const res = await updateIntegrationsSettings({
        ...(hadNewApiKey ? { elevenlabsApiKey: apiKeyInput.trim() } : {}),
        elevenlabsVoiceId: voiceId.trim() || null,
        elevenlabsSecretVoiceId: secretVoiceId.trim() || null,
        elevenlabsRenatoVoiceId: renatoVoiceId.trim() || null,
        elevenlabsBeatrizVoiceId: beatrizVoiceId.trim() || null,
        elevenlabsModelId: modelId.trim() || null,
        elevenlabsVoiceSettings: voiceSettings,
      });
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
      setApiKeyInput("");
      if (hadNewApiKey) {
        void refetchAll();
      }
      toast({
        title: "Configurações ElevenLabs salvas!",
        description: "Aplicadas imediatamente na síntese de voz.",
      });
    } catch (err) {
      toast({
        title: "Erro ao salvar ElevenLabs",
        description: err instanceof Error ? err.message : "Verifique os IDs informados.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearOverrides = async () => {
    setSaving(true);
    try {
      const res = await updateIntegrationsSettings({
        elevenlabsApiKey: null,
        elevenlabsVoiceId: null,
        elevenlabsSecretVoiceId: null,
        elevenlabsRenatoVoiceId: null,
        elevenlabsBeatrizVoiceId: null,
        elevenlabsModelId: null,
        elevenlabsVoiceSettings: null,
      });
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
      setApiKeyInput("");
      toast({ title: "Overrides ElevenLabs removidos" });
    } catch (err) {
      toast({
        title: "Erro ao limpar configurações",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestVoice = async () => {
    setTesting(true);
    try {
      const blob = await testElevenLabsVoice("default", voiceId.trim() || undefined);
      await playBlob("settings-test-default", blob);
      toast({ title: "Áudio de teste reproduzido!" });
    } catch (err) {
      toast({
        title: "Falha ao testar voz ElevenLabs",
        description: err instanceof Error ? err.message : "Verifique API Key e Voice ID.",
        variant: "destructive",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleCloned = async (
    newVoiceId: string,
    assignSlot: "none" | "default" | "secret" | "renato" | "beatriz"
  ) => {
    await invalidateVoices();
    if (assignSlot === "default") {
      setVoiceId(newVoiceId);
      const res = await updateIntegrationsSettings({ elevenlabsVoiceId: newVoiceId });
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
    } else if (assignSlot === "secret") {
      setSecretVoiceId(newVoiceId);
      const res = await updateIntegrationsSettings({ elevenlabsSecretVoiceId: newVoiceId });
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
    } else if (assignSlot === "renato") {
      setRenatoVoiceId(newVoiceId);
      const res = await updateIntegrationsSettings({ elevenlabsRenatoVoiceId: newVoiceId });
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
    } else if (assignSlot === "beatriz") {
      setBeatrizVoiceId(newVoiceId);
      const res = await updateIntegrationsSettings({ elevenlabsBeatrizVoiceId: newVoiceId });
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
    }
  };

  const handleDeleted = async (
    deletedId: string,
    clearedSlots: Array<"default" | "secret" | "renato" | "beatriz">
  ) => {
    await invalidateVoices();
    if (clearedSlots.includes("default") || voiceId === deletedId) {
      setVoiceId("");
    }
    if (clearedSlots.includes("secret") || secretVoiceId === deletedId) {
      setSecretVoiceId("");
    }
    if (clearedSlots.includes("renato") || renatoVoiceId === deletedId) {
      setRenatoVoiceId("");
    }
    if (clearedSlots.includes("beatriz") || beatrizVoiceId === deletedId) {
      setBeatrizVoiceId("");
    }
    if (clearedSlots.length > 0) {
      onUpdated({
        ...status,
        ...(clearedSlots.includes("default")
          ? { voiceId: "", voiceIdSource: "default" }
          : {}),
        ...(clearedSlots.includes("secret")
          ? { secretVoiceId: "", secretVoiceIdSource: "default" }
          : {}),
        ...(clearedSlots.includes("renato")
          ? { renatoVoiceId: "", renatoVoiceIdSource: "default" }
          : {}),
        ...(clearedSlots.includes("beatriz")
          ? { beatrizVoiceId: "", beatrizVoiceIdSource: "default" }
          : {}),
      });
      clearMessageAudioCache();
    }
  };

  const handleAddAccount = async (label: string, apiKey: string) => {
    setSaving(true);
    try {
      const res = await createElevenLabsAccount({
        label,
        apiKey,
        modelId: modelId.trim() || undefined,
        activate: true,
      });
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
      await invalidateVoices();
      toast({
        title: `Conta "${label}" ativada!`,
        description: "Sincronizando vozes e saldo da nova conta.",
      });
    } catch (err) {
      toast({
        title: "Erro ao salvar conta ElevenLabs",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleActivateAccount = async (accountId: string | "env") => {
    setSaving(true);
    try {
      const res = await activateElevenLabsAccount(accountId);
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
      await invalidateVoices();
      toast({
        title:
          accountId === "env"
            ? "Usando configuração padrão do .env"
            : `Conta "${res.elevenlabs.activeAccountLabel ?? ""}" ativada!`,
      });
    } catch (err) {
      toast({
        title: "Erro ao trocar conta ElevenLabs",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    setSaving(true);
    try {
      const res = await deleteElevenLabsAccount(accountId);
      onUpdated(res.elevenlabs);
      clearMessageAudioCache();
      await invalidateVoices();
      toast({ title: "Conta ElevenLabs removida" });
    } catch (err) {
      toast({
        title: "Erro ao remover conta ElevenLabs",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const statusBadgeText = status.ready
    ? status.activeAccountLabel
      ? `Pronto · ${status.activeAccountLabel} (${status.maskedApiKey})`
      : status.apiKeySource === "oauth"
        ? "Pronto · Navegador (OAuth)"
        : `Pronto (${status.maskedApiKey})`
    : status.apiKeyConfigured
      ? "Falta Voice ID principal"
      : "Não configurado";

  return (
    <section
      data-testid="settings-elevenlabs-card"
      className="rounded-2xl bg-white border border-[#DFDDD3] shadow-sm p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#0D6E6E]" />
            <h2 className="text-base font-bold text-[#0F2933]">ElevenLabs Text-to-Speech</h2>
          </div>
          <p className="text-xs text-[#4E636C]">
            Locução dos sorteios ao vivo, clonagem de vozes e seleção visual integrada.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            status.ready
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-[#F4F3EE] text-[#4E636C] border-[#DFDDD3]"
          }`}
        >
          {status.ready && <CheckCircle2 className="w-3 h-3" />}
          {statusBadgeText}
        </span>
      </div>

      <ElevenLabsOAuthPanel
        oauth={status.oauth}
        onConnected={async () => {
          clearMessageAudioCache();
          await onRefresh?.();
          await invalidateVoices();
        }}
        onDisconnected={async (nextStatus) => {
          onUpdated(nextStatus);
          clearMessageAudioCache();
          await invalidateVoices();
        }}
      />

      <AccountSwitcherBar
        serviceName="ElevenLabs"
        accounts={status.accounts.map((a) => ({
          id: a.id,
          label: a.label,
          maskedKey: a.maskedKey,
          active: a.active,
          meta: a.modelId,
        }))}
        activeAccountId={status.activeAccountId}
        keyPlaceholder="Cole a ELEVENLABS_API_KEY desta conta"
        busy={saving}
        testIdPrefix="elevenlabs"
        onAdd={handleAddAccount}
        onActivate={handleActivateAccount}
        onDelete={handleDeleteAccount}
      />

      {status.apiKeyConfigured && (
        <ElevenLabsSubscriptionBanner
          subscription={subscription}
          voicesCount={voices.length}
          loading={isFetching}
          error={voicesError || subscriptionError}
          onSync={() => void refetchAll()}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#4E636C]">
            API Key (<code className="font-mono">ELEVENLABS_API_KEY</code>)
          </label>
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            data-testid="input-elevenlabs-api-key"
            placeholder={
              status.apiKeySource === "oauth"
                ? "Conectado via navegador (OAuth) — opcional substituir por API Key"
                : status.apiKeyConfigured
                  ? `Atual: ${status.maskedApiKey} (digite para substituir)`
                  : "Cole sua ELEVENLABS_API_KEY"
            }
            className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-mono text-[#0F2933] placeholder:font-sans placeholder:text-[#71858E] focus:border-[#0D6E6E] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#4E636C]">Modelo TTS</label>
          <select
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            data-testid="select-elevenlabs-model"
            className="w-full rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-medium text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <VoicePickerSelect
          label="Voz Botelhinho (ELEVENLABS_BOTELHINHO_ID)"
          value={voiceId}
          onChange={setVoiceId}
          voices={voices}
          loading={isFetching}
          emptyLabel="Padrão Botelhinho (gSqboHdAD2Dx46dcFbVS)"
          allowManualFallback
          variant="minimal"
          testId="input-elevenlabs-voice-id"
          isFreeTier={subscription?.isFreeTier}
          placeholder="gSqboHdAD2Dx46dcFbVS"
        />

        <VoicePickerSelect
          label="Voz Secreta (Opcional)"
          value={secretVoiceId}
          onChange={setSecretVoiceId}
          voices={voices}
          loading={isFetching}
          emptyLabel="Padrão Secreta (mUky0Vj9aTVkI6tfQGMe)"
          allowManualFallback
          variant="minimal"
          testId="input-elevenlabs-secret-voice-id"
          isFreeTier={subscription?.isFreeTier}
          placeholder="mUky0Vj9aTVkI6tfQGMe"
        />

        <VoicePickerSelect
          label="Voz RenatoJr (ELEVENLABS_RENATO_ID)"
          value={renatoVoiceId}
          onChange={setRenatoVoiceId}
          voices={voices}
          loading={isFetching}
          emptyLabel="Padrão RenatoJr (i0O9quFoFDIShMR67bQe)"
          allowManualFallback
          variant="minimal"
          testId="input-elevenlabs-renato-voice-id"
          isFreeTier={subscription?.isFreeTier}
          placeholder="i0O9quFoFDIShMR67bQe"
        />

        <VoicePickerSelect
          label="Voz Beatriz (ELEVENLABS_BEATRIZ_ID)"
          value={beatrizVoiceId}
          onChange={setBeatrizVoiceId}
          voices={voices}
          loading={isFetching}
          emptyLabel="Padrão Beatriz (dZhs5khsZjfmnU2UwI6N)"
          allowManualFallback
          variant="minimal"
          testId="input-elevenlabs-beatriz-voice-id"
          isFreeTier={subscription?.isFreeTier}
          placeholder="dZhs5khsZjfmnU2UwI6N"
        />
      </div>

      <ElevenLabsVoiceSettingsPanel
        modelId={modelId}
        value={voiceSettings}
        onChange={setVoiceSettings}
      />

      {status.apiKeyConfigured && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCloneModalOpen(true)}
            data-testid="button-open-clone-voice"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C0E0E0] bg-[#E3F2F2] hover:bg-[#d4ebeb] px-3.5 py-2 text-xs font-bold text-[#0D6E6E] transition"
          >
            <Mic className="w-3.5 h-3.5" />
            Clonar Nova Voz
          </button>

          <button
            type="button"
            onClick={() => setShowVoiceList((prev) => !prev)}
            data-testid="button-toggle-voice-list"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3.5 py-2 text-xs font-bold text-[#0F2933] transition"
          >
            <ListMusic className="w-3.5 h-3.5" />
            {showVoiceList
              ? "Ocultar vozes da conta"
              : `Gerenciar vozes da conta (${voices.length})`}
          </button>
        </div>
      )}

      {status.apiKeyConfigured && showVoiceList && (
        <ElevenLabsVoiceList
          voices={voices}
          selectedPrimaryId={voiceId}
          selectedSecretId={secretVoiceId}
          selectedRenatoId={renatoVoiceId}
          selectedBeatrizId={beatrizVoiceId}
          onSelectPrimary={setVoiceId}
          onSelectSecret={setSecretVoiceId}
          onSelectRenato={setRenatoVoiceId}
          onSelectBeatriz={setBeatrizVoiceId}
          onDeleted={handleDeleted}
        />
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          data-testid="button-save-elevenlabs"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] px-4 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-45"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Salvar configurações
        </button>

        <button
          type="button"
          onClick={() => void handleTestVoice()}
          disabled={testing || (!status.ready && !(status.apiKeyConfigured && voiceId.trim()))}
          data-testid="button-test-elevenlabs"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3.5 py-2 text-xs font-bold text-[#0F2933] transition disabled:opacity-45"
        >
          {testing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" />
          )}
          Testar Voz
        </button>

        {hasSavedOverrides && (
          <button
            type="button"
            onClick={() => void handleClearOverrides()}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#FCEBEC] px-3 py-2 text-xs font-semibold text-[#C23640] transition disabled:opacity-45"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Limpar overrides
          </button>
        )}
      </div>

      <ElevenLabsVoiceCloneModal
        open={cloneModalOpen}
        onOpenChange={setCloneModalOpen}
        subscription={subscription}
        onCloned={handleCloned}
      />
    </section>
  );
}
