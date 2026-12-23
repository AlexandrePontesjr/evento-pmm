import { useState } from "react";
import { Box, CheckCircle2, Loader2, Trash2 } from "lucide-react";
import {
  activateTripoAccount,
  createTripoAccount,
  deleteTripoAccount,
  testTripoConnection,
  updateIntegrationsSettings,
  type TripoStatus,
} from "@/lib/settingsApi";
import { useToast } from "@/hooks/use-toast";
import AccountSwitcherBar from "./AccountSwitcherBar";

interface TripoSettingsCardProps {
  status: TripoStatus;
  onUpdated: (next: TripoStatus) => void;
}

export default function TripoSettingsCard({
  status,
  onUpdated,
}: TripoSettingsCardProps) {
  const { toast } = useToast();
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const badgeLabel = !status.configured
    ? "Não configurado"
    : status.activeAccountLabel
      ? `Ativa: ${status.activeAccountLabel} (${status.maskedKey})`
      : status.source === "saved"
        ? `Ativo via painel (${status.maskedKey})`
        : `Ativo via .env (${status.maskedKey})`;

  const handleSave = async () => {
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      toast({ title: "Informe a chave da API Tripo", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await updateIntegrationsSettings({ tripoApiKey: trimmed });
      onUpdated(res.tripo);
      setApiKeyInput("");
      toast({
        title: "Chave Tripo 3D salva!",
        description: "Pronta para uso imediato sem reiniciar o servidor.",
      });
    } catch (err) {
      toast({
        title: "Erro ao salvar chave Tripo",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearSaved = async () => {
    setSaving(true);
    try {
      const res = await updateIntegrationsSettings({ tripoApiKey: null });
      onUpdated(res.tripo);
      toast({ title: "Chave salva removida" });
    } catch (err) {
      toast({
        title: "Erro ao remover chave",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await testTripoConnection();
      toast({
        title: "Tripo 3D conectado",
        description: res.message,
      });
    } catch (err) {
      toast({
        title: "Falha no teste Tripo 3D",
        description: err instanceof Error ? err.message : "Verifique a chave.",
        variant: "destructive",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleAddAccount = async (label: string, apiKey: string) => {
    setSaving(true);
    try {
      const res = await createTripoAccount({ label, apiKey, activate: true });
      onUpdated(res.tripo);
      toast({
        title: `Conta "${label}" ativada!`,
        description: "Pronta para gerar modelos 3D imediatamente.",
      });
    } catch (err) {
      toast({
        title: "Erro ao salvar conta Tripo",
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
      const res = await activateTripoAccount(accountId);
      onUpdated(res.tripo);
      toast({
        title:
          accountId === "env"
            ? "Usando chave padrão do .env"
            : `Conta "${res.tripo.activeAccountLabel ?? ""}" ativada!`,
      });
    } catch (err) {
      toast({
        title: "Erro ao trocar conta Tripo",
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
      const res = await deleteTripoAccount(accountId);
      onUpdated(res.tripo);
      toast({ title: "Conta Tripo removida" });
    } catch (err) {
      toast({
        title: "Erro ao remover conta Tripo",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      data-testid="settings-tripo-card"
      className="rounded-2xl bg-white border border-[#DFDDD3] shadow-sm p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Box className="w-4 h-4 text-[#0D6E6E]" />
            <h2 className="text-base font-bold text-[#0F2933]">
              Tripo 3D (<code className="font-mono text-xs">TRIPO_API_KEY</code>)
            </h2>
          </div>
          <p className="text-xs text-[#4E636C]">
            Converte a imagem 2D em modelo 3D com esqueleto Mixamo automático.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            status.configured
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-[#F4F3EE] text-[#4E636C] border-[#DFDDD3]"
          }`}
        >
          {status.configured && <CheckCircle2 className="w-3 h-3" />}
          {badgeLabel}
        </span>
      </div>

      <AccountSwitcherBar
        serviceName="Tripo 3D"
        accounts={status.accounts}
        activeAccountId={status.activeAccountId}
        keyPlaceholder="Cole a TRIPO_API_KEY desta conta"
        busy={saving}
        testIdPrefix="tripo"
        onAdd={handleAddAccount}
        onActivate={handleActivateAccount}
        onDelete={handleDeleteAccount}
      />

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="password"
          value={apiKeyInput}
          onChange={(e) => setApiKeyInput(e.target.value)}
          data-testid="input-tripo-api-key"
          placeholder={
            status.configured
              ? `Chave atual: ${status.maskedKey} (digite para atualizar)`
              : "Ou cole uma TRIPO_API_KEY rápida"
          }
          className="flex-1 rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-sm font-mono text-[#0F2933] placeholder:font-sans placeholder:text-[#71858E] focus:border-[#0D6E6E] focus:outline-none"
        />

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !apiKeyInput.trim()}
            data-testid="button-save-tripo-key"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] px-4 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-45"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Salvar chave
          </button>

          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing || !status.configured}
            data-testid="button-test-tripo"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3.5 py-2 text-xs font-bold text-[#0F2933] transition disabled:opacity-45"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Testar conexão
          </button>

          {status.source === "saved" && (
            <button
              type="button"
              onClick={() => void handleClearSaved()}
              disabled={saving}
              title="Desativar override salvo no painel"
              className="inline-flex items-center gap-1 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#FCEBEC] px-3 py-2 text-xs font-semibold text-[#C23640] transition disabled:opacity-45"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
