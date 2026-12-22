import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Layers, Plus } from "lucide-react";
import {
  LEGACY_DEFAULT_MODULES,
  MODULE_CATALOG,
  type CampaignSummary,
  type CampaignTemplate,
  type EventPresetId,
} from "@shared/campaignSchema";
import { useToast } from "@/hooks/use-toast";
import { campaignApi } from "@/lib/campaignApi";
import HubLayout from "@/components/HubLayout";
import { HubKpiStrip } from "@/components/hub/HubKpiStrip";
import { HubFilterBar, type HubStatusFilter } from "@/components/hub/HubFilterBar";
import { HubEventCard } from "@/components/hub/HubEventCard";
import { CreateEventWizard } from "@/components/hub/wizard/CreateEventWizard";

function matchesHubFilter(cmp: CampaignSummary, query: string, status: HubStatusFilter): boolean {
  if (status !== "all" && cmp.status !== status) return false;
  const term = query.trim().toLowerCase();
  if (!term) return true;
  const mods = (cmp.activeModules ?? LEGACY_DEFAULT_MODULES).join(" ");
  const haystack = `${cmp.name} ${cmp.slug} ${cmp.description ?? ""} ${cmp.eventLocation ?? ""} ${mods}`.toLowerCase();
  return haystack.includes(term);
}

function HubTemplatesSection({
  templates,
  onUseTemplate,
}: {
  templates: CampaignTemplate[];
  onUseTemplate: (tpl: CampaignTemplate) => void;
}) {
  if (templates.length === 0) return null;
  return (
    <section className="space-y-3 pt-2">
      <div className="flex items-center gap-2">
        <Layers className="w-4 h-4 text-[#0D6E6E]" />
        <h2 className="text-base sm:text-lg font-bold text-[#0F2933]">
          Templates Visuais ({templates.length})
        </h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {templates.map((tpl) => (
          <div key={tpl.id} className="rounded-2xl bg-white border border-[#DFDDD3] p-4 shadow-sm flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                {[tpl.theme.palette.primary, tpl.theme.palette.secondary, tpl.theme.palette.accent].map((hex, i) => (
                  <span key={i} className="w-3.5 h-3.5 rounded-full border border-white shadow-sm" style={{ background: hex }} />
                ))}
                <span className="text-[10px] font-semibold uppercase text-[#71858E] ml-auto bg-[#F4F3EE] px-2 py-0.5 rounded-md">
                  {tpl.theme.stage.uiStyle}
                </span>
              </div>
              <h3 className="font-bold text-sm text-[#0F2933]">{tpl.name}</h3>
              <p className="text-xs text-[#4E636C] line-clamp-2">{tpl.description}</p>
            </div>
            <button
              type="button"
              onClick={() => onUseTemplate(tpl)}
              className="min-h-[44px] rounded-xl border border-[#C6C2B5] bg-[#F4F3EE] hover:bg-[#EAE8E0] text-xs font-bold text-[#0F2933]"
            >
              Usar no Wizard
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function HubLoadingGrid() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-2xl bg-white border border-[#DFDDD3] overflow-hidden animate-pulse">
          <div className="h-20 bg-[#EAE8E0]" />
          <div className="p-4 space-y-3">
            <div className="h-4 w-2/3 bg-[#EAE8E0] rounded" />
            <div className="h-3 w-full bg-[#F4F3EE] rounded" />
            <div className="h-10 w-full bg-[#EAE8E0] rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

function HubMainView({
  campaigns,
  templates,
  isLoading,
  query,
  setQuery,
  statusFilter,
  setStatusFilter,
  onNavigate,
  onDelete,
  onOpenWizard,
}: {
  campaigns: CampaignSummary[];
  templates: CampaignTemplate[];
  isLoading: boolean;
  query: string;
  setQuery: (v: string) => void;
  statusFilter: HubStatusFilter;
  setStatusFilter: (v: HubStatusFilter) => void;
  onNavigate: (path: string) => void;
  onDelete: (cmp: CampaignSummary) => void;
  onOpenWizard: (presetId?: EventPresetId) => void;
}) {
  const counts = useMemo(
    () => ({
      all: campaigns.length,
      live: campaigns.filter((c) => c.status === "live").length,
      draft: campaigns.filter((c) => c.status === "draft").length,
      finished: campaigns.filter((c) => c.status === "finished").length,
    }),
    [campaigns]
  );

  const filtered = useMemo(
    () => campaigns.filter((c) => matchesHubFilter(c, query, statusFilter)),
    [campaigns, query, statusFilter]
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="space-y-1.5">
        <span className="inline-block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0D6E6E] bg-[#E3F2F2] px-2.5 py-1 rounded-full">
          Central Modular · PMM
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2933] leading-tight">
          Eventos únicos em poucos toques.
        </h1>
        <p className="text-xs sm:text-sm text-[#4E636C] max-w-2xl leading-relaxed">
          Cada evento ativa só o que precisa: buffet, convidados, crachá, sorteio, programação, certificado ou protocolo.
        </p>
      </header>

      <HubKpiStrip campaigns={campaigns} moduleCount={MODULE_CATALOG.length} />

      <HubFilterBar
        query={query}
        onQueryChange={setQuery}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        counts={counts}
      />

      {isLoading ? (
        <HubLoadingGrid />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#C6C2B5] bg-white p-8 text-center space-y-2">
          <p className="text-sm font-bold text-[#0F2933]">Nenhum evento encontrado.</p>
          <button
            type="button"
            onClick={() => onOpenWizard("confra")}
            className="min-h-[44px] px-4 rounded-xl bg-[#0D6E6E] text-white text-xs font-bold"
          >
            Criar primeiro evento
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((cmp) => (
            <HubEventCard
              key={cmp.id}
              campaign={cmp}
              canDelete={campaigns.length > 1}
              onNavigate={onNavigate}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}

      <HubTemplatesSection templates={templates} onUseTemplate={() => onOpenWizard("confra")} />
    </div>
  );
}

export default function CampaignHub() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [templates, setTemplates] = useState<CampaignTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<HubStatusFilter>("all");
  const [viewMode, setViewMode] = useState<"hub" | "wizard">("hub");
  const [wizardPreset, setWizardPreset] = useState<EventPresetId>("confra");

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [cmpRes, tplRes] = await Promise.all([
        campaignApi.listCampaigns(),
        campaignApi.listTemplates(),
      ]);
      setCampaigns(cmpRes.campaigns);
      setTemplates(tplRes.templates);
    } catch (err) {
      toast({
        title: "Erro ao carregar eventos",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleDelete = async (cmp: CampaignSummary) => {
    if (!window.confirm(`Remover o evento "${cmp.name}"?`)) return;
    try {
      await campaignApi.deleteCampaign(cmp.slug);
      toast({ title: "Evento removido" });
      void loadData();
    } catch (err) {
      toast({
        title: "Não foi possível excluir",
        description: err instanceof Error ? err.message : "Sem permissão.",
        variant: "destructive",
      });
    }
  };

  const openWizard = (presetId: EventPresetId = "confra") => {
    setWizardPreset(presetId);
    setViewMode("wizard");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <HubLayout
      activeTab="events"
      headerActions={
        <button
          type="button"
          onClick={() => openWizard("confra")}
          data-testid="button-new-campaign"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] min-h-[44px] px-3.5 text-xs sm:text-sm font-bold text-white shadow-sm transition active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Criar Evento</span>
        </button>
      }
    >
      {viewMode === "wizard" ? (
        <CreateEventWizard
          initialPresetId={wizardPreset}
          onCancel={() => setViewMode("hub")}
          onCreated={(slug) => setLocation(`/evento/${slug}/painel`)}
        />
      ) : (
        <HubMainView
          campaigns={campaigns}
          templates={templates}
          isLoading={isLoading}
          query={query}
          setQuery={setQuery}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          onNavigate={setLocation}
          onDelete={(cmp) => void handleDelete(cmp)}
          onOpenWizard={openWizard}
        />
      )}
    </HubLayout>
  );
}
