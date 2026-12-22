import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Participant } from "@/components/FileUpload";
import { useToast } from "@/hooks/use-toast";
import { useSpeechAnnouncement } from "@/hooks/use-speech-announcement";
import {
  DEFAULT_AVATAR_ID,
  DRAWS_PER_AVATAR,
  getNextLineupAvatarId,
  resolveAvatarLineup,
  resolveStageAvatarConfig,
  resolveStageAvatarFromLineup,
  shouldRotateAvatar,
} from "@/lib/avatarCatalog";
import { campaignApi, type PublicCampaign } from "@/lib/campaignApi";
import { useAuth } from "@/contexts/AuthContext";
import { useCampaignSocket, type OperatorCommand } from "@/hooks/use-campaign-socket";
import { consumeRemoteDraw as clearConsumedRemoteDraw, reconcileRemoteDraw } from "./remoteDrawGuard";
import {
  DEFAULT_DSTI_THEME,
  getEligibleParticipants,
  getPrizeAwardedCount,
  interpolateAnnouncementTemplate,
  type CustomAvatar,
  type DrawRecord,
  type Prize,
  type ThemePack,
} from "@shared/campaignSchema";

export type ViewState = "upload" | "lottery" | "report";

function dispatchStageOperatorCommand(
  cmd: OperatorCommand,
  ctx: {
    campaign: PublicCampaign | null; theme: ThemePack; activePrize: Prize | null; isVoiceEnabled: boolean;
    setShowQrOverlay: React.Dispatch<React.SetStateAction<boolean>>;
    setVoiceEnabled: (v: boolean) => void;
    speakText: (text: string, mode: "message" | "festive") => void;
    toggleChristmasMessage: () => void;
  }
) {
  if (cmd.action === "TOGGLE_QR_OVERLAY") {
    ctx.setShowQrOverlay((prev) => (cmd.visible !== undefined ? cmd.visible : !prev));
  } else if (cmd.action === "TOGGLE_VOICE") {
    ctx.setVoiceEnabled(cmd.enabled !== undefined ? cmd.enabled : !ctx.isVoiceEnabled);
  } else if (cmd.action === "PLAY_MESSAGE") {
    if (cmd.kind === "custom" && cmd.text) ctx.speakText(cmd.text, "message");
    else if (cmd.kind === "closing") ctx.speakText(`Encerramos com chave de ouro o sorteio de ${ctx.campaign?.name || ctx.theme.branding.eventTitle}! Parabéns a todos os ganhadores!`, "message");
    else ctx.toggleChristmasMessage();
  } else if (cmd.action === "MARK_ABSENT_REDRAW") {
    const tpls = ctx.theme.voice.absentTemplates;
    const tpl = tpls[Math.floor(Math.random() * tpls.length)] || "Re-sorteando {{premio}}!";
    ctx.speakText(interpolateAnnouncementTemplate(tpl, { nome: "o sorteado", premio: ctx.activePrize?.title }), "festive");
  }
}

export function useHomeDerivedCampaign(campaign: PublicCampaign | null) {
  const participants: Participant[] = useMemo(() => (campaign?.participants ?? []).map((p) => ({ numero: p.numero, nome: p.nome })), [campaign?.participants]);
  const confirmedDraws = useMemo(() => (campaign?.draws ?? []).filter((d) => d.status === "confirmed"), [campaign?.draws]);
  const winners: Participant[] = useMemo(() => confirmedDraws.map((d) => ({ numero: d.participantNumero, nome: d.participantNome })), [confirmedDraws]);
  const drawnNumbers = useMemo(() => new Set(confirmedDraws.map((d) => d.participantNumero)), [confirmedDraws]);
  const activePrize = useMemo(() => {
    if (!campaign || campaign.prizes.length === 0) return null;
    if (campaign.activePrizeId) {
      const explicit = campaign.prizes.find((p) => p.id === campaign.activePrizeId);
      if (explicit && getPrizeAwardedCount(explicit.id, campaign.draws) < explicit.quantity) return explicit;
    }
    return campaign.prizes.find((p) => getPrizeAwardedCount(p.id, campaign.draws) < p.quantity) ?? null;
  }, [campaign]);
  const activePrizeAwardedCount = useMemo(
    () => (activePrize && campaign ? getPrizeAwardedCount(activePrize.id, campaign.draws) : 0),
    [activePrize, campaign]
  );
  const showPrizeDisplay = campaign?.showPrizeDisplay ?? true;
  const showStageControls = campaign?.showStageControls ?? true;
  const eligibleParticipants: Participant[] = useMemo(() => (!campaign ? [] : getEligibleParticipants(campaign, activePrize).map((p) => ({ numero: p.numero, nome: p.nome }))), [campaign, activePrize]);
  const checkedInCount = useMemo(() => (campaign?.participants ?? []).filter((p) => p.checkedIn).length, [campaign?.participants]);
  return { participants, confirmedDraws, winners, drawnNumbers, activePrize, activePrizeAwardedCount, showPrizeDisplay, showStageControls, eligibleParticipants, checkedInCount };
}

function resolveInitialStageAvatarId(campaign: PublicCampaign): string {
  const pool = campaign.theme.stage.avatarPool;
  if (pool && pool.length > 0) return pool[0];
  if (campaign.theme.stage.avatarMode === "custom") {
    return campaign.activeAvatarId ?? campaign.theme.stage.activeAvatarId ?? DEFAULT_AVATAR_ID;
  }
  return campaign.theme.stage.avatarMode === "secret" ? "secret" : DEFAULT_AVATAR_ID;
}

function useHomeCampaignDataLoader(slug: string, kioskMode: boolean) {
  const { toast } = useToast();
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null);
  const [loadingCampaign, setLoadingCampaign] = useState(true);
  const [viewState, setViewState] = useState<ViewState>("lottery");
  const [activeAvatar, setActiveAvatar] = useState<string>(DEFAULT_AVATAR_ID);
  const [customAvatars, setCustomAvatars] = useState<CustomAvatar[]>([]);

  useEffect(() => {
    let active = true;
    setLoadingCampaign(true);
    campaignApi.getCampaign(slug)
      .then((res) => {
        if (!active) return;
        setCampaign(res.campaign);
        setViewState(res.campaign.participants.length > 0 || kioskMode ? "lottery" : "upload");
        setActiveAvatar(resolveInitialStageAvatarId(res.campaign));
      })
      .catch((err) => {
        if (active) toast({ title: "Erro ao carregar evento", description: err instanceof Error ? err.message : "Campanha não encontrada.", variant: "destructive" });
      })
      .finally(() => { if (active) setLoadingCampaign(false); });
    return () => { active = false; };
  }, [slug, kioskMode]);

  useEffect(() => {
    let active = true;
    campaignApi.listAvatars().then((res) => { if (active) setCustomAvatars(res.avatars); }).catch(() => {});
    return () => { active = false; };
  }, [slug]);

  return { campaign, setCampaign, loadingCampaign, viewState, setViewState, activeAvatar, setActiveAvatar, customAvatars, setCustomAvatars };
}

function useHomeStageRuntimeState(slug: string) {
  const [showQrOverlay, setShowQrOverlay] = useState(false);
  const [remoteDraw, setRemoteDraw] = useState<DrawRecord | null>(null);
  const [drawsWithCurrentAvatar, setDrawsWithCurrentAvatar] = useState(0);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isBotelinhoClapping, setIsBotelinhoClapping] = useState(false);
  useEffect(() => { setRemoteDraw(null); }, [slug]);
  const consumeRemoteDraw = useCallback((drawId: string) => {
    setRemoteDraw((prev) => clearConsumedRemoteDraw(prev, drawId));
  }, []);
  return {
    showQrOverlay, setShowQrOverlay, remoteDraw, setRemoteDraw, consumeRemoteDraw,
    drawsWithCurrentAvatar, setDrawsWithCurrentAvatar, isDrawing, setIsDrawing, isBotelinhoClapping, setIsBotelinhoClapping,
  };
}

function useHomeLineupRotation(params: {
  avatarLineup: ReturnType<typeof resolveAvatarLineup>;
  drawsPerAvatar: number;
  activeAvatar: string;
  setActiveAvatar: React.Dispatch<React.SetStateAction<string>>;
  drawsWithCurrentAvatar: number;
  setDrawsWithCurrentAvatar: React.Dispatch<React.SetStateAction<number>>;
  isBusy: boolean;
}) {
  const { avatarLineup, drawsPerAvatar, activeAvatar, setActiveAvatar, drawsWithCurrentAvatar, setDrawsWithCurrentAvatar, isBusy } = params;
  useEffect(() => {
    if (avatarLineup.length > 0 && !avatarLineup.some((av) => av.id === activeAvatar)) {
      setActiveAvatar(avatarLineup[0].id);
      setDrawsWithCurrentAvatar(0);
    }
  }, [avatarLineup, activeAvatar, setActiveAvatar, setDrawsWithCurrentAvatar]);

  useEffect(() => {
    if (avatarLineup.length > 1 && shouldRotateAvatar(drawsWithCurrentAvatar, drawsPerAvatar) && !isBusy) {
      setActiveAvatar((prev) => getNextLineupAvatarId(prev, avatarLineup));
      setDrawsWithCurrentAvatar(0);
    }
  }, [avatarLineup, drawsPerAvatar, drawsWithCurrentAvatar, isBusy, setActiveAvatar, setDrawsWithCurrentAvatar]);
}

export function useHomeCampaignSync(slug: string, kioskMode: boolean) {
  const { toast } = useToast();
  const { authenticated, hasRole, logout } = useAuth();
  const loader = useHomeCampaignDataLoader(slug, kioskMode);
  const ui = useHomeStageRuntimeState(slug);
  const isAdmin = hasRole("ADMIN");
  const stageUnlocked = authenticated && hasRole("ADMIN", "OPERADOR");
  const requestOperatorPin = useCallback(async (): Promise<string | null> => {
    if (stageUnlocked) return "";
    toast({ title: "Login necessário", description: "Faça login com sua conta institucional para controlar o evento.", variant: "destructive" });
    return null;
  }, [stageUnlocked, toast]);

  const theme = loader.campaign?.theme ?? DEFAULT_DSTI_THEME;
  const activeCustomAvatarId = loader.campaign?.activeAvatarId ?? theme.stage.activeAvatarId;
  const drawsPerAvatar = theme.stage.drawsPerAvatar ?? DRAWS_PER_AVATAR;
  const avatarLineup = useMemo(() => resolveAvatarLineup(theme.stage, loader.customAvatars, activeCustomAvatarId), [theme.stage, loader.customAvatars, activeCustomAvatarId]);
  const avatarConfig = useMemo(
    () => resolveStageAvatarFromLineup(loader.activeAvatar, avatarLineup) ?? resolveStageAvatarConfig("default", theme.stage.avatarMode, activeCustomAvatarId, loader.customAvatars),
    [loader.activeAvatar, avatarLineup, theme.stage.avatarMode, activeCustomAvatarId, loader.customAvatars]
  );
  const derived = useHomeDerivedCampaign(loader.campaign);
  const speechVoice = avatarLineup.length > 1 || avatarConfig.isCustom || avatarConfig.voice !== "default" ? avatarConfig.voice : theme.voice.voiceSlot;
  const speech = useSpeechAnnouncement({ voice: speechVoice, customVoiceId: avatarConfig.customVoiceId || theme.voice.customVoiceId, pronunciationGlossary: theme.voice.pronunciationGlossary, openingMessage: theme.voice.openingMessage });
  const { sendCommand } = useCampaignSocket({
    slug, role: "stage", enabled: Boolean(loader.campaign),
    onCampaignSync: (synced, runtime) => { loader.setCampaign(synced); ui.setRemoteDraw((prev) => reconcileRemoteDraw(prev, synced.draws)); if (synced.participants.length > 0 && loader.viewState === "upload") loader.setViewState("lottery"); if (runtime) ui.setShowQrOverlay(runtime.showQrOverlay); },
    onDrawExecuted: (draw, synced) => { loader.setCampaign(synced); if (synced.participants.length > 0 && loader.viewState === "upload") loader.setViewState("lottery"); ui.setShowQrOverlay(false); ui.setRemoteDraw(draw); },
    onCheckinAdded: (p) => toast({ title: "Check-in confirmado!", description: `#${p.participantNumero} — ${p.participantNome}` }),
    onAvatarsUpdated: (avatars) => loader.setCustomAvatars(avatars),
    onOperatorCommand: (cmd) => dispatchStageOperatorCommand(cmd, { campaign: loader.campaign, theme, activePrize: derived.activePrize, isVoiceEnabled: speech.isVoiceEnabled, setShowQrOverlay: ui.setShowQrOverlay, setVoiceEnabled: speech.setVoiceEnabled, speakText: speech.speakText, toggleChristmasMessage: speech.toggleChristmasMessage }),
  });
  useHomeLineupRotation({ avatarLineup, drawsPerAvatar, activeAvatar: loader.activeAvatar, setActiveAvatar: loader.setActiveAvatar, drawsWithCurrentAvatar: ui.drawsWithCurrentAvatar, setDrawsWithCurrentAvatar: ui.setDrawsWithCurrentAvatar, isBusy: ui.isDrawing || ui.isBotelinhoClapping || speech.isAudioBusy });
  return { ...loader, ...derived, ...ui, theme, avatarLineup, drawsPerAvatar, avatarConfig, speech, sendCommand, requestOperatorPin, isAdmin, stageUnlocked, logout };
}
