import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
} from "lucide-react";
import {
  cancelElevenLabsAuth,
  getElevenLabsAuthStatus,
  logoutElevenLabsAuth,
  startElevenLabsAuth,
  submitElevenLabsAuthCallback,
  type ElevenLabsOAuthStatus,
  type ElevenLabsStatus,
} from "@/lib/settingsApi";
import { useToast } from "@/hooks/use-toast";

interface ElevenLabsOAuthPanelProps {
  oauth?: ElevenLabsOAuthStatus;
  onConnected: () => Promise<void> | void;
  onDisconnected: (next: ElevenLabsStatus) => Promise<void> | void;
}

interface PendingAuthSession {
  sessionId: string;
  authUrl: string;
  bridgeActive: boolean;
  instructions: string;
}

function isLocalhostOrigin(): boolean {
  if (typeof window === "undefined") return true;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
}

function buildPendingInstructions(bridgeActive: boolean, fallbackInstructions: string): string {
  if (!isLocalhostOrigin()) {
    return "Após autorizar na ElevenLabs, o navegador tentará abrir http://localhost:8484/callback?... e exibirá erro de conexão (esperado em servidor remoto). Copie a URL completa da barra de endereços e cole abaixo.";
  }
  if (!bridgeActive) {
    return fallbackInstructions;
  }
  return fallbackInstructions;
}

export default function ElevenLabsOAuthPanel({
  oauth,
  onConnected,
  onDisconnected,
}: ElevenLabsOAuthPanelProps) {
  const { toast } = useToast();
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [pending, setPending] = useState<PendingAuthSession | null>(null);
  const [showManualCallback, setShowManualCallback] = useState(false);
  const [callbackInput, setCallbackInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (
      !pending &&
      oauth?.hasPendingSession &&
      oauth.pendingSessionId &&
      oauth.pendingAuthUrl &&
      !oauth.authenticated
    ) {
      const bridgeActive = Boolean(oauth.bridgeActive);
      setPending({
        sessionId: oauth.pendingSessionId,
        authUrl: oauth.pendingAuthUrl,
        bridgeActive,
        instructions: buildPendingInstructions(
          bridgeActive,
          "Autorize na aba da ElevenLabs; se o navegador não concluir o retorno, cole a URL de redirecionamento abaixo."
        ),
      });
      if (!isLocalhostOrigin()) {
        setShowManualCallback(true);
      }
    }
  }, [oauth, pending]);

  useEffect(() => {
    if (!pending) return;
    let active = true;
    const timer = window.setInterval(() => {
      void getElevenLabsAuthStatus()
        .then(async (status) => {
          if (!active) return;
          if (status.authenticated) {
            window.clearInterval(timer);
            setPending(null);
            setCallbackInput("");
            setShowManualCallback(false);
            setErrorMsg(null);
            await onConnected();
            toast({
              title: "Conta ElevenLabs conectada!",
              description: "Sincronizando suas vozes e saldo.",
            });
          } else if (status.lastError) {
            window.clearInterval(timer);
            setPending(null);
            setErrorMsg(status.lastError);
          } else if (!status.hasPendingSession) {
            window.clearInterval(timer);
            setPending(null);
          }
        })
        .catch(() => undefined);
    }, 1500);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [pending, onConnected, toast]);

  const handleStart = async () => {
    setStarting(true);
    setErrorMsg(null);
    try {
      const res = await startElevenLabsAuth();
      setPending({
        sessionId: res.sessionId,
        authUrl: res.authUrl,
        bridgeActive: res.bridgeActive,
        instructions: buildPendingInstructions(res.bridgeActive, res.instructions),
      });
      setShowManualCallback(!isLocalhostOrigin());
      setCallbackInput("");
      window.open(res.authUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao iniciar login ElevenLabs.";
      setErrorMsg(msg);
      toast({
        title: "Erro ao iniciar login ElevenLabs",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setStarting(false);
    }
  };

  const handleCancel = async () => {
    await cancelElevenLabsAuth();
    setPending(null);
    setCallbackInput("");
    setShowManualCallback(false);
  };

  const handleManualSubmit = async () => {
    if (!pending || !callbackInput.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await submitElevenLabsAuthCallback(pending.sessionId, callbackInput.trim());
      setPending(null);
      setCallbackInput("");
      setShowManualCallback(false);
      await onConnected();
      toast({
        title: "Conta ElevenLabs conectada!",
        description: "Sincronizando suas vozes e saldo.",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível validar o retorno.";
      setErrorMsg(msg);
      toast({
        title: "Erro ao confirmar login",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setDisconnecting(true);
    setErrorMsg(null);
    try {
      const res = await logoutElevenLabsAuth();
      setPending(null);
      await onDisconnected(res.elevenlabs);
      toast({ title: "Conta ElevenLabs desconectada" });
    } catch (err) {
      toast({
        title: "Erro ao desconectar conta ElevenLabs",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  if (oauth?.cliAvailable === false) {
    return null;
  }

  if (oauth?.authenticated && !pending) {
    return (
      <div
        data-testid="elevenlabs-oauth-connected"
        className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">
            Conta ElevenLabs conectada pelo navegador (OAuth)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleStart()}
            disabled={starting || disconnecting}
            data-testid="button-elevenlabs-oauth-reconnect"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition disabled:opacity-45"
          >
            {starting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Reconectar
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={disconnecting || starting}
            data-testid="button-elevenlabs-oauth-logout"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 transition disabled:opacity-45"
          >
            {disconnecting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            Desconectar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="elevenlabs-oauth-panel"
      className="rounded-xl border border-[#1e7880]/25 bg-[#eef8f8]/70 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-bold text-slate-900">
            Conexão rápida pelo navegador (sem copiar API Key)
          </div>
          <p className="text-xs text-slate-600">
            Entre na sua conta ElevenLabs pelo navegador e escolha as permissões diretamente na tela de autorização.
          </p>
        </div>

        {!pending && (
          <button
            type="button"
            onClick={() => void handleStart()}
            disabled={starting}
            data-testid="button-elevenlabs-oauth-start"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1e7880] hover:bg-[#165e65] px-4 py-2 text-xs font-semibold text-white shadow-sm transition disabled:opacity-45 shrink-0"
          >
            {starting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogIn className="w-3.5 h-3.5" />
            )}
            Conectar conta ElevenLabs pelo navegador
          </button>
        )}
      </div>

      {pending && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Loader2 className="w-4 h-4 animate-spin text-[#1e7880] shrink-0" />
              <span>Aguardando aprovação no navegador...</span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={pending.authUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-[#165e65] transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir página da ElevenLabs
              </a>
              <button
                type="button"
                onClick={() => void handleCancel()}
                className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition"
              >
                Cancelar
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">{pending.instructions}</p>

          <div>
            <button
              type="button"
              onClick={() => setShowManualCallback((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
            >
              {showManualCallback ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              Redirecionamento não completou? Colar URL de retorno
            </button>

            {showManualCallback && (
              <div className="mt-2 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={callbackInput}
                  onChange={(e) => setCallbackInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && callbackInput.trim() && !submitting) {
                      e.preventDefault();
                      void handleManualSubmit();
                    }
                  }}
                  data-testid="input-elevenlabs-oauth-callback"
                  placeholder="http://localhost:8484/callback?code=...&state=..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => void handleManualSubmit()}
                  disabled={submitting || !callbackInput.trim()}
                  data-testid="button-elevenlabs-oauth-submit"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                >
                  {submitting && <Loader2 className="w-3 h-3 animate-spin" />}
                  Confirmar URL
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
