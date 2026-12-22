import { AlertCircle, CheckCircle2, Lock, RefreshCw, Sparkles } from "lucide-react";
import type { ElevenLabsSubscriptionSummary } from "@/lib/elevenlabsApi";

interface ElevenLabsSubscriptionBannerProps {
  subscription: ElevenLabsSubscriptionSummary | null;
  voicesCount: number;
  loading: boolean;
  error: string | null;
  onSync: () => void;
}

function formatNumber(n: number): string {
  return n.toLocaleString("pt-BR");
}

function formatResetDate(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function ElevenLabsSubscriptionBanner({
  subscription,
  voicesCount,
  loading,
  error,
  onSync,
}: ElevenLabsSubscriptionBannerProps) {
  const resetLabel = formatResetDate(subscription?.nextResetAt);

  return (
    <div
      data-testid="elevenlabs-subscription-banner"
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#eef8f8] border border-[#1e7880]/25 px-2.5 py-0.5 text-[11px] font-semibold text-[#165e65] uppercase tracking-wide">
            <Sparkles className="w-3 h-3" />
            {subscription ? `Plano ${subscription.tier}` : "Conta ElevenLabs"}
          </span>

          {subscription && (
            <>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                  subscription.canUseInstantVoiceCloning
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {subscription.canUseInstantVoiceCloning ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <Lock className="w-3 h-3" />
                )}
                Clonagem:{" "}
                {subscription.canUseInstantVoiceCloning ? "Disponível" : "Requer plano pago"}
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                  subscription.canUseVoiceLibraryApi
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                {subscription.canUseVoiceLibraryApi
                  ? "Voice Library API: Liberada"
                  : "Plano Free: apenas vozes Premade via API"}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onSync}
          disabled={loading}
          data-testid="button-sync-elevenlabs"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition disabled:opacity-45"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Sincronizar Vozes e Saldo
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {subscription && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Uso de caracteres:{" "}
              <strong className="text-slate-900">
                {formatNumber(subscription.characterCount)}
              </strong>{" "}
              / {formatNumber(subscription.characterLimit)} (
              <strong className="text-[#165e65]">
                {formatNumber(subscription.remainingCharacters)} restantes
              </strong>
              )
            </span>
            <span className="text-[11px] text-slate-500">
              {voicesCount} vozes sincronizadas
              {resetLabel ? ` · Renova em ${resetLabel}` : ""}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full transition-all ${
                subscription.usagePercent >= 90
                  ? "bg-rose-500"
                  : subscription.usagePercent >= 70
                    ? "bg-amber-500"
                    : "bg-[#1e7880]"
              }`}
              style={{ width: `${subscription.usagePercent}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
