import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { Loader2 } from "lucide-react";
import { listEnabledModuleIds, resolveCampaignModules, type Campaign, type ModuleId } from "@shared/campaignSchema";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { campaignApi } from "@/lib/campaignApi";
import { EventPanelShell } from "@/components/panel/EventPanelShell";
import { ModulesBottomSheet } from "@/components/panel/ModulesBottomSheet";
import { ModuleDisabledEmptyState } from "@/components/panel/ModuleDisabledEmptyState";
import { PanelOverviewTab } from "@/components/panel/PanelOverviewTab";
import { PanelParticipantsTab } from "@/components/panel/PanelParticipantsTab";
import { BadgesStudioTab } from "@/components/panel/BadgesStudioTab";
import { BuffetPanelTab } from "@/components/panel/BuffetPanelTab";
import { RaffleLuckyTab } from "@/components/panel/RaffleLuckyTab";
import { SchedulePanelTab } from "@/components/panel/SchedulePanelTab";
import { CeremonialPanelTab } from "@/components/panel/CeremonialPanelTab";
import { CertificatesPanelTab } from "@/components/panel/CertificatesPanelTab";
import { ReportsPanelTab } from "@/components/panel/ReportsPanelTab";
import { TAB_REQUIRED_MODULE, getVisiblePanelTabs, isPanelTabAllowed, type PanelTabId } from "@/components/panel/panelNavigation";

const VALID_TABS = new Set<PanelTabId>([
  "overview", "participants", "cracha", "buffet", "programacao", "sorteio", "cerimonial", "certificados", "reports",
]);

function resolveInitialTab(rawTab?: string): PanelTabId {
  if (rawTab && VALID_TABS.has(rawTab as PanelTabId)) return rawTab as PanelTabId;
  return "overview";
}

function PanelTabContent({
  tab, campaign, canEdit, onCampaignUpdated, onSelectTab, onNavigate, onEnableModule,
}: {
  tab: PanelTabId; campaign: Campaign; canEdit: boolean; onCampaignUpdated: (c: Campaign) => void;
  onSelectTab: (t: PanelTabId) => void; onNavigate: (p: string) => void; onEnableModule: (id: ModuleId) => void;
}) {
  const modules = resolveCampaignModules(campaign);
  if (!isPanelTabAllowed(tab, modules)) {
    return <ModuleDisabledEmptyState moduleId={TAB_REQUIRED_MODULE[tab]!} canManage={canEdit} onEnable={onEnableModule} onBack={() => onSelectTab("overview")} />;
  }
  if (tab === "overview") return <PanelOverviewTab campaign={campaign} onSelectTab={onSelectTab} onNavigate={onNavigate} />;
  if (tab === "participants") return <PanelParticipantsTab campaign={campaign} canEdit={canEdit} onCampaignUpdated={onCampaignUpdated} />;
  if (tab === "cracha") return <BadgesStudioTab campaign={campaign} canEdit={canEdit} onCampaignUpdated={onCampaignUpdated} />;
  if (tab === "buffet") return <BuffetPanelTab campaign={campaign} canEdit={canEdit} onCampaignUpdated={onCampaignUpdated} onOpenScanner={() => onNavigate(`/evento/${campaign.slug}/buffet-scanner`)} />;
  if (tab === "programacao") return <SchedulePanelTab campaign={campaign} canEdit={canEdit} onCampaignUpdated={onCampaignUpdated} />;
  if (tab === "cerimonial") return <CeremonialPanelTab campaign={campaign} canEdit={canEdit} onCampaignUpdated={onCampaignUpdated} />;
  if (tab === "certificados") return <CertificatesPanelTab campaign={campaign} canEdit={canEdit} onCampaignUpdated={onCampaignUpdated} />;
  if (tab === "sorteio") return <RaffleLuckyTab campaign={campaign} canEdit={canEdit} onCampaignUpdated={onCampaignUpdated} onOpenStage={() => onNavigate(`/evento/${campaign.slug}`)} />;
  return <ReportsPanelTab slug={campaign.slug} />;
}

export default function EventPanelPage() {
  const params = useParams<{ slug: string; tab?: string }>();
  const slug = params.slug || "dsti-2026";
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const canEdit = user?.role === "ADMIN" || user?.role === "OPERADOR";

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [savingId, setSavingId] = useState<ModuleId | null>(null);
  const activeTab = resolveInitialTab(params.tab);

  useEffect(() => {
    setLoading(true);
    campaignApi.getCampaign(slug)
      .then((res) => setCampaign(res.campaign))
      .catch(() => setCampaign(null))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleToggleModule = async (moduleId: ModuleId, forceEnabled?: boolean) => {
    if (!campaign || !canEdit) return;
    const current = resolveCampaignModules(campaign);
    const nextEnabled = forceEnabled ?? !current[moduleId].enabled;
    setSavingId(moduleId);
    try {
      const res = await campaignApi.patchCampaign(slug, { modules: { [moduleId]: { enabled: nextEnabled } } });
      setCampaign(res.campaign);
      toast({ title: nextEnabled ? "Módulo ativado" : "Módulo desligado", description: moduleId });
    } catch (err) {
      toast({ title: "Erro ao atualizar módulo", description: err instanceof Error ? err.message : "Falha.", variant: "destructive" });
    } finally {
      setSavingId(null);
    }
  };

  if (loading) return <div className="min-h-[100dvh] flex items-center justify-center bg-[#F4F3EE]"><Loader2 className="w-6 h-6 animate-spin text-[#0D6E6E]" /></div>;
  if (!campaign) return <div className="min-h-[100dvh] flex items-center justify-center bg-[#F4F3EE] p-4 text-sm font-bold">Evento não encontrado.</div>;

  const modules = resolveCampaignModules(campaign);
  const navItems = getVisiblePanelTabs(modules);
  const selectTab = (tab: PanelTabId) => setLocation(tab === "overview" ? `/evento/${slug}/painel` : `/evento/${slug}/painel/${tab}`);

  return (
    <>
      <EventPanelShell title={campaign.name} activeModuleCount={listEnabledModuleIds(modules).length} primaryColor={campaign.theme.palette.primary || "#0D6E6E"} navItems={navItems} activeTab={activeTab} onSelectTab={selectTab} onOpenModules={() => setSheetOpen(true)} onOpenStudio={() => setLocation(`/evento/${slug}/estudio`)} onBack={() => setLocation("/")}>
        <PanelTabContent tab={activeTab} campaign={campaign} canEdit={canEdit} onCampaignUpdated={setCampaign} onSelectTab={selectTab} onNavigate={setLocation} onEnableModule={(id) => void handleToggleModule(id, true)} />
      </EventPanelShell>
      <ModulesBottomSheet open={sheetOpen} modules={modules} canEdit={canEdit} savingId={savingId} onToggle={(id) => void handleToggleModule(id)} onClose={() => setSheetOpen(false)} />
    </>
  );
}
