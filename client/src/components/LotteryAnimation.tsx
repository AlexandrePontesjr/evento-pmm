import { useState, useEffect, useCallback, useRef } from "react";
import { Crown, Gift, RotateCcw, Sparkles, UserX } from "lucide-react";
import { ChristmasOrnamentSvg, ORNAMENT_PALETTES } from "./FestiveBackdrop";
import GiftBoxStage, { type GiftBoxStageTone, type GiftBoxState } from "./GiftBoxStage";
import CrystalBallStage3D from "./CrystalBallStage3D";
import CorporateStage from "./CorporateStage";
import WheelStage3D from "./WheelStage3D";
import type { TicketTexturePalette } from "./giftbox/giftBoxTextures";
import type { Participant } from "./FileUpload";
import { isDarkUiStyle, type DrawRecord, type Prize, type ThemePack } from "@shared/campaignSchema";
import {
  MAX_VOICE_EXTENSION_MS,
  WINNER_STAGE_RESET_DELAY_MS,
  computeDrawTimingPlan,
  resolveStageVisualState,
  shouldFinishSpinning,
} from "@/lib/drawAnimationTiming";

export interface ExecutedDrawPayload {
  participant: Participant;
  draw?: DrawRecord;
}

interface LotteryAnimationProps {
  participants: Participant[];
  eligibleParticipants?: Participant[];
  drawnNumbers: Set<number>;
  activePrize?: Prize | null;
  activePrizeAwardedCount?: number;
  showPrizeDisplay?: boolean;
  theme?: ThemePack;
  lastDraw?: DrawRecord | null;
  remoteDraw?: DrawRecord | null;
  onRemoteDrawConsumed?: (drawId: string) => void;
  kioskMode?: boolean;
  onExecuteServerDraw?: () => Promise<ExecutedDrawPayload | null>;
  onWinnerSelected: (winner: Participant, draw?: DrawRecord) => void;
  onDrawStart?: (winner: Participant, draw?: DrawRecord) => Promise<boolean | void> | void;
  onDrawingChange?: (isDrawing: boolean) => void;
  onPhaseChange?: (phase: GiftBoxState) => void;
  onMarkAbsent?: (drawId: string) => Promise<void> | void;
}

type AnimationState = GiftBoxState;

function cryptoRandomInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % maxExclusive;
}

function pickFairWinner(pool: Participant[]): Participant {
  return pool[cryptoRandomInt(pool.length)];
}

function shuffleParticipants(pool: Participant[]): Participant[] {
  const copy = pool.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function nextDeckParticipant(
  pool: Participant[],
  state: { deck: Participant[]; idx: number; lastNumero: number | null }
): Participant {
  if (state.idx >= state.deck.length) {
    const nextDeck = shuffleParticipants(pool);
    if (nextDeck.length > 1 && nextDeck[0].numero === state.lastNumero) {
      const swapIdx = 1 + cryptoRandomInt(nextDeck.length - 1);
      const tmp = nextDeck[0];
      nextDeck[0] = nextDeck[swapIdx];
      nextDeck[swapIdx] = tmp;
    }
    state.deck = nextDeck;
    state.idx = 0;
  }

  const picked = state.deck[state.idx];
  state.idx += 1;
  state.lastNumero = picked.numero;
  return picked;
}

export default function LotteryAnimation({
  participants,
  eligibleParticipants,
  drawnNumbers,
  activePrize,
  activePrizeAwardedCount = 0,
  showPrizeDisplay = true,
  theme,
  lastDraw,
  remoteDraw = null,
  onRemoteDrawConsumed,
  kioskMode = false,
  onExecuteServerDraw,
  onWinnerSelected,
  onDrawStart,
  onDrawingChange,
  onPhaseChange,
  onMarkAbsent,
}: LotteryAnimationProps) {
  const [animationState, setAnimationState] = useState<AnimationState>("idle");
  const [stageReturnedToIdle, setStageReturnedToIdle] = useState(false);
  const [shownParticipant, setShownParticipant] = useState<Participant | null>(null);
  const [pendingWinner, setPendingWinner] = useState<Participant | null>(null);
  const [winner, setWinner] = useState<Participant | null>(null);
  const [currentDrawRecord, setCurrentDrawRecord] = useState<DrawRecord | null>(null);
  const [isMarkingAbsent, setIsMarkingAbsent] = useState(false);
  const [isRequestingDraw, setIsRequestingDraw] = useState(false);

  const timerRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const stageResetTimerRef = useRef<number | null>(null);
  const lastAnimatedDrawIdRef = useRef<string | null>(null);
  const isRequestingDrawRef = useRef(false);
  const animationRunIdRef = useRef(0);

  const availableParticipants =
    eligibleParticipants ?? participants.filter((p) => !drawnNumbers.has(p.numero));
  const isBusy = animationState === "spinning" || animationState === "opening";
  const canDraw = availableParticipants.length > 0 && !isBusy && !isRequestingDraw;
  const winnerOrder = drawnNumbers.size;

  const spinTickDelayMs = theme?.stage.spinTickDelayMs ?? 75;
  const baseOpeningMs = theme?.stage.openingDurationMs ?? 1600;
  const openingDurationMs =
    activePrize?.tier === "master"
      ? Math.min(3400, Math.round(baseOpeningMs * 1.45))
      : activePrize?.tier === "special"
        ? Math.min(2600, Math.round(baseOpeningMs * 1.2))
        : baseOpeningMs;

  useEffect(() => {
    onPhaseChange?.(animationState);
  }, [animationState, onPhaseChange]);

  const clearTimers = useCallback(() => {
    animationRunIdRef.current += 1;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (openTimerRef.current !== null) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (stageResetTimerRef.current !== null) {
      clearTimeout(stageResetTimerRef.current);
      stageResetTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const runDrawAnimation = useCallback(
    (chosen: Participant, drawRecord?: DrawRecord) => {
      if (drawRecord?.id && lastAnimatedDrawIdRef.current === drawRecord.id) return;
      if (drawRecord?.id) {
        lastAnimatedDrawIdRef.current = drawRecord.id;
      }

      clearTimers();
      const runId = animationRunIdRef.current;
      const basePool = availableParticipants.length > 0 ? availableParticipants : participants;
      const pool = basePool.some((p) => p.numero === chosen.numero)
        ? basePool.slice()
        : [...basePool, chosen];
      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const timing = computeDrawTimingPlan({
        participantCount: pool.length,
        openingDurationMs,
        baseTickDelayMs: spinTickDelayMs,
      });

      setWinner(null);
      setPendingWinner(null);
      setStageReturnedToIdle(false);
      setCurrentDrawRecord(drawRecord ?? null);
      setAnimationState("spinning");
      onDrawingChange?.(true);

      const voiceReadyPromise = onDrawStart?.(chosen, drawRecord);
      let isVoiceReady =
        !voiceReadyPromise || typeof (voiceReadyPromise as Promise<unknown>).then !== "function";
      if (!isVoiceReady) {
        Promise.resolve(voiceReadyPromise).then(
          () => {
            isVoiceReady = true;
          },
          () => {
            isVoiceReady = true;
          }
        );
      }

      const beginOpeningPhase = () => {
        if (animationRunIdRef.current !== runId) return;
        setShownParticipant(null);
        setPendingWinner(chosen);
        setAnimationState("opening");

        const openingDuration = prefersReducedMotion ? 350 : timing.openingDurationMs;
        openTimerRef.current = window.setTimeout(() => {
          if (animationRunIdRef.current !== runId) return;
          setWinner(chosen);
          setAnimationState("winner");
          onDrawingChange?.(false);
          onWinnerSelected(chosen, drawRecord);

          stageResetTimerRef.current = window.setTimeout(() => {
            if (animationRunIdRef.current !== runId) return;
            stageResetTimerRef.current = null;
            setStageReturnedToIdle(true);
          }, WINNER_STAGE_RESET_DELAY_MS);
        }, openingDuration);
      };

      if (prefersReducedMotion) {
        const reducedMinWait = Math.max(200, timing.minTotalDurationMs - 350);
        const reducedStartedAt = performance.now();
        setShownParticipant(chosen);
        const pollReduced = () => {
          if (animationRunIdRef.current !== runId) return;
          const elapsed = performance.now() - reducedStartedAt;
          if (
            shouldFinishSpinning({
              elapsedSpinMs: elapsed,
              minSpinDurationMs: reducedMinWait,
              maxSpinDurationMs: reducedMinWait + MAX_VOICE_EXTENSION_MS,
              isVoiceReady,
            })
          ) {
            beginOpeningPhase();
            return;
          }
          timerRef.current = window.setTimeout(pollReduced, 100);
        };
        timerRef.current = window.setTimeout(pollReduced, reducedMinWait);
        return;
      }

      const deckState = {
        deck: shuffleParticipants(pool),
        idx: 0,
        lastNumero: null as number | null,
      };
      const spinStartedAt = performance.now();

      const spin = () => {
        if (animationRunIdRef.current !== runId) return;
        const elapsedSpinMs = performance.now() - spinStartedAt;
        if (
          shouldFinishSpinning({
            elapsedSpinMs,
            minSpinDurationMs: timing.minSpinDurationMs,
            maxSpinDurationMs: timing.maxSpinDurationMs,
            isVoiceReady,
          })
        ) {
          beginOpeningPhase();
          return;
        }

        setShownParticipant(nextDeckParticipant(pool, deckState));
        timerRef.current = window.setTimeout(spin, timing.tickDelayMs);
      };

      spin();
    },
    [
      availableParticipants,
      participants,
      clearTimers,
      onDrawingChange,
      onDrawStart,
      onWinnerSelected,
      openingDurationMs,
      spinTickDelayMs,
    ]
  );

  const startDraw = useCallback(async () => {
    if (!canDraw || isRequestingDrawRef.current) return;

    if (onExecuteServerDraw) {
      isRequestingDrawRef.current = true;
      setIsRequestingDraw(true);
      try {
        const serverResult = await onExecuteServerDraw();
        if (!serverResult) return;
        runDrawAnimation(serverResult.participant, serverResult.draw);
      } finally {
        isRequestingDrawRef.current = false;
        setIsRequestingDraw(false);
      }
      return;
    }

    const pool = availableParticipants.slice();
    if (pool.length === 0) return;
    runDrawAnimation(pickFairWinner(pool));
  }, [canDraw, availableParticipants, onExecuteServerDraw, runDrawAnimation]);

  // Listen to WebSocket synced draws from server
  useEffect(() => {
    if (!remoteDraw) return;
    const alreadyAnimated = lastAnimatedDrawIdRef.current === remoteDraw.id;
    onRemoteDrawConsumed?.(remoteDraw.id);
    if (alreadyAnimated) return;
    runDrawAnimation(
      { numero: remoteDraw.participantNumero, nome: remoteDraw.participantNome },
      remoteDraw
    );
  }, [remoteDraw, onRemoteDrawConsumed, runDrawAnimation]);

  const handleMarkAbsentClick = async () => {
    const drawId = currentDrawRecord?.id ?? lastDraw?.id;
    if (!drawId || !onMarkAbsent || isMarkingAbsent) return;
    setIsMarkingAbsent(true);
    try {
      await onMarkAbsent(drawId);
      clearTimers();
      setWinner(null);
      setCurrentDrawRecord(null);
      setStageReturnedToIdle(false);
      setAnimationState("idle");
    } finally {
      setIsMarkingAbsent(false);
    }
  };

  const stageVisualState = resolveStageVisualState(animationState, stageReturnedToIdle);
  const stageWinner =
    stageVisualState === "opening"
      ? pendingWinner
      : stageVisualState === "winner"
        ? winner
        : null;
  const activeDrawForBadge = currentDrawRecord ?? (animationState === "winner" ? lastDraw : null);

  const ticketNumber =
    animationState === "opening"
      ? "?"
      : animationState === "spinning" && shownParticipant
        ? `#${shownParticipant.numero}`
        : animationState === "winner" && winner
          ? `#${winner.numero}`
          : "---";

  const ticketName =
    animationState === "opening"
      ? "?"
      : animationState === "spinning"
        ? shownParticipant?.nome ?? "Sorteando..."
        : animationState === "winner" && winner
          ? winner.nome
          : availableParticipants.length === 0
            ? participants.length === 0
              ? "Adicione participantes no menu ou QR Code!"
              : "Todos os elegíveis foram sorteados!"
            : "Quem será o próximo?";

  const isCrystalStage = theme?.stage.stageType === "crystal_ball_3d";
  const uiStyle = theme?.stage.uiStyle;
  const isDarkStage = isDarkUiStyle(uiStyle);
  const isSemadEditorial = uiStyle === "editorial_gold";

  const giftBoxTone: GiftBoxStageTone =
    uiStyle === "gala" || uiStyle === "natal_luxo"
      ? "dark_crimson"
      : uiStyle === "editorial_gold"
        ? "warm_champagne"
        : uiStyle === "neon"
          ? "neon"
          : "default";

  const ticketPalette: TicketTexturePalette | undefined =
    uiStyle === "gala" || uiStyle === "natal_luxo" || uiStyle === "editorial_gold"
      ? {
          borderHex: "#5c0912",
          accentHex: "#e6b94c",
          stubStartHex: "#9e1622",
          stubEndHex: "#5c0912",
          paperHex: "#fffaf0",
          inkHex: "#3b0b11",
          badgeTextHex: "#3b0b11",
        }
      : undefined;

  const headline =
    animationState === "opening"
      ? showPrizeDisplay && activePrize?.tier === "master"
        ? isCrystalStage
          ? "PRÊMIO MASTER! Quebrando a bola de cristal..."
          : "PRÊMIO MASTER! Abrindo a caixa..."
        : isCrystalStage
          ? "Sorteado encontrado! A bola de cristal está revelando..."
          : "Sorteado encontrado! Abrindo o presente..."
      : animationState === "spinning"
        ? isCrystalStage
          ? "A magia está girando na bola de cristal..."
          : "Embaralhando os bilhetes na caixa..."
        : animationState === "winner" && winner
          ? `Saiu o ${winnerOrder}º sorteado!`
          : availableParticipants.length > 0
            ? isCrystalStage
              ? `${availableParticipants.length} na disputa — clique para revelar na bola de cristal!`
              : `${availableParticipants.length} na disputa — clique para abrir o presente!`
            : "Sorteio pronto para finalizar";

  const buttonLabel =
    animationState === "spinning"
      ? "Segura..."
      : animationState === "opening"
        ? isCrystalStage
          ? "Revelando..."
          : "Abrindo..."
        : animationState === "winner"
          ? availableParticipants.length === 0
            ? "Acabou a lista!"
            : "Sortear mais um"
          : "Sortear!";

  const primaryColor = theme?.palette.primary ?? "#1e7880";
  const secondaryColor = theme?.palette.secondary ?? "#18364a";

  return (
    <div className="flex flex-col items-center gap-3 sm:gap-4 qhd:gap-7 uhd:gap-10 w-full">
      {/* Sculpted 3D Tablet-Pedestal Stage + Festive Winner Ticket Strip */}
      <div
        data-testid="lottery-display"
        className={`w-full max-w-[960px] 2xl:max-w-[1180px] qhd:max-w-[1560px] uhd:max-w-[2200px] ${
          animationState === "spinning"
            ? "animate-rifa-shake"
            : animationState === "winner"
              ? "animate-rifa-pop"
              : ""
        }`}
      >
        <div className="clay-stage overflow-hidden">
          {showPrizeDisplay && activePrize && animationState !== "winner" && (
            <div
              data-testid="stage-active-prize-banner"
              className={`border-b-[3px] px-4 sm:px-8 py-3 sm:py-4 qhd:py-6 flex flex-col items-center justify-center text-center gap-1.5 ${
                isDarkStage
                  ? "border-[#e6bc5c]/30 bg-gradient-to-r from-[#4b070e]/95 via-[#680b15]/95 to-[#4b070e]/95 text-[#fff6df]"
                  : activePrize.tier === "master"
                    ? "border-[#18364a]/15 bg-gradient-to-r from-[#fff8e1] via-[#fffdf5] to-[#fff8e1] text-[#78350f]"
                    : activePrize.tier === "special"
                      ? "border-[#18364a]/15 bg-gradient-to-r from-[#eef8f8] via-[#ffffff] to-[#eef8f8] text-[#155c63]"
                      : isSemadEditorial
                        ? "border-[#c99224]/30 bg-gradient-to-r from-[#fff8ea] via-[#fffdf8] to-[#fff8ea] text-[#4c0b12]"
                        : "border-[#18364a]/15 bg-gradient-to-r from-[#fffdf9] via-[#ffffff] to-[#fffdf9] text-[#18364a]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs qhd:text-sm font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    isDarkStage
                      ? "bg-[#e6bc5c]/20 border-[#e6bc5c]/50 text-[#ffe699]"
                      : activePrize.tier === "master"
                        ? "bg-[#fef3c7] border-[#fde68a] text-[#b45309]"
                        : isSemadEditorial
                          ? "bg-[#8b0e1a]/10 border-[#8b0e1a]/25 text-[#8b0e1a]"
                          : "bg-[#eef8f8] border-[#a7d7db] text-[#155c63]"
                  }`}
                >
                  {activePrize.tier === "master" ? (
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                  ) : activePrize.tier === "special" ? (
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Gift className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {activePrize.tier === "master"
                      ? "Prêmio Master"
                      : activePrize.tier === "special"
                        ? "Prêmio Especial"
                        : "Brinde da Rodada"}
                  </span>
                </span>
                {activePrize.sponsorName && (
                  <span
                    className={`text-[11px] sm:text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${
                      isDarkStage
                        ? "bg-white/10 border-white/20 text-[#fff3d6]"
                        : "bg-white/90 border-[#18364a]/10 text-[#18364a]/80"
                    }`}
                  >
                    Oferecimento: {activePrize.sponsorName}
                  </span>
                )}
                {activePrize.quantity > 1 && (
                  <span
                    className={`font-mono text-xs font-black px-2.5 py-0.5 rounded-full border tabular-nums ${
                      isDarkStage
                        ? "bg-black/25 border-[#e6bc5c]/40 text-[#ffe699]"
                        : "bg-white border-[#18364a]/15 text-[#18364a]"
                    }`}
                  >
                    {Math.min(activePrizeAwardedCount + 1, activePrize.quantity)}/{activePrize.quantity}
                  </span>
                )}
              </div>
              <div className="w-full font-display leading-tight text-[clamp(1.45rem,5.8vw,3.25rem)] qhd:text-6xl uhd:text-8xl break-words [overflow-wrap:anywhere]">
                {activePrize.title}
              </div>
            </div>
          )}

          {theme?.stage.stageType === "corporate_stage" ? (
            <CorporateStage
              state={stageVisualState}
              winner={stageWinner}
              shownParticipant={shownParticipant}
              theme={theme}
            />
          ) : theme?.stage.stageType === "wheel_3d" ? (
            <WheelStage3D
              state={stageVisualState}
              colorsHex={theme.palette.confettiColors}
              accentHex={theme.palette.accent}
            />
          ) : theme?.stage.stageType === "crystal_ball_3d" ? (
            <CrystalBallStage3D
              state={stageVisualState}
              winner={stageWinner}
              primaryHex={theme.palette.primary}
              accentHex={theme.palette.accent}
              confettiColorsHex={theme.palette.confettiColors}
              isDarkStage={isDarkStage}
              ticketPalette={ticketPalette}
            />
          ) : (
            <GiftBoxStage
              state={stageVisualState}
              winner={stageWinner}
              boxColorHex={theme?.palette.giftBoxColor}
              ribbonColorHex={theme?.palette.giftRibbonColor}
              confettiColorsHex={theme?.palette.confettiColors}
              stageTone={giftBoxTone}
              ticketPalette={ticketPalette}
            />
          )}

          <div
            aria-live="polite"
            className={`flex flex-col sm:flex-row border-t-[3px] transition-colors ${
              isDarkStage
                ? animationState === "winner"
                  ? "border-[#e6bc5c]/55 bg-gradient-to-b from-[#550811] to-[#3a040a] ring-4 ring-inset ring-[#f2c963]/75 text-[#fff8eb]"
                  : "border-[#e6bc5c]/30 bg-gradient-to-b from-[#49070e] to-[#340409] text-[#fff8eb]"
                : animationState === "winner"
                  ? "border-[#18364a]/15 bg-gradient-to-b from-[#fffef8] to-[#fff8e6] ring-4 ring-inset ring-[#ffc845]/75"
                  : isSemadEditorial
                    ? "border-[#c99224]/30 bg-gradient-to-b from-[#fffdf8] to-[#fff6e4]"
                    : "border-[#18364a]/15 bg-gradient-to-b from-[#ffffff] to-[#fffaf2]"
            }`}
          >
            <div
              className={`px-4 py-2.5 sm:px-6 sm:py-5 qhd:px-8 qhd:py-8 uhd:px-12 uhd:py-12 flex flex-row sm:flex-col justify-between sm:justify-center items-center gap-2 sm:gap-1.5 border-b-[3px] sm:border-b-0 sm:border-r-[4px] border-dashed sm:min-w-[185px] qhd:min-w-[240px] uhd:min-w-[340px] shadow-[inset_0_2px_0_rgba(255,255,255,0.35)] ${
                isDarkStage
                  ? "text-[#3a050b] border-[#e6bc5c]/45"
                  : "text-white border-[#18364a]/25"
              }`}
              style={{
                background: isDarkStage
                  ? `linear-gradient(180deg, #fae08c, ${primaryColor})`
                  : isSemadEditorial
                    ? `linear-gradient(180deg, ${primaryColor}, #5a0710)`
                    : `linear-gradient(180deg, ${primaryColor}, ${secondaryColor === primaryColor ? "#18364a" : "#18364a"})`,
              }}
            >
              <div
                className={`text-[11px] sm:text-sm qhd:text-base uhd:text-xl font-black tracking-wider text-left sm:text-center ${
                  isDarkStage ? "text-[#4a080f]" : "text-[#eefaf9]"
                }`}
              >
                NÚMERO DA SORTE
              </div>
              <div
                className={`font-display text-2xl sm:text-5xl qhd:text-6xl uhd:text-8xl leading-none tabular-nums ${
                  isDarkStage
                    ? "drop-shadow-[0_2px_0_rgba(255,248,225,0.55)]"
                    : "drop-shadow-[0_3px_0_rgba(16,54,64,0.45)]"
                }`}
              >
                {ticketNumber}
              </div>
            </div>

            <div className="flex-1 min-w-0 px-4 sm:px-8 md:px-10 py-3.5 sm:py-6 qhd:px-14 qhd:py-9 uhd:px-20 uhd:py-14 text-center flex flex-col items-center justify-center gap-1.5 sm:gap-2 qhd:gap-3">
              {animationState === "winner" && winner ? (
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                  <div className="clay-pill inline-flex items-center gap-1.5 sm:gap-2 bg-gradient-to-b from-[#ffe078] to-[#f7bc32] text-[#18364a] rounded-full px-3 sm:px-4 py-1 qhd:px-6 qhd:py-1.5 text-[11px] sm:text-sm qhd:text-base uhd:text-xl font-black uppercase tracking-wider">
                    ★ {winnerOrder}º Sorteado
                  </div>
                  {activeDrawForBadge?.participantSetor && (
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold ${
                        isDarkStage
                          ? "bg-white/10 border-[#e6bc5c]/35 text-[#fff4d8]"
                          : "bg-slate-100 border-slate-200 text-slate-700"
                      }`}
                    >
                      {activeDrawForBadge.participantSetor}
                    </span>
                  )}
                  {showPrizeDisplay && activeDrawForBadge?.prizeTitle && (
                    <span
                      data-testid="stage-winner-prize-pill"
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-black ${
                        isDarkStage
                          ? "bg-[#e6bc5c]/20 border-[#e6bc5c]/50 text-[#ffe7a0]"
                          : activeDrawForBadge.prizeTier === "master"
                            ? "bg-amber-50 border-amber-300 text-amber-900"
                            : "bg-teal-50 border-teal-200 text-teal-900"
                      }`}
                    >
                      <Gift className="w-3.5 h-3.5 shrink-0" />
                      <span>{activeDrawForBadge.prizeTitle}</span>
                    </span>
                  )}
                  {showPrizeDisplay && activeDrawForBadge?.prizeGroupName && (
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold ${
                        isDarkStage
                          ? "bg-white/10 border-white/20 text-[#fff4d8]"
                          : "bg-teal-50 border-teal-200 text-teal-800"
                      }`}
                    >
                      {activeDrawForBadge.prizeGroupName}
                    </span>
                  )}
                  {showPrizeDisplay && activeDrawForBadge?.sponsorName && (
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold ${
                        isDarkStage
                          ? "bg-white/10 border-white/20 text-[#fff4d8]"
                          : "bg-white border-slate-200 text-slate-700"
                      }`}
                    >
                      Oferecimento: {activeDrawForBadge.sponsorName}
                    </span>
                  )}
                </div>
              ) : (
                <div
                  className="text-xs sm:text-base qhd:text-xl uhd:text-2xl font-extrabold"
                  style={{ color: isDarkStage ? "#ffe394" : primaryColor }}
                >
                  {headline}
                </div>
              )}
              <div
                data-testid={
                  animationState === "opening"
                    ? "text-suspense-question"
                    : animationState === "winner"
                      ? "text-winner-reveal"
                      : undefined
                }
                className={`w-full font-display leading-tight min-h-[44px] sm:min-h-[68px] qhd:min-h-[88px] uhd:min-h-[120px] flex items-center justify-center break-words [overflow-wrap:anywhere] ${
                  animationState === "opening"
                    ? "text-4xl sm:text-6xl qhd:text-7xl uhd:text-9xl"
                    : animationState === "winner"
                      ? `text-[clamp(1.45rem,5.8vw,3.25rem)] qhd:text-6xl uhd:text-8xl ${
                          isDarkStage ? "text-[#fff8e6]" : isSemadEditorial ? "text-[#4c0b12]" : "text-[#18364a]"
                        }`
                      : `text-[clamp(1.25rem,4.6vw,2.25rem)] qhd:text-5xl uhd:text-7xl ${
                          isDarkStage ? "text-[#fff6df]" : isSemadEditorial ? "text-[#3b0b11]" : "text-[#18364a]"
                        }`
                }`}
                style={
                  animationState === "opening"
                    ? { color: isDarkStage ? "#ffe28a" : primaryColor }
                    : undefined
                }
              >
                {ticketName}
              </div>
              {animationState === "winner" && activeDrawForBadge?.auditHash && (
                <div
                  className={`text-[10px] sm:text-[11px] font-mono font-bold break-all ${
                    isDarkStage ? "text-[#ffe394]/65" : "text-[#18364a]/50"
                  }`}
                >
                  Auditoria SHA-256: {activeDrawForBadge.auditHash}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Draw + Absent/Redraw Actions */}
      {!kioskMode && (
        <div className="w-full sm:w-auto flex flex-col sm:flex-row flex-wrap justify-center items-stretch sm:items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => void startDraw()}
            disabled={!canDraw}
            data-testid={animationState === "winner" ? "button-next-draw" : "button-start-draw"}
            className="group clay-btn clay-btn-draw w-full sm:w-auto inline-flex items-center justify-center gap-3 sm:gap-4 rounded-[20px] sm:rounded-[26px] sm:min-w-[320px] qhd:min-w-[400px] uhd:min-w-[540px] px-6 sm:px-14 py-3.5 sm:py-5 qhd:px-20 qhd:py-6 uhd:px-28 uhd:py-8 font-display text-xl sm:text-3xl qhd:text-4xl uhd:text-5xl tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ChristmasOrnamentSvg
              kind="star"
              palette={ORNAMENT_PALETTES.gold}
              dropShadow="drop-shadow(0 3px 4px rgba(16, 54, 64, 0.42))"
              ariaHidden
              className="w-7 h-9 sm:w-10 sm:h-12 qhd:w-12 qhd:h-14 uhd:w-16 uhd:h-[76px] -my-2 -translate-y-0.5 shrink-0 transition-transform duration-200 group-hover:rotate-[-10deg] group-hover:scale-110"
            />
            <span className="drop-shadow-[0_2px_0_rgba(16,54,64,0.45)]">{buttonLabel}</span>
          </button>

          {animationState === "winner" && onMarkAbsent && (currentDrawRecord?.id || lastDraw?.id) && (
            <button
              type="button"
              onClick={() => void handleMarkAbsentClick()}
              disabled={isMarkingAbsent}
              data-testid="button-mark-absent"
              className="clay-btn clay-btn-cream w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 sm:py-4 text-sm font-black text-[#c74252]"
            >
              {isMarkingAbsent ? (
                <RotateCcw className="w-4 h-4 animate-spin" />
              ) : (
                <UserX className="w-4 h-4" />
              )}
              <span>Ausente — Re-sortear</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
