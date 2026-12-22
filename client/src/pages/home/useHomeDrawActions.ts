import { useCallback, useEffect, useRef } from "react";
import type { Participant } from "@/components/FileUpload";
import type { ExecutedDrawPayload } from "@/components/LotteryAnimation";
import type { QuickPrizeDraft } from "@/components/QuickAddPrizeModal";
import { useToast } from "@/hooks/use-toast";
import { DEFAULT_AVATAR_ID, getNextLineupAvatarId } from "@/lib/avatarCatalog";
import { exportLotteryBackupCSV } from "@/lib/lotteryStorage";
import { ApiError, campaignApi, type PublicCampaign } from "@/lib/campaignApi";
import { interpolateAnnouncementTemplate, type DrawRecord } from "@shared/campaignSchema";
import { buildDrawAnnouncementConfig } from "./homeAnnouncement";
import type { useHomeCampaignSync } from "./useHomeCampaignSync";

const BOTELINHO_CLAP_DURATION_MS = 5000;
type ToastFn = ReturnType<typeof useToast>["toast"];

async function runServerDrawRequest(
  slug: string, prizeId: string | undefined, requestOperatorPin: (force?: boolean) => Promise<string | null>, toast: ToastFn
): Promise<ExecutedDrawPayload | null> {
  const attemptDraw = async (force: boolean) => {
    const pin = await requestOperatorPin(force);
    if (pin === null) return null;
    const res = await campaignApi.executeDraw(slug, prizeId, pin || undefined);
    return { participant: { numero: res.draw.participantNumero, nome: res.draw.participantNome }, draw: res.draw };
  };
  try {
    return await attemptDraw(false);
  } catch (err) {
    if (err instanceof ApiError && err.code === "OPERATOR_PIN_REQUIRED") {
      try { return await attemptDraw(true); }
      catch (retryErr) {
        toast({ title: "Não foi possível sortear", description: retryErr instanceof Error ? retryErr.message : "Tente novamente.", variant: "destructive" });
        return null;
      }
    }
    toast({ title: "Não foi possível sortear", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    return null;
  }
}

async function runMarkAbsentRequest(params: {
  slug: string; drawId: string; requestOperatorPin: (f?: boolean) => Promise<string | null>;
  absentTemplates: string[]; setCampaign: (c: PublicCampaign) => void; setRemoteDraw: (d: DrawRecord | null) => void;
  stopClapping: () => void; cancelAnnouncement: () => void; speakText: (text: string, mode: "festive") => void; toast: ToastFn;
}) {
  const pin = await params.requestOperatorPin();
  if (pin === null) return;
  try {
    const res = await campaignApi.markDrawAbsent(params.slug, params.drawId, pin || undefined);
    params.setCampaign(res.campaign);
    params.setRemoteDraw(null);
    params.stopClapping();
    params.cancelAnnouncement();
    params.toast({ title: "Participante marcado ausente", description: "O prêmio voltou para a disputa. Pode sortear novamente!" });
    const tpl = params.absentTemplates[Math.floor(Math.random() * params.absentTemplates.length)] || "{{nome}} não está presente! Vamos re-sortear {{premio}}!";
    params.speakText(interpolateAnnouncementTemplate(tpl, { nome: res.draw.participantNome, premio: res.draw.prizeTitle }), "festive");
  } catch (err) {
    if (err instanceof ApiError && err.code === "OPERATOR_PIN_REQUIRED") void params.requestOperatorPin(true);
    params.toast({ title: "Erro ao marcar ausente", description: err instanceof Error ? err.message : "Verifique o PIN.", variant: "destructive" });
  }
}

async function runReplaceParticipantsRequest(params: {
  slug: string; loaded: Participant[]; requestOperatorPin: (f?: boolean) => Promise<string | null>;
  onSuccess: (cmp: PublicCampaign) => void; toast: ToastFn;
}) {
  const pin = await params.requestOperatorPin();
  if (pin === null) return;
  try {
    const payload = params.loaded.map((p) => ({ numero: p.numero, nome: p.nome, peso: 1, checkedIn: false }));
    const res = await campaignApi.replaceParticipants(params.slug, payload, true, pin || undefined);
    params.onSuccess(res.campaign);
  } catch (err) {
    if (err instanceof ApiError && err.code === "OPERATOR_PIN_REQUIRED") void params.requestOperatorPin(true);
    params.toast({ title: "Erro ao carregar CSV", description: err instanceof Error ? err.message : "Verifique o PIN do operador.", variant: "destructive" });
  }
}

async function runResetCampaignWithBackup(params: {
  slug: string; participants: Participant[]; winners: Participant[];
  requestOperatorPin: (f?: boolean) => Promise<string | null>;
  onResetSuccess: (cmp: PublicCampaign, savedFilename: string | null) => void; toast: ToastFn;
}) {
  const pin = await params.requestOperatorPin();
  if (pin === null) return;
  const savedFilename = exportLotteryBackupCSV(params.participants, params.winners);
  try {
    const res = await campaignApi.resetCampaign(params.slug, true, pin || undefined);
    params.onResetSuccess(res.campaign, savedFilename);
  } catch (err) {
    if (err instanceof ApiError && err.code === "OPERATOR_PIN_REQUIRED") void params.requestOperatorPin(true);
    params.toast({ title: "Erro ao limpar sorteio", description: err instanceof Error ? err.message : "Verifique o PIN.", variant: "destructive" });
  }
}

function useBotelinhoClapTimer(setIsClapping: (v: boolean) => void) {
  const clapTimeoutRef = useRef<number | null>(null);
  const stopClapping = useCallback(() => {
    if (clapTimeoutRef.current !== null) { window.clearTimeout(clapTimeoutRef.current); clapTimeoutRef.current = null; }
    setIsClapping(false);
  }, [setIsClapping]);
  const startClapping = useCallback(() => {
    if (clapTimeoutRef.current !== null) window.clearTimeout(clapTimeoutRef.current);
    setIsClapping(true);
    clapTimeoutRef.current = window.setTimeout(() => { clapTimeoutRef.current = null; setIsClapping(false); }, BOTELINHO_CLAP_DURATION_MS);
  }, [setIsClapping]);
  useEffect(() => () => { if (clapTimeoutRef.current !== null) window.clearTimeout(clapTimeoutRef.current); }, []);
  return { stopClapping, startClapping };
}

function useHomeParticipantHandlers(slug: string, sync: ReturnType<typeof useHomeCampaignSync>, toast: ToastFn) {
  const handleAddParticipant = useCallback(({ nome, numero }: { nome: string; numero?: number }) => {
    const trimmedName = nome.trim();
    if (!trimmedName) return { ok: false, error: "Informe o nome do participante." };
    void (async () => {
      const pin = await sync.requestOperatorPin();
      if (pin === null) return;
      try {
        const res = await campaignApi.addParticipant(slug, { nome: trimmedName, numero, peso: 1, checkedIn: false }, pin || undefined);
        sync.setCampaign(res.campaign);
        toast({ title: "Participante adicionado", description: trimmedName });
      } catch (err) {
        if (err instanceof ApiError && (err.code === "AUTH_REQUIRED" || err.code === "FORBIDDEN")) void sync.requestOperatorPin();
        toast({ title: "Erro ao adicionar", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
      }
    })();
    return { ok: true };
  }, [slug, sync.requestOperatorPin, sync.setCampaign, toast]);

  const handleRemoveParticipant = useCallback((numero: number) => {
    if (sync.isDrawing || sync.drawnNumbers.has(numero)) return;
    void (async () => {
      const pin = await sync.requestOperatorPin();
      if (pin === null) return;
      try { sync.setCampaign((await campaignApi.removeParticipant(slug, numero, pin || undefined)).campaign); }
      catch (err) { if (err instanceof ApiError && (err.code === "AUTH_REQUIRED" || err.code === "FORBIDDEN")) void sync.requestOperatorPin(); }
    })();
  }, [sync.isDrawing, sync.drawnNumbers, slug, sync.requestOperatorPin, sync.setCampaign]);

  return { handleAddParticipant, handleRemoveParticipant };
}

async function runTogglePrizeDisplay(slug: string, currentVisible: boolean, requestOperatorPin: () => Promise<string | null>, setCampaign: (c: PublicCampaign) => void, toast: ToastFn) {
  const pin = await requestOperatorPin();
  if (pin === null) return;
  const nextVisible = !currentVisible;
  try {
    const res = await campaignApi.patchCampaign(slug, { showPrizeDisplay: nextVisible }, pin || undefined);
    setCampaign(res.campaign);
    toast({ title: nextVisible ? "Brindes visíveis no telão e controle" : "Brindes ocultos no telão e controle" });
  } catch (err) {
    if (err instanceof ApiError && (err.code === "AUTH_REQUIRED" || err.code === "FORBIDDEN")) void requestOperatorPin();
    toast({ title: "Erro ao alterar exibição", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
  }
}

async function runQuickAddPrize(slug: string, draft: QuickPrizeDraft, requestOperatorPin: () => Promise<string | null>, setCampaign: (c: PublicCampaign) => void, toast: ToastFn): Promise<boolean> {
  const pin = await requestOperatorPin();
  if (pin === null) return false;
  try {
    const res = await campaignApi.addPrize(slug, { title: draft.title, quantity: draft.quantity, tier: draft.tier, sponsorName: draft.sponsorName, setAsActive: draft.setAsActive }, pin || undefined);
    setCampaign(res.campaign);
    toast({ title: "Brinde adicionado!", description: draft.title });
    return true;
  } catch (err) {
    if (err instanceof ApiError && (err.code === "AUTH_REQUIRED" || err.code === "FORBIDDEN")) void requestOperatorPin();
    toast({ title: "Erro ao adicionar brinde", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    return false;
  }
}

export function useHomeDrawActions(
  slug: string,
  sync: ReturnType<typeof useHomeCampaignSync>,
  uiRefs: { setIsClearConfirmOpen: (v: boolean) => void; setIsManageOpen: (v: boolean) => void }
) {
  const { toast } = useToast();
  const { stopClapping, startClapping } = useBotelinhoClapTimer(sync.setIsBotelinhoClapping);
  const participantHandlers = useHomeParticipantHandlers(slug, sync, toast);
  const { setCampaign, setActiveAvatar, setDrawsWithCurrentAvatar, setIsDrawing, setViewState, setRemoteDraw, requestOperatorPin, speech } = sync;

  const performClearWithBackup = useCallback(() => runResetCampaignWithBackup({
    slug, participants: sync.participants, winners: sync.winners, requestOperatorPin, toast,
    onResetSuccess: (cmp, savedFilename) => {
      setCampaign(cmp); setRemoteDraw(null); setActiveAvatar(sync.avatarLineup[0]?.id ?? DEFAULT_AVATAR_ID); setDrawsWithCurrentAvatar(0); setIsDrawing(false);
      stopClapping(); speech.cancelAnnouncement(); setViewState("upload");
      uiRefs.setIsClearConfirmOpen(false); uiRefs.setIsManageOpen(false);
      toast({ title: "Sorteio limpo", description: savedFilename ? `Backup salvo automaticamente em ${savedFilename}` : "Sessão reiniciada com sucesso." });
    },
  }), [slug, sync.participants, sync.winners, sync.avatarLineup, requestOperatorPin, toast, setCampaign, setRemoteDraw, setActiveAvatar, setDrawsWithCurrentAvatar, setIsDrawing, stopClapping, speech, setViewState, uiRefs]);

  return {
    ...participantHandlers, performClearWithBackup, startClapping, stopClapping,
    handleParticipantsLoaded: useCallback((loaded: Participant[]) => runReplaceParticipantsRequest({ slug, loaded, requestOperatorPin, toast, onSuccess: (cmp) => { setCampaign(cmp); setRemoteDraw(null); setActiveAvatar(sync.avatarLineup[0]?.id ?? DEFAULT_AVATAR_ID); setDrawsWithCurrentAvatar(0); stopClapping(); speech.cancelAnnouncement(); setViewState("lottery"); } }), [slug, sync.avatarLineup, requestOperatorPin, toast, setCampaign, setRemoteDraw, setActiveAvatar, setDrawsWithCurrentAvatar, stopClapping, speech, setViewState]),
    handleStartManual: useCallback(() => { setRemoteDraw(null); stopClapping(); speech.cancelAnnouncement(); setViewState("lottery"); uiRefs.setIsManageOpen(true); }, [setRemoteDraw, stopClapping, speech, setViewState, uiRefs]),
    handleExecuteServerDraw: useCallback(() => runServerDrawRequest(slug, sync.activePrize?.id, requestOperatorPin, toast), [slug, sync.activePrize?.id, requestOperatorPin, toast]),
    handleDrawingChange: useCallback((d: boolean) => { setIsDrawing(d); if (d) { stopClapping(); speech.cancelAnnouncement(); } }, [setIsDrawing, stopClapping, speech]),
    handlePhaseChange: useCallback((phase: "idle" | "spinning" | "opening" | "winner") => sync.sendCommand({ action: "STAGE_PHASE_REPORT", phase }), [sync.sendCommand]),
    handleDrawStart: useCallback((chosen: Participant, draw?: DrawRecord) => {
      const cfg = buildDrawAnnouncementConfig({ chosen, draw, theme: sync.theme, avatarConfig: sync.avatarConfig, avatarLineup: sync.avatarLineup, drawsPerAvatar: sync.drawsPerAvatar, drawsWithCurrentAvatar: sync.drawsWithCurrentAvatar, campaign: sync.campaign, activePrize: sync.activePrize, showPrizeDisplay: sync.showPrizeDisplay });
      if (cfg.nextAvatar) { setActiveAvatar(cfg.nextAvatar); setDrawsWithCurrentAvatar(0); }
      return speech.prepareAnnouncement(chosen.nome, cfg.voiceForDraw, { customVoiceIdOverride: cfg.customVoiceIdForDraw, scriptOverride: cfg.scriptOverride, modeOverride: cfg.modeOverride });
    }, [sync.theme, sync.avatarConfig, sync.avatarLineup, sync.drawsPerAvatar, sync.drawsWithCurrentAvatar, sync.campaign, sync.activePrize, sync.showPrizeDisplay, setActiveAvatar, setDrawsWithCurrentAvatar, speech]),
    handleWinnerSelected: useCallback(async (winner: Participant) => { try { setCampaign((await campaignApi.getCampaign(slug)).campaign); } catch { /* keep */ } setDrawsWithCurrentAvatar((p) => p + 1); startClapping(); speech.announceWinner(winner.nome); }, [slug, setCampaign, setDrawsWithCurrentAvatar, startClapping, speech]),
    handleMarkAbsent: useCallback((drawId: string) => runMarkAbsentRequest({ slug, drawId, requestOperatorPin, absentTemplates: sync.theme.voice.absentTemplates, setCampaign, setRemoteDraw, stopClapping, cancelAnnouncement: speech.cancelAnnouncement, speakText: speech.speakText, toast }), [slug, requestOperatorPin, sync.theme.voice.absentTemplates, setCampaign, setRemoteDraw, stopClapping, speech, toast]),
    handleFinish: useCallback(() => { setRemoteDraw(null); stopClapping(); speech.cancelAnnouncement(); setViewState("report"); }, [setRemoteDraw, stopClapping, speech, setViewState]),
    handleBackToLottery: useCallback(() => { setRemoteDraw(null); setViewState("lottery"); }, [setRemoteDraw, setViewState]),
    handleToggleAvatar: useCallback(() => { stopClapping(); speech.cancelAnnouncement(); setActiveAvatar((p) => getNextLineupAvatarId(p, sync.avatarLineup)); setDrawsWithCurrentAvatar(0); }, [stopClapping, speech, setActiveAvatar, sync.avatarLineup, setDrawsWithCurrentAvatar]),
    handleTogglePrizeDisplay: useCallback(() => runTogglePrizeDisplay(slug, sync.showPrizeDisplay, requestOperatorPin, setCampaign, toast), [slug, sync.showPrizeDisplay, requestOperatorPin, setCampaign, toast]),
    handleQuickAddPrize: useCallback((draft: QuickPrizeDraft) => runQuickAddPrize(slug, draft, requestOperatorPin, setCampaign, toast), [slug, requestOperatorPin, setCampaign, toast]),
    handleRequestClear: useCallback(() => { if (sync.isDrawing) return; if (sync.participants.length === 0 && sync.winners.length === 0) void performClearWithBackup(); else uiRefs.setIsClearConfirmOpen(true); }, [sync.isDrawing, sync.participants.length, sync.winners.length, performClearWithBackup, uiRefs]),
  };
}
