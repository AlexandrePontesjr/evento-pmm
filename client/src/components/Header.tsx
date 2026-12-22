import {
  Camera,
  Eye,
  EyeOff,
  Flag,
  Gift,
  LayoutGrid,
  Lock,
  Palette,
  QrCode,
  Repeat2,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import HeaderFairyLights3D from "@/components/HeaderFairyLights3D";
import { DEFAULT_DSTI_THEME, type ThemePack } from "@shared/campaignSchema";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface HeaderProps {
  theme?: ThemePack;
  kioskMode?: boolean;
  participantCount: number;
  checkedInCount?: number;
  winnerCount: number;
  isDrawing?: boolean;
  isFinished?: boolean;
  isVoiceEnabled?: boolean;
  isSpeechSupported?: boolean;
  onToggleVoice?: () => void;
  activeAvatar?: string;
  activeAvatarName?: string;
  canCycleAvatar?: boolean;
  onToggleAvatar?: () => void;
  onRequestClear?: () => void;
  onOpenManage?: () => void;
  onOpenAbout?: () => void;
  onFinish?: () => void;
  onOpenStudio?: () => void;
  onOpenOperator?: () => void;
  onToggleQrOverlay?: () => void;
  showPrizeDisplay?: boolean;
  onTogglePrizeDisplay?: () => void;
  onOpenQuickAddPrize?: () => void;
  onGoHub?: () => void;
  isUnlocked?: boolean;
  isMasterUnlocked?: boolean;
  onRequestUnlock?: () => void;
  onLock?: () => void;
}

export default function Header({
  theme = DEFAULT_DSTI_THEME,
  kioskMode = false,
  participantCount,
  checkedInCount,
  winnerCount,
  isDrawing = false,
  isFinished = false,
  isVoiceEnabled = true,
  isSpeechSupported = true,
  onToggleVoice,
  activeAvatar = "default",
  activeAvatarName,
  canCycleAvatar,
  onToggleAvatar,
  onRequestClear,
  onOpenManage,
  onOpenAbout,
  onFinish,
  onOpenStudio,
  onOpenOperator,
  onToggleQrOverlay,
  showPrizeDisplay = true,
  onTogglePrizeDisplay,
  onOpenQuickAddPrize,
  onGoHub,
  isUnlocked,
  isMasterUnlocked,
  onRequestUnlock,
  onLock,
}: HeaderProps) {
  const remainingCount = Math.max(0, participantCount - winnerCount);
  const hasSessionData = participantCount > 0 || winnerCount > 0;
  const hasPartyItems = Boolean(
    onOpenOperator || onToggleQrOverlay || onTogglePrizeDisplay || onOpenQuickAddPrize || onFinish
  );
  const showToggleAvatar = Boolean(
    onToggleAvatar &&
      theme.stage.avatarMode !== "none" &&
      (canCycleAvatar ?? true)
  );
  const hasEditItems = Boolean(
    onOpenStudio ||
      onOpenManage ||
      showToggleAvatar ||
      onOpenAbout
  );
  const showGoHub = Boolean(onGoHub && isMasterUnlocked !== false);
  const showClear = Boolean(hasSessionData && onRequestClear);
  const hasSecurityItems = Boolean(onLock || showGoHub || showClear);
  const statusLabel = isFinished
    ? "Encerrado"
    : isDrawing
      ? "Sorteando..."
      : "Valendo!";

  const isSemadRibbonHeader =
    theme.stage.uiStyle === "gala" ||
    theme.stage.uiStyle === "natal_luxo" ||
    theme.stage.uiStyle === "editorial_gold";

  const yearChars = (theme.branding.yearBadge || "").split("");
  const yearColors = isSemadRibbonHeader
    ? [theme.palette.primary]
    : [
        theme.palette.primary,
        theme.palette.accent,
        theme.palette.secondary,
        theme.palette.primary,
      ];

  return (
    <header className="w-full relative z-10">
      <div className="festive-top-ribbon" aria-hidden="true" />
      <div className="max-w-[1160px] 2xl:max-w-[1520px] qhd:max-w-[1920px] uhd:max-w-[2600px] mx-auto px-3 sm:px-6 2xl:px-10 qhd:px-14 uhd:px-20 pt-2.5 sm:pt-3.5 qhd:pt-7 uhd:pt-10 pb-0.5">
        <div className="grid grid-cols-[2.75rem_1fr_2.75rem] sm:grid-cols-[3rem_1fr_3rem] items-center gap-2 sm:gap-4">
          {!kioskMode && onToggleVoice ? (
            <button
              type="button"
              onClick={onToggleVoice}
              disabled={!isSpeechSupported}
              data-testid="button-toggle-voice"
              aria-pressed={isVoiceEnabled}
              title={
                !isSpeechSupported
                  ? "Anúncio por voz indisponível neste navegador"
                  : isVoiceEnabled
                    ? "Desativar anúncio por voz"
                    : "Ativar anúncio por voz"
              }
              aria-label={
                !isSpeechSupported
                  ? "Anúncio por voz indisponível neste navegador"
                  : isVoiceEnabled
                    ? "Desativar anúncio por voz"
                    : "Ativar anúncio por voz"
              }
              className="clay-btn clay-btn-cream inline-flex items-center justify-center rounded-2xl w-11 h-11 sm:w-12 sm:h-12 text-[#18364a] shrink-0 justify-self-start disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isVoiceEnabled && isSpeechSupported ? (
                <Volume2 className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: theme.palette.primary }} />
              ) : (
                <VolumeX className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: theme.palette.secondary }} />
              )}
            </button>
          ) : (
            <div aria-hidden="true" />
          )}

          <div className="flex flex-col items-center justify-center text-center min-w-0">
            {isSemadRibbonHeader ? (
              <h1 className="flex flex-col items-center gap-0.5 leading-none">
                {theme.branding.eventTitle && (
                  <span className="semad-gold-ribbon" data-testid="header-gold-ribbon">
                    <span>{theme.branding.eventTitle}</span>
                  </span>
                )}
                {theme.branding.accentText && (
                  <span className="semad-3d-wordmark text-[clamp(28px,6.4vw,54px)] qhd:text-[72px] uhd:text-[96px]">
                    {theme.branding.accentText}
                  </span>
                )}
                {theme.branding.titleSuffix && (
                  <span className="semad-script-subtitle text-[clamp(16px,3.2vw,26px)] qhd:text-[36px] uhd:text-[46px]">
                    {theme.branding.titleSuffix}
                  </span>
                )}
              </h1>
            ) : (
              <h1 className="header-confetti-title font-title font-bold text-[clamp(17px,4.3vw,34px)] qhd:text-[46px] uhd:text-[60px] leading-[1.12] flex flex-col items-center">
                <span className="block">{theme.branding.eventTitle}</span>
                {(theme.branding.accentText || theme.branding.titleSuffix) && (
                  <span className="block">
                    {theme.branding.accentText ? (
                      <em className="header-confetti-accent">{theme.branding.accentText}</em>
                    ) : null}
                    {theme.branding.titleSuffix ? (
                      <>
                        {theme.branding.accentText ? " " : null}
                        {theme.branding.titleSuffix}
                      </>
                    ) : null}
                  </span>
                )}
              </h1>
            )}
            {theme.stage.showFairyLights && (
              <HeaderFairyLights3D
                isDrawing={isDrawing}
                colorsHex={theme.palette.fairyLightColors}
              />
            )}
            {yearChars.length > 0 && (
              <p
                aria-label={theme.branding.yearBadge}
                className={`${
                  isSemadRibbonHeader
                    ? "semad-year-pill mt-1 text-xs sm:text-sm qhd:text-lg tracking-[0.22em] font-black"
                    : "header-confetti-year text-[clamp(20px,4.5vw,30px)] qhd:text-[44px] uhd:text-[58px] leading-none mt-0.5"
                }`}
              >
                {yearChars.map((ch, idx) => (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className="not-italic"
                    style={
                      isSemadRibbonHeader
                        ? undefined
                        : { color: yearColors[idx % yearColors.length] }
                    }
                  >
                    {ch}
                  </span>
                ))}
              </p>
            )}
          </div>

          {!kioskMode ? (
            isUnlocked === false ? (
              <button
                type="button"
                onClick={() => onRequestUnlock?.()}
                data-testid="button-header-lock"
                title="Desbloquear menu do operador"
                aria-label="Desbloquear menu do operador"
                className="clay-btn clay-btn-cream inline-flex items-center justify-center rounded-2xl w-11 h-11 sm:w-12 sm:h-12 text-[#18364a] shrink-0 justify-self-end"
              >
                <Lock className="w-5 h-5 sm:w-6 sm:h-6 text-[#18364a]" />
              </button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    data-testid="button-header-menu"
                    title="Abrir menu do sorteio"
                    aria-label="Abrir menu do sorteio"
                    className="clay-btn clay-btn-cream inline-flex items-center justify-center rounded-2xl w-11 h-11 sm:w-12 sm:h-12 text-[#18364a] shrink-0 justify-self-end"
                  >
                    <Unlock className="w-5 h-5 sm:w-6 sm:h-6 text-[#18364a]" />
                  </button>
                </DropdownMenuTrigger>

                <DropdownMenuContent
                  align="end"
                  sideOffset={8}
                  className="w-[min(17.5rem,calc(100vw-1.5rem))] max-h-[82dvh] overflow-y-auto rounded-2xl border-2 border-[#18364a]/15 bg-gradient-to-b from-[#ffffff] to-[#fff8ee] p-2 text-[#18364a] shadow-[0_10px_28px_rgba(24,54,74,0.2)]"
                >
                  <DropdownMenuLabel className="px-2.5 py-2 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-[#18364a]/55">
                        Status do sorteio
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-black text-white"
                        style={{
                          background: isDrawing ? theme.palette.secondary : theme.palette.primary,
                        }}
                      >
                        <Sparkles className="w-3 h-3 text-[#ffe38a]" />
                        <span>{statusLabel}</span>
                      </span>
                    </div>

                    {(participantCount > 0 || winnerCount > 0) && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {participantCount > 0 && (
                          <div
                            className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#18364a]/10 px-2.5 py-1 text-xs font-extrabold text-[#18364a]"
                            data-testid="badge-header-participants"
                          >
                            <Users className="w-3.5 h-3.5" style={{ color: theme.palette.primary }} />
                            <span>{remainingCount} na disputa</span>
                          </div>
                        )}
                        {checkedInCount !== undefined && checkedInCount > 0 && (
                          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-extrabold text-emerald-900">
                            <QrCode className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{checkedInCount} check-in</span>
                          </div>
                        )}
                        {winnerCount > 0 && (
                          <div
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#ffdf75]/60 border border-[#f7bc32]/50 px-2.5 py-1 text-xs font-extrabold text-[#18364a]"
                            data-testid="badge-header-winners"
                          >
                            <Trophy className="w-3.5 h-3.5 text-[#18364a]" />
                            <span>
                              {winnerCount} {winnerCount === 1 ? "sorteado" : "sorteados"}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </DropdownMenuLabel>

                  {hasPartyItems && (
                    <>
                      <DropdownMenuSeparator className="bg-[#18364a]/10 my-1.5" />
                      <DropdownMenuLabel className="px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-[#18364a]/50">
                        Na Festa
                      </DropdownMenuLabel>

                      {onOpenOperator && (
                        <DropdownMenuItem
                          onClick={onOpenOperator}
                          data-testid="button-open-operator"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <Smartphone className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>Controle Remoto</span>
                        </DropdownMenuItem>
                      )}

                      {onToggleQrOverlay && (
                        <DropdownMenuItem
                          onClick={onToggleQrOverlay}
                          data-testid="button-toggle-qr-overlay"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <QrCode className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>QR Code Check-in</span>
                        </DropdownMenuItem>
                      )}

                      {onTogglePrizeDisplay && (
                        <DropdownMenuItem
                          onClick={onTogglePrizeDisplay}
                          data-testid="button-toggle-prize-display"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          {showPrizeDisplay ? (
                            <EyeOff className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          ) : (
                            <Eye className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          )}
                          <span>{showPrizeDisplay ? "Ocultar brinde no telão" : "Mostrar brinde no telão"}</span>
                        </DropdownMenuItem>
                      )}

                      {onOpenQuickAddPrize && (
                        <DropdownMenuItem
                          onClick={onOpenQuickAddPrize}
                          data-testid="button-quick-add-prize"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <Gift className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>Adicionar brinde rápido</span>
                        </DropdownMenuItem>
                      )}

                      {onFinish && (
                        <DropdownMenuItem
                          disabled={isDrawing}
                          onClick={onFinish}
                          data-testid="button-finish-lottery"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5 data-[disabled]:opacity-45"
                        >
                          <Flag className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>Finalizar sorteio</span>
                        </DropdownMenuItem>
                      )}
                    </>
                  )}

                  {hasEditItems && (
                    <>
                      <DropdownMenuSeparator className="bg-[#18364a]/10 my-1.5" />
                      <DropdownMenuLabel className="px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-[#18364a]/50">
                        Editar Evento
                      </DropdownMenuLabel>

                      {onOpenStudio && (
                        <DropdownMenuItem
                          onClick={onOpenStudio}
                          data-testid="button-open-studio"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <Palette className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>Visual, Prêmios & Vozes</span>
                        </DropdownMenuItem>
                      )}

                      {onOpenManage && (
                        <DropdownMenuItem
                          onClick={onOpenManage}
                          data-testid="button-lottery-settings"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <Settings className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>Participantes e sorteados</span>
                        </DropdownMenuItem>
                      )}

                      {showToggleAvatar && (
                        <DropdownMenuItem
                          onClick={onToggleAvatar}
                          data-testid="button-toggle-avatar"
                          data-avatar={activeAvatar}
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <Repeat2 className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>
                            {activeAvatarName ? `Trocar avatar (${activeAvatarName})` : "Mudar avatar"}
                          </span>
                        </DropdownMenuItem>
                      )}

                      {onOpenAbout && (
                        <DropdownMenuItem
                          onClick={onOpenAbout}
                          data-testid="button-about-lottery"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <ShieldCheck className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>Como funciona</span>
                        </DropdownMenuItem>
                      )}
                    </>
                  )}

                  {hasSecurityItems && (
                    <>
                      <DropdownMenuSeparator className="bg-[#18364a]/10 my-1.5" />
                      <DropdownMenuLabel className="px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-[#18364a]/50">
                        Sessão & Segurança
                      </DropdownMenuLabel>

                      {onLock && (
                        <DropdownMenuItem
                          onClick={onLock}
                          data-testid="button-lock-session"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <Lock className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>Trancar menu agora</span>
                        </DropdownMenuItem>
                      )}

                      {showGoHub && (
                        <DropdownMenuItem
                          onClick={onGoHub}
                          data-testid="button-go-hub"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#18364a] focus:bg-[#eef9f8] gap-2.5"
                        >
                          <LayoutGrid className="w-4 h-4" style={{ color: theme.palette.primary }} />
                          <span>Trocar evento / Hub</span>
                        </DropdownMenuItem>
                      )}

                      {showClear && (
                        <DropdownMenuItem
                          disabled={isDrawing}
                          onClick={onRequestClear}
                          data-testid="button-clear-lottery"
                          className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-extrabold text-[#c74252] focus:bg-[#fdf3f4] focus:text-[#c74252] gap-2.5 data-[disabled]:opacity-45"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Limpar sorteio</span>
                        </DropdownMenuItem>
                      )}
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )
          ) : (
            <div aria-hidden="true" />
          )}
        </div>
      </div>
    </header>
  );
}
