import { useCallback, useEffect, useState } from "react";
import { BookOpen, Box, RefreshCw, ShieldCheck, Volume2 } from "lucide-react";
import {
  getIntegrationsSettings,
  type ElevenLabsStatus,
  type IntegrationsSettingsResponse,
  type TripoStatus,
} from "@/lib/settingsApi";
import HubLayout from "@/components/HubLayout";
import DrawExplanationModal from "@/components/DrawExplanationModal";
import TripoSettingsCard from "@/components/settings/TripoSettingsCard";
import ElevenLabsSettingsCard from "@/components/settings/ElevenLabsSettingsCard";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export default function SettingsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [data, setData] = useState<IntegrationsSettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDrawExplanation, setShowDrawExplanation] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getIntegrationsSettings();
      setData(res);
    } catch (err) {
      toast({
        title: "Erro ao carregar configurações",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleTripoUpdated = (tripo: TripoStatus) => {
    setData((prev) => (prev ? { ...prev, tripo } : prev));
  };

  const handleElevenLabsUpdated = (elevenlabs: ElevenLabsStatus) => {
    setData((prev) => (prev ? { ...prev, elevenlabs } : prev));
  };

  const sections = [
    {
      id: "sec-tripo",
      label: "Tripo 3D",
      icon: Box,
      ready: Boolean(data?.tripo.configured),
    },
    {
      id: "sec-elevenlabs",
      label: "ElevenLabs",
      icon: Volume2,
      ready: Boolean(data?.elevenlabs.ready),
    },
  ];

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <HubLayout activeTab="settings">
      <div className="space-y-5 sm:space-y-6" data-testid="settings-page">
        <div
          data-testid="auth-status-banner"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/80 text-emerald-900 px-4 py-3 flex items-start sm:items-center gap-2.5 text-xs"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
          <span className="leading-relaxed font-medium">
            Sessão autenticada como <strong>{user?.login}</strong> ({user?.role}). Acesso restrito por perfil institucional.
          </span>
        </div>

        <header className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Configurações & Autenticações
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Gerencie chaves da Google Gemini API (Cabine 2D e Avatares 3D), contas da Tripo 3D e contas/autenticação da ElevenLabs sem precisar editar o <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">.env</code> nem reiniciar o servidor.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 self-start md:self-auto w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowDrawExplanation(true)}
              data-testid="button-open-draw-explanation"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1e7880]/30 bg-[#eef9f8] hover:bg-[#e0f3f2] px-4 py-2.5 min-h-[40px] text-xs font-bold text-[#144f55] shadow-sm transition"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              Como funciona o sorteio
            </button>
            <button
              type="button"
              onClick={() => void loadSettings()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 min-h-[40px] text-xs font-semibold text-slate-700 shadow-sm transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Atualizar status
            </button>
          </div>
        </header>

        <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 flex items-start sm:items-center gap-2.5 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
          <span className="leading-relaxed">
            Chaves salvas por esta tela ficam gravadas localmente em{" "}
            <code className="font-mono bg-slate-100 px-1 py-0.5 rounded break-all">
              data/integration-settings.json
            </code>{" "}
            (fora do Git) e são exibidas sempre mascaradas.
          </span>
        </div>

        {/* Mobile Quick-Jump Pills */}
        {data && (
          <nav
            aria-label="Atalhos de integração"
            className="lg:hidden flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-3.5 px-3.5"
          >
            {sections.map(({ id, label, icon: Icon, ready }) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollToSection(id)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-700 shadow-sm whitespace-nowrap shrink-0 transition"
              >
                <Icon className="w-3.5 h-3.5 text-[#1e7880] shrink-0" />
                <span>{label}</span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    ready ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowDrawExplanation(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#1e7880]/30 bg-[#eef9f8] hover:bg-[#e0f3f2] px-3.5 py-2 min-h-[40px] text-xs font-bold text-[#144f55] shadow-sm whitespace-nowrap shrink-0 transition"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1e7880] shrink-0" />
              <span>Como funciona o sorteio</span>
            </button>
          </nav>
        )}

        {loading && !data ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="hidden lg:block lg:col-span-3 rounded-2xl bg-white border border-slate-200 p-4 space-y-2 animate-pulse">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-10 rounded-xl bg-slate-100" />
              ))}
            </div>
            <div className="lg:col-span-9 space-y-5">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 animate-pulse"
                >
                  <div className="h-5 w-48 rounded bg-slate-200" />
                  <div className="h-24 rounded-xl bg-slate-100" />
                </div>
              ))}
            </div>
          </div>
        ) : data ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Desktop Sticky Sidebar TOC */}
            <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20">
              <nav
                aria-label="Seções de configuração"
                className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-2.5 space-y-1"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Integrações
                </div>
                {sections.map(({ id, label, icon: Icon, ready }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => scrollToSection(id)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 text-[#1e7880] shrink-0" />
                      <span className="truncate">{label}</span>
                    </span>
                    <span
                      title={ready ? "Configurado" : "Pendente"}
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        ready ? "bg-emerald-500" : "bg-amber-400"
                      }`}
                    />
                  </button>
                ))}
                <div className="pt-2 mt-2 border-t border-slate-100">
                  <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Transparência
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDrawExplanation(true)}
                    data-testid="sidebar-open-draw-explanation"
                    className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#144f55] bg-[#eef9f8]/70 hover:bg-[#eef9f8] transition"
                  >
                    <BookOpen className="w-4 h-4 text-[#1e7880] shrink-0" />
                    <span className="truncate">Como funciona o sorteio</span>
                  </button>
                </div>
              </nav>
            </aside>

            <div className="lg:col-span-9 space-y-5 min-w-0">
              <div id="sec-tripo" className="scroll-mt-24">
                <TripoSettingsCard status={data.tripo} onUpdated={handleTripoUpdated} />
              </div>
              <div id="sec-elevenlabs" className="scroll-mt-24">
                <ElevenLabsSettingsCard
                  status={data.elevenlabs}
                  models={data.elevenlabsModels}
                  onUpdated={handleElevenLabsUpdated}
                  onRefresh={loadSettings}
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <DrawExplanationModal
        open={showDrawExplanation}
        onOpenChange={setShowDrawExplanation}
      />
    </HubLayout>
  );
}
