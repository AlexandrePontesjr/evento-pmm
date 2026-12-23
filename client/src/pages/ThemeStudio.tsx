import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { Loader2 } from "lucide-react";
import PrizeStudioTab from "@/components/PrizeStudioTab";
import { useElevenLabsVoices } from "@/hooks/useElevenLabsVoices";
import { resolveAvatarLineup } from "@/lib/avatarCatalog";
import LoginPage from "@/pages/LoginPage";
import { useThemeStudioState, type StudioTab } from "./theme-studio/useThemeStudioState";
import { ThemeStudioHeader, ThemeStudioMobileSaveBar } from "./theme-studio/ThemeStudioHeader";
import { ThemeStudioMobileTabs, ThemeStudioSidebar } from "./theme-studio/ThemeStudioRail";
import { ThemeStudioLivePreview, type PreviewMode } from "./theme-studio/ThemeStudioLivePreview";
import { ThemeIdentitySection, ThemeStageSection } from "./theme-studio/ThemeVisualTab";
import { ThemeParticipantsTab } from "./theme-studio/ThemeParticipantsTab";
import { ThemeVoiceSecurityTab } from "./theme-studio/ThemeVoiceSecurityTab";

function renderParticipantsPanel(
  slug: string,
  state: ReturnType<typeof useThemeStudioState>,
  onNavigate: (path: string) => void
) {
  const { campaign, participantActions } = state;
  if (!campaign) return null;
  return (
    <ThemeParticipantsTab
      slug={slug} participants={campaign.participants} onCampaignUpdated={state.syncFromCampaign}
      rawPaste={participantActions.rawPaste} setRawPaste={participantActions.setRawPaste}
      onLoadCsvFile={participantActions.handleLoadParticipantFile}
      onImportPasted={(replaceAll) => void participantActions.handleImportPasted(replaceAll)}
      manualName={participantActions.manualName} setManualName={participantActions.setManualName}
      manualSetor={participantActions.manualSetor} setManualSetor={participantActions.setManualSetor}
      manualPronuncia={participantActions.manualPronuncia} setManualPronuncia={participantActions.setManualPronuncia}
      manualPeso={participantActions.manualPeso} setManualPeso={participantActions.setManualPeso}
      onAddManual={() => void participantActions.handleAddManualParticipant()}
      onRemove={(num) => void participantActions.handleRemoveParticipant(num)}
      onOpenControl={() => onNavigate(`/evento/${slug}/participantes`)}
    />
  );
}

function ThemeStudioActivePanel({
  tab, slug, state, onNavigate, onFocusPreview,
}: {
  tab: StudioTab;
  slug: string;
  state: ReturnType<typeof useThemeStudioState>;
  onNavigate: (path: string) => void;
  onFocusPreview: (mode: PreviewMode) => void;
}) {
  const { voices, subscription, isFetching, refetchAll } = useElevenLabsVoices(tab === "voice");
  const { campaign, draftTheme, security } = state;
  if (!campaign || !draftTheme) return null;

  if (tab === "identity") {
    return (
      <ThemeIdentitySection
        campaignName={state.campaignName} setCampaignName={state.setCampaignName} draftTheme={draftTheme} setDraftTheme={state.setDraftTheme}
        onLogoUpload={security.handleLogoUpload} tplName={security.tplName} setTplName={security.setTplName}
        tplDesc={security.tplDesc} setTplDesc={security.setTplDesc} tplTags={security.tplTags} setTplTags={security.setTplTags}
        isPromoting={security.isPromoting} onPromoteTemplate={() => void security.handlePromoteTemplate()}
      />
    );
  }
  if (tab === "stage") {
    return (
      <ThemeStageSection
        draftTheme={draftTheme}
        setDraftTheme={state.setDraftTheme}
        customAvatars={state.customAvatars}
        templates={state.templates}
        onManageAvatars={() => onNavigate("/avatares")}
      />
    );
  }
  if (tab === "prizes") return <PrizeStudioTab slug={slug} campaign={campaign} pin="" onCampaignUpdated={state.syncFromCampaign} />;
  if (tab === "participants") return renderParticipantsPanel(slug, state, onNavigate);
  return (
    <ThemeVoiceSecurityTab
      draftTheme={draftTheme} setDraftTheme={state.setDraftTheme} elevenLabsVoices={voices}
      elevenLabsSubscription={subscription} isFetchingVoices={isFetching} refetchVoices={() => void refetchAll()}
      checkinMode={state.checkinMode} setCheckinMode={state.setCheckinMode} requireCheckin={state.requireCheckin} setRequireCheckin={state.setRequireCheckin}
      allowRepeat={state.allowRepeat} setAllowRepeat={state.setAllowRepeat} onFocusPreview={onFocusPreview}
    />
  );
}

function ThemeStudioWorkspace({
  slug, tab, previewMode, setPreviewMode, state, avatarsCount, onSelectTab, onNavigate,
}: {
  slug: string;
  tab: StudioTab;
  previewMode: PreviewMode;
  setPreviewMode: (mode: PreviewMode) => void;
  state: ReturnType<typeof useThemeStudioState>;
  avatarsCount: number;
  onSelectTab: (next: StudioTab) => void;
  onNavigate: (path: string) => void;
}) {
  const { campaign, draftTheme } = state;
  if (!campaign || !draftTheme) return null;
  const checkedInCount = campaign.participants.filter((p) => p.checkedIn).length;
  return (
    <div className="flex-1 flex flex-col lg:grid lg:grid-cols-[240px_1fr]">
      <ThemeStudioSidebar
        tab={tab} slug={slug} prizesCount={campaign.prizes.length} participantsCount={campaign.participants.length}
        avatarsCount={avatarsCount} onSelectTab={onSelectTab} onNavigate={onNavigate}
      />
      <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 pt-4 pb-28 sm:pb-12">
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
          <div className="min-w-0">
            <ThemeStudioActivePanel tab={tab} slug={slug} state={state} onNavigate={onNavigate} onFocusPreview={setPreviewMode} />
          </div>
          <ThemeStudioLivePreview
            previewMode={previewMode} onChangePreviewMode={setPreviewMode} campaignName={state.campaignName}
            draftTheme={draftTheme} prizesCount={campaign.prizes.length} participantsCount={campaign.participants.length}
            checkedInCount={checkedInCount} checkinMode={state.checkinMode} requireCheckin={state.requireCheckin} allowRepeat={state.allowRepeat}
          />
        </div>
      </main>
    </div>
  );
}

export default function ThemeStudio() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<StudioTab>("identity");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("stage");
  const state = useThemeStudioState(slug);
  const { campaign, draftTheme, security } = state;

  if (state.authLoading || state.loading || !campaign || !draftTheme) {
    return (
      <div className="min-h-[100dvh] bg-[#F4F3EE] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#0D6E6E]" />
      </div>
    );
  }
  if (!state.authenticated) return <LoginPage />;

  const avatarsCount = draftTheme.stage.avatarMode === "none" ? 0 : resolveAvatarLineup(draftTheme.stage, state.customAvatars).length;
  const handleSelectTab = (next: StudioTab) => {
    setTab(next);
    if (next === "identity" || next === "stage") setPreviewMode("stage");
    else if (next === "voice") setPreviewMode("voice");
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F4F3EE] text-[#0F2933] font-sans">
      <ThemeStudioHeader slug={slug} campaignSlug={campaign.slug} campaignName={state.campaignName} saving={security.saving} onNavigate={setLocation} onLogout={() => void state.logout()} onSave={() => void security.handleSaveThemeAndSettings()} />
      <ThemeStudioMobileTabs tab={tab} prizesCount={campaign.prizes.length} participantsCount={campaign.participants.length} onSelectTab={handleSelectTab} />
      <ThemeStudioWorkspace slug={slug} tab={tab} previewMode={previewMode} setPreviewMode={setPreviewMode} state={state} avatarsCount={avatarsCount} onSelectTab={handleSelectTab} onNavigate={setLocation} />
      <ThemeStudioMobileSaveBar saving={security.saving} onGoToStage={() => setLocation(`/evento/${slug}`)} onSave={() => void security.handleSaveThemeAndSettings()} />
    </div>
  );
}
