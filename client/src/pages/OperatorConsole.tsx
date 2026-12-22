import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "wouter";
import QuickAddPrizeModal, { type QuickPrizeDraft } from "@/components/QuickAddPrizeModal";
import { campaignApi, type PublicCampaign } from "@/lib/campaignApi";
import { useAuth } from "@/contexts/AuthContext";
import LoginPage from "@/pages/LoginPage";
import { useCampaignSocket } from "@/hooks/use-campaign-socket";
import { getEligibleParticipants, getPrizeAwardedCount } from "@shared/campaignSchema";
import { useToast } from "@/hooks/use-toast";
import {
  ConfirmAbsentModal,
  LastWinnerCard,
  OperatorHeader,
  OperatorHeroCard,
  OperatorMetricsBar,
  OperatorPrizesTab,
  OperatorStageTab,
  OperatorStatusFooter,
  OperatorVoiceTab,
  type PrizeSectionGroup,
} from "./operator-console/OperatorConsoleSections";

function buildGroupedPrizes(campaign: PublicCampaign) {
  const orderedGroups = [...(campaign.prizeGroups ?? [])].sort((a, b) => a.order - b.order);
  const groupIdSet = new Set(orderedGroups.map((g) => g.id));
  const groupedPrizes: PrizeSectionGroup[] = [];
  for (const g of orderedGroups) {
    const items = campaign.prizes.filter((p) => p.groupId === g.id);
    if (items.length > 0) groupedPrizes.push({ key: g.id, group: g, prizes: items });
  }
  const ungrouped = campaign.prizes.filter((p) => !p.groupId || !groupIdSet.has(p.groupId));
  if (ungrouped.length > 0) groupedPrizes.push({ key: "__ungrouped__", group: null, prizes: ungrouped });
  return { orderedGroups, groupedPrizes };
}

function OperatorEmptyState({ message, onBack }: { message: string; onBack: () => void }) {
  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#eef3f5] text-slate-900 flex flex-col items-center justify-center gap-4 p-6">
      <div className="w-full max-w-sm rounded-3xl bg-white border border-[#dbe4e8] p-6 text-center shadow-sm space-y-4">
        <p className="font-extrabold text-slate-900">{message}</p>
        <button type="button" onClick={onBack} className="w-full rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white px-5 py-2.5 min-h-[44px] text-sm font-extrabold transition">
          Voltar ao Hub
        </button>
      </div>
    </div>
  );
}

export default function OperatorConsole() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { loading: authLoading, authenticated, hasRole, logout } = useAuth();
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [customMsg, setCustomMsg] = useState("");
  const [isBusyAction, setIsBusyAction] = useState(false);
  const [prizeGroupFilter, setPrizeGroupFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<"prizes" | "stage" | "voice">("prizes");
  const [confirmAbsentOpen, setConfirmAbsentOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [isAddingPrize, setIsAddingPrize] = useState(false);
  const [recentLogs, setRecentLogs] = useState<Array<{ time: string; text: string }>>([]);
  const tabsRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    campaignApi.getCampaign(slug)
      .then((res) => { if (active) setCampaign(res.campaign); })
      .catch((err) => {
        if (active) toast({ title: "Erro ao abrir controle", description: err instanceof Error ? err.message : "Campanha não encontrada.", variant: "destructive" });
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  const canOperate = authenticated && hasRole("ADMIN", "OPERADOR");
  const { status, runtime, sendCommand } = useCampaignSocket({
    slug, role: "operator", enabled: Boolean(campaign && canOperate),
    onCampaignSync: (synced) => setCampaign(synced),
    onDrawExecuted: (_draw, synced) => setCampaign(synced),
    onCheckinAdded: (payload) => toast({ title: "Novo check-in!", description: `#${payload.participantNumero} ${payload.participantNome} (${payload.checkedInCount} presentes)` }),
  });

  if (authLoading || loading) {
    return <div className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#eef3f5] text-slate-900 flex items-center justify-center p-6 font-bold">Conectando ao controle...</div>;
  }
  if (!authenticated) return <LoginPage />;
  if (!canOperate) return <OperatorEmptyState message="Acesso restrito a ADMIN e OPERADOR." onBack={() => setLocation("/")} />;
  if (!campaign) return <OperatorEmptyState message="Evento não encontrado." onBack={() => setLocation("/")} />;

  const activePrizeId = runtime.activePrizeId ?? campaign.activePrizeId;
  const activePrize = campaign.prizes.find((p) => p.id === activePrizeId) ?? campaign.prizes.find((p) => getPrizeAwardedCount(p.id, campaign.draws) < p.quantity) ?? null;
  const activePrizeAwarded = activePrize ? getPrizeAwardedCount(activePrize.id, campaign.draws) : 0;
  const activePrizeExhausted = activePrize ? activePrizeAwarded >= activePrize.quantity : false;
  const showPrizeDisplay = runtime.showPrizeDisplay ?? campaign.showPrizeDisplay ?? true;
  const showStageControls = runtime.showStageControls ?? campaign.showStageControls ?? true;
  const eligible = getEligibleParticipants(campaign, activePrize);
  const confirmedDraws = campaign.draws.filter((d) => d.status === "confirmed");
  const lastConfirmed = confirmedDraws[confirmedDraws.length - 1] ?? null;
  const checkedInCount = campaign.participants.filter((p) => p.checkedIn).length;
  const stageBusy = runtime.stagePhase === "spinning" || runtime.stagePhase === "opening";
  const { orderedGroups, groupedPrizes } = buildGroupedPrizes(campaign);
  const visiblePrizeSections = prizeGroupFilter === "all" ? groupedPrizes : groupedPrizes.filter((s) => s.key === prizeGroupFilter);
  const activeGroup = activePrize ? orderedGroups.find((g) => g.id === activePrize.groupId) ?? null : null;
  const totalPrizesAwarded = campaign.prizes.reduce((sum, p) => sum + getPrizeAwardedCount(p.id, campaign.draws), 0);
  const totalPrizesQty = campaign.prizes.reduce((sum, p) => sum + p.quantity, 0);
  const drawDisabled = stageBusy || isBusyAction || eligible.length === 0 || runtime.connectedStages === 0 || activePrizeExhausted;

  const handleStartDraw = async () => {
    if (stageBusy || isBusyAction) return;
    setIsBusyAction(true);
    try {
      const res = await campaignApi.executeDraw(slug, activePrize?.id);
      setCampaign(res.campaign);
    } catch (err) {
      toast({ title: "Não foi possível sortear", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    } finally { setIsBusyAction(false); }
  };

  const handleAbsentRedraw = async () => {
    if (!lastConfirmed || isBusyAction) return;
    setIsBusyAction(true);
    try {
      await campaignApi.markDrawAbsent(slug, lastConfirmed.id);
      sendCommand({ action: "MARK_ABSENT_REDRAW", drawId: lastConfirmed.id });
      toast({ title: "Ausência registrada!", description: `${lastConfirmed.participantNome} marcado ausente. Pronto para re-sortear.` });
      setConfirmAbsentOpen(false);
    } catch (err) {
      toast({ title: "Erro ao marcar ausente", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    } finally { setIsBusyAction(false); }
  };

  const handleQuickAddPrize = async (draft: QuickPrizeDraft): Promise<boolean> => {
    setIsAddingPrize(true);
    try {
      const res = await campaignApi.addPrize(slug, { title: draft.title, quantity: draft.quantity, tier: draft.tier, sponsorName: draft.sponsorName, setAsActive: draft.setAsActive });
      setCampaign(res.campaign);
      toast({ title: "Brinde adicionado!", description: draft.title });
      return true;
    } catch (err) {
      toast({ title: "Erro ao adicionar brinde", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
      return false;
    } finally { setIsAddingPrize(false); }
  };

  const recordAnnouncement = (kind: "opening" | "closing" | "custom", text?: string) => {
    sendCommand(kind === "custom" ? { action: "PLAY_MESSAGE", kind, text } : { action: "PLAY_MESSAGE", kind });
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const label = kind === "opening" ? "Fala de Abertura enviada ao telão" : kind === "closing" ? "Fala de Encerramento enviada ao telão" : text ?? "";
    if (label) setRecentLogs((prev) => [{ time: hhmm, text: label }, ...prev].slice(0, 4));
    if (!runtime.isVoiceEnabled) toast({ title: "Voz mutada", description: "Ative a voz na aba Telão & Voz para reproduzir áudio no telão." });
  };

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#eef3f5] text-slate-900 pb-24 safe-bottom">
      <OperatorHeader slug={slug} campaignName={campaign.name} status={status} connectedStages={runtime.connectedStages} onBack={() => setLocation(`/evento/${slug}`)} onLogout={() => void logout()} />
      <main className="max-w-[720px] mx-auto px-3.5 pt-3.5 space-y-3">
        <OperatorMetricsBar eligibleCount={eligible.length} checkedInCount={checkedInCount} confirmedCount={confirmedDraws.length} />
        <OperatorHeroCard
          showPrizeDisplay={showPrizeDisplay} activePrize={activePrize} activeGroup={activeGroup} activePrizeAwarded={activePrizeAwarded}
          prizesCount={campaign.prizes.length} stageBusy={stageBusy} isBusyAction={isBusyAction} drawDisabled={drawDisabled}
          connectedStages={runtime.connectedStages} activePrizeExhausted={activePrizeExhausted} eligibleCount={eligible.length}
          onSwitchPrize={() => { setActiveTab("prizes"); tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }}
          onQuickAdd={() => setQuickAddOpen(true)} onDraw={() => void handleStartDraw()}
        />
        {lastConfirmed && (
          <LastWinnerCard lastConfirmed={lastConfirmed} showPrizeDisplay={showPrizeDisplay} disabled={isBusyAction || stageBusy} onMarkAbsent={() => setConfirmAbsentOpen(true)} />
        )}
        <section ref={tabsRef} className="rounded-[18px] bg-white border border-[#dbe4e8] shadow-sm overflow-hidden">
          <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#eef3f5] border-b border-[#dbe4e8]" role="tablist">
            {(["prizes", "stage", "voice"] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={activeTab === t} onClick={() => setActiveTab(t)} className={`min-h-[44px] rounded-xl text-xs font-extrabold transition ${activeTab === t ? "bg-white text-[#155c63] shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
                {t === "prizes" ? "Prêmios" : t === "stage" ? "Telão & Voz" : "Locução"}
              </button>
            ))}
          </div>
          {activeTab === "prizes" && (
            <OperatorPrizesTab
              campaign={campaign} activePrize={activePrize} showPrizeDisplay={showPrizeDisplay}
              orderedGroups={orderedGroups} groupedPrizes={groupedPrizes} visiblePrizeSections={visiblePrizeSections}
              prizeGroupFilter={prizeGroupFilter} setPrizeGroupFilter={setPrizeGroupFilter}
              totalPrizesAwarded={totalPrizesAwarded} totalPrizesQty={totalPrizesQty}
              onQuickAdd={() => setQuickAddOpen(true)} sendCommand={sendCommand}
            />
          )}
          {activeTab === "stage" && <OperatorStageTab runtime={runtime} showPrizeDisplay={showPrizeDisplay} showStageControls={showStageControls} sendCommand={sendCommand} />}
          {activeTab === "voice" && <OperatorVoiceTab customMsg={customMsg} setCustomMsg={setCustomMsg} recentLogs={recentLogs} onAnnounce={recordAnnouncement} />}
        </section>
      </main>
      <OperatorStatusFooter campaignName={campaign.name} showQrOverlay={runtime.showQrOverlay} isVoiceEnabled={runtime.isVoiceEnabled} showPrizeDisplay={showPrizeDisplay} showStageControls={showStageControls} />
      {confirmAbsentOpen && lastConfirmed && (
        <ConfirmAbsentModal lastConfirmed={lastConfirmed} isBusyAction={isBusyAction} onCancel={() => setConfirmAbsentOpen(false)} onConfirm={() => void handleAbsentRedraw()} />
      )}
      <QuickAddPrizeModal open={quickAddOpen} onOpenChange={setQuickAddOpen} isSubmitting={isAddingPrize} showPrizeDisplay={showPrizeDisplay} onSubmit={handleQuickAddPrize} />
    </div>
  );
}
