import { useState } from "react";
import { useLocation, useParams, useSearch } from "wouter";
import Header from "@/components/Header";
import CampaignBackdrop from "@/components/CampaignBackdrop";
import LotteryAnimation from "@/components/LotteryAnimation";
import ReportView from "@/components/ReportView";
import Botelinho3D from "@/components/Botelinho3D";
import QrCheckinOverlay from "@/components/QrCheckinOverlay";
import QuickAddPrizeModal from "@/components/QuickAddPrizeModal";
import { CampaignThemeProvider } from "@/contexts/CampaignContext";
import { useHomeCampaignSync } from "./home/useHomeCampaignSync";
import { useHomeDrawActions } from "./home/useHomeDrawActions";
import { HomeClearConfirmModal, HomeManageDrawer, HomeTransparencyModal } from "./home/HomeModalsAndDrawers";
import { HomeOfficialFooter, HomeUploadView } from "./home/HomeStageViews";

function HomeMainStage({
  slug, kioskMode, sync, actions,
}: {
  slug: string;
  kioskMode: boolean;
  sync: ReturnType<typeof useHomeCampaignSync>;
  actions: ReturnType<typeof useHomeDrawActions>;
}) {
  return (
    <main className="pointer-events-none [&>*]:pointer-events-auto relative z-10 flex-1 w-full flex flex-col justify-start sm:justify-center max-w-[1160px] 2xl:max-w-[1520px] qhd:max-w-[1920px] uhd:max-w-[2600px] mx-auto px-3 sm:px-6 2xl:px-10 qhd:px-14 uhd:px-20 py-2.5 sm:py-4 qhd:py-8 uhd:py-12">
      {sync.viewState === "upload" && (
        <HomeUploadView theme={sync.theme} onParticipantsLoaded={(p) => void actions.handleParticipantsLoaded(p)} onStartManual={actions.handleStartManual} onOpenQrOverlay={() => sync.setShowQrOverlay(true)} />
      )}
      {sync.viewState === "lottery" && (
        <LotteryAnimation
          key="live"
          participants={sync.participants} eligibleParticipants={sync.eligibleParticipants} drawnNumbers={sync.drawnNumbers}
          activePrize={sync.activePrize} activePrizeAwardedCount={sync.activePrizeAwardedCount} showPrizeDisplay={sync.showPrizeDisplay} theme={sync.theme} lastDraw={sync.confirmedDraws[sync.confirmedDraws.length - 1] ?? null}
          remoteDraw={sync.remoteDraw} onRemoteDrawConsumed={sync.consumeRemoteDraw} kioskMode={kioskMode} onExecuteServerDraw={actions.handleExecuteServerDraw}
          onDrawStart={actions.handleDrawStart} onWinnerSelected={actions.handleWinnerSelected} onDrawingChange={actions.handleDrawingChange}
          onPhaseChange={actions.handlePhaseChange} onMarkAbsent={actions.handleMarkAbsent}
        />
      )}
      {sync.viewState === "report" && (
        <ReportView campaignSlug={slug} campaignName={sync.campaign?.name} theme={sync.theme} winners={sync.winners} participants={sync.participants} draws={sync.campaign?.draws ?? []} onBack={actions.handleBackToLottery} onNewLottery={actions.handleRequestClear} />
      )}
    </main>
  );
}

function HomeOverlays(props: {
  slug: string; sync: ReturnType<typeof useHomeCampaignSync>; actions: ReturnType<typeof useHomeDrawActions>;
  isManageOpen: boolean; setIsManageOpen: (v: boolean) => void; manageTab: "participants" | "winners"; setManageTab: (t: "participants" | "winners") => void;
  isQuickAddPrizeOpen: boolean; setIsQuickAddPrizeOpen: (v: boolean) => void; isAddingPrize: boolean; setIsAddingPrize: (v: boolean) => void;
  isClearConfirmOpen: boolean; setIsClearConfirmOpen: (v: boolean) => void; isAboutOpen: boolean; setIsAboutOpen: (v: boolean) => void;
}) {
  const { sync, actions } = props;
  return (
    <>
      <QrCheckinOverlay open={sync.showQrOverlay} slug={props.slug} eventTitle={sync.campaign?.name ?? sync.theme.branding.eventTitle} checkinMode={sync.campaign?.checkinMode ?? "pre_registered"} participantCount={sync.participants.length} checkedInCount={sync.checkedInCount} primaryColor={sync.theme.palette.primary} onClose={() => sync.setShowQrOverlay(false)} />
      <HomeManageDrawer open={props.isManageOpen} onOpenChange={props.setIsManageOpen} manageTab={props.manageTab} setManageTab={props.setManageTab} theme={sync.theme} participants={sync.participants} winners={sync.winners} drawnNumbers={sync.drawnNumbers} isDrawing={sync.isDrawing} onAddParticipant={actions.handleAddParticipant} onRemoveParticipant={actions.handleRemoveParticipant} showPrizeDisplay={sync.showPrizeDisplay} onTogglePrizeDisplay={() => void actions.handleTogglePrizeDisplay()} onOpenQuickAddPrize={() => props.setIsQuickAddPrizeOpen(true)} />
      <QuickAddPrizeModal open={props.isQuickAddPrizeOpen} onOpenChange={props.setIsQuickAddPrizeOpen} isSubmitting={props.isAddingPrize} showPrizeDisplay={sync.showPrizeDisplay} onSubmit={async (draft) => { props.setIsAddingPrize(true); try { return await actions.handleQuickAddPrize(draft); } finally { props.setIsAddingPrize(false); } }} />
      <HomeClearConfirmModal open={props.isClearConfirmOpen} onOpenChange={props.setIsClearConfirmOpen} participantCount={sync.participants.length} winnerCount={sync.winners.length} onConfirmClear={() => void actions.performClearWithBackup()} />
      <HomeTransparencyModal open={props.isAboutOpen} onOpenChange={props.setIsAboutOpen} theme={sync.theme} />
    </>
  );
}

export default function Home() {
  const params = useParams<{ slug?: string }>();
  const searchStr = useSearch();
  const [, setLocation] = useLocation();
  const slug = params.slug || "dsti-2026";
  const kioskMode = new URLSearchParams(searchStr).get("kiosk") === "1";
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [manageTab, setManageTab] = useState<"participants" | "winners">("participants");
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isQuickAddPrizeOpen, setIsQuickAddPrizeOpen] = useState(false);
  const [isAddingPrize, setIsAddingPrize] = useState(false);
  const sync = useHomeCampaignSync(slug, kioskMode);
  const actions = useHomeDrawActions(slug, sync, { setIsClearConfirmOpen, setIsManageOpen });

  if (sync.loadingCampaign) {
    return <div className="min-h-[100dvh] festive-canvas flex items-center justify-center p-6 font-bold">Carregando palco do sorteio...</div>;
  }
  const { theme, avatarConfig, speech } = sync;
  const hideStageControls = kioskMode || !sync.showStageControls;
  return (
    <CampaignThemeProvider campaign={sync.campaign}>
      <div data-ui-style={theme.stage.uiStyle} className="min-h-[100dvh] flex flex-col festive-canvas font-sans font-extrabold relative overflow-x-clip">
        <CampaignBackdrop theme={theme} />
        <Header
          theme={theme} kioskMode={hideStageControls} participantCount={sync.participants.length} checkedInCount={sync.checkedInCount} winnerCount={sync.winners.length}
          isDrawing={sync.isDrawing} isFinished={sync.viewState === "report"} isVoiceEnabled={speech.isVoiceEnabled} isSpeechSupported={speech.isSpeechSupported} onToggleVoice={speech.toggleVoice}
          activeAvatar={avatarConfig.id} activeAvatarName={avatarConfig.displayName} canCycleAvatar={sync.avatarLineup.length > 1} onToggleAvatar={actions.handleToggleAvatar}
          onRequestClear={actions.handleRequestClear} onOpenManage={sync.viewState === "lottery" ? () => setIsManageOpen(true) : undefined} onFinish={sync.viewState === "lottery" && sync.winners.length > 0 ? actions.handleFinish : undefined}
          onOpenAbout={() => setIsAboutOpen(true)} onOpenStudio={() => setLocation(`/evento/${slug}/estudio`)} onOpenOperator={() => setLocation(`/evento/${slug}/controle`)}
          onToggleQrOverlay={() => sync.setShowQrOverlay((v) => !v)} showPrizeDisplay={sync.showPrizeDisplay} onTogglePrizeDisplay={() => void actions.handleTogglePrizeDisplay()} onOpenQuickAddPrize={() => setIsQuickAddPrizeOpen(true)}
          onGoHub={() => setLocation("/")} isUnlocked={sync.stageUnlocked} isMasterUnlocked={sync.isAdmin} onRequestUnlock={() => setLocation("/login")} onLock={() => void sync.logout()}
        />
        <HomeMainStage slug={slug} kioskMode={hideStageControls} sync={sync} actions={actions} />
        <HomeOverlays slug={slug} sync={sync} actions={actions} isManageOpen={isManageOpen} setIsManageOpen={setIsManageOpen} manageTab={manageTab} setManageTab={setManageTab} isQuickAddPrizeOpen={isQuickAddPrizeOpen} setIsQuickAddPrizeOpen={setIsQuickAddPrizeOpen} isAddingPrize={isAddingPrize} setIsAddingPrize={setIsAddingPrize} isClearConfirmOpen={isClearConfirmOpen} setIsClearConfirmOpen={setIsClearConfirmOpen} isAboutOpen={isAboutOpen} setIsAboutOpen={setIsAboutOpen} />
        <HomeOfficialFooter theme={theme} />
        {theme.stage.avatarMode !== "none" && sync.avatarLineup.length > 0 && (
          <Botelinho3D avatarId={avatarConfig.id} modelPath={avatarConfig.modelPath} messageButtonTitle={avatarConfig.messageTooltip} isClapping={sync.isBotelinhoClapping} isSpeaking={speech.isSpeaking} messageSpeechState={speech.messageSpeechState} activeMessageId={speech.activeMessageId === "campaign_custom" ? "christmas" : speech.activeMessageId} onToggleChristmasMessage={speech.toggleChristmasMessage} onToggleSecretMessage={speech.toggleSecretMessage} isSpeechSupported={speech.isSpeechSupported} />
        )}
      </div>
    </CampaignThemeProvider>
  );
}
