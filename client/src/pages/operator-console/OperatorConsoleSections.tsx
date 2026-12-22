import {
  ArrowLeft,
  Crown,
  Eye,
  EyeOff,
  Gift,
  Loader2,
  LogOut,
  Monitor,
  Play,
  Plus,
  QrCode,
  SlidersHorizontal,
  UserX,
  Volume2,
  VolumeX,
} from "lucide-react";
import { withBase } from "@/lib/basePath";
import type { PublicCampaign } from "@/lib/campaignApi";
import type { StageRuntimeState, OperatorCommand } from "@/hooks/use-campaign-socket";
import { getPrizeAwardedCount, type DrawRecord, type Prize, type PrizeGroup } from "@shared/campaignSchema";

export interface PrizeSectionGroup {
  key: string;
  group: PrizeGroup | null;
  prizes: Prize[];
}

export function OperatorHeader({
  slug,
  campaignName,
  status,
  connectedStages,
  onBack,
  onLogout,
}: {
  slug: string;
  campaignName: string;
  status: string;
  connectedStages: number;
  onBack: () => void;
  onLogout: () => void;
}) {
  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#dbe4e8] safe-top">
      <div className="max-w-[720px] mx-auto px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button type="button" onClick={onBack} className="min-w-[42px] min-h-[42px] rounded-xl bg-white hover:bg-[#eef3f5] border border-[#dbe4e8] flex items-center justify-center shrink-0 transition active:scale-95" title="Voltar ao Palco" aria-label="Voltar ao Palco">
            <ArrowLeft className="w-4 h-4 text-slate-800" />
          </button>
          <img src={withBase("/pmm.svg")} alt="PMM" className="h-7 w-auto shrink-0" />
          <div className="min-w-0">
            <h1 className="font-extrabold text-sm tracking-tight truncate text-slate-900">{campaignName}</h1>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full border ${status === "connected" ? "bg-[#ecfdf5] border-[#a7f3d0] text-[#065f46]" : "bg-[#fffbeb] border-[#fde68a] text-[#92400e]"}`}>
                <span className={`w-1.5 h-1.5 rounded-full bg-current ${status === "connected" ? "" : "animate-pulse"}`} />
                {status === "connected" ? "Ao vivo" : "Reconectando..."}
              </span>
              <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${connectedStages === 0 ? "bg-[#fff1f2] border-[#fecdd3] text-[#e11d48]" : "bg-[#eef3f5] border-[#dbe4e8] text-slate-700"}`}>
                <Monitor className="w-3 h-3 shrink-0" />
                {connectedStages} {connectedStages === 1 ? "telão" : "telões"}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={onLogout} data-testid="button-logout-operator" title="Sair" className="rounded-xl bg-white hover:bg-[#eef3f5] border border-[#dbe4e8] px-3 min-h-[40px] text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5 transition">
            <LogOut className="w-3.5 h-3.5 text-slate-600" /><span className="hidden sm:inline">Sair</span>
          </button>
          <button type="button" onClick={() => window.open(withBase(`/evento/${slug}?kiosk=1`), "_blank")} className="rounded-xl bg-[#eef8f8] hover:bg-[#dff1f2] border border-[#a7d7db] text-[#155c63] px-3 min-h-[40px] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition">
            <Monitor className="w-3.5 h-3.5" /><span>Telão</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export function OperatorMetricsBar({
  eligibleCount,
  checkedInCount,
  confirmedCount,
}: {
  eligibleCount: number;
  checkedInCount: number;
  confirmedCount: number;
}) {
  return (
    <section className="grid grid-cols-3 gap-2" aria-label="Métricas ao vivo">
      <div className="rounded-[14px] bg-white border border-[#dbe4e8] py-2.5 px-2 text-center shadow-sm">
        <div className="font-mono text-xl font-extrabold leading-tight tabular-nums text-slate-900">{eligibleCount}</div>
        <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Elegíveis</div>
      </div>
      <div className="rounded-[14px] bg-white border border-[#dbe4e8] py-2.5 px-2 text-center shadow-sm">
        <div className="font-mono text-xl font-extrabold leading-tight tabular-nums text-[#059669]">{checkedInCount}</div>
        <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Check-in</div>
      </div>
      <div className="rounded-[14px] bg-white border border-[#dbe4e8] py-2.5 px-2 text-center shadow-sm">
        <div className="font-mono text-xl font-extrabold leading-tight tabular-nums text-[#155c63]">{confirmedCount}</div>
        <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Sorteados</div>
      </div>
    </section>
  );
}

function ActivePrizeCard({
  activePrize,
  activeGroup,
  activePrizeAwarded,
  canSwitch,
  onSwitch,
  onQuickAdd,
}: {
  activePrize: Prize;
  activeGroup: PrizeGroup | null;
  activePrizeAwarded: number;
  canSwitch: boolean;
  onSwitch: () => void;
  onQuickAdd: () => void;
}) {
  const isMaster = activePrize.tier === "master";
  return (
    <div data-testid="operator-active-prize-card" className={`rounded-[14px] p-3 border flex items-center justify-between gap-2.5 ${isMaster ? "bg-[#fffbeb] border-[#fde68a]" : "bg-[#eef3f5] border-[#dbe4e8]"}`}>
      <div className="min-w-0">
        <div className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${isMaster ? "text-[#b45309]" : "text-[#155c63]"}`}>
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: activeGroup?.color ?? "#1e7880" }} />
          <span>Prêmio da Rodada</span>
          {isMaster && <Crown className="w-3 h-3 text-[#d9840f]" />}
        </div>
        <div className="font-extrabold text-[15px] text-slate-900 truncate mt-0.5">{activePrize.title}</div>
        {activePrize.sponsorName && <div className="text-[11.5px] font-semibold text-slate-500 truncate">Patrocínio: {activePrize.sponsorName}</div>}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-white border border-[#dbe4e8] text-slate-900 tabular-nums">{activePrizeAwarded}/{activePrize.quantity}</span>
        {canSwitch && (
          <button type="button" onClick={onSwitch} className="min-h-[36px] px-2.5 rounded-[10px] border border-[#a7d7db] bg-white hover:bg-[#eef8f8] text-[#155c63] text-xs font-extrabold transition">Trocar</button>
        )}
        <button type="button" onClick={onQuickAdd} data-testid="button-operator-quick-add-prize" title="Adicionar brinde rápido" className="min-h-[36px] px-2.5 rounded-[10px] bg-[#1e7880] hover:bg-[#155c63] text-white text-xs font-extrabold inline-flex items-center gap-1 transition">
          <Plus className="w-3.5 h-3.5" /><span className="hidden sm:inline">Brinde</span>
        </button>
      </div>
    </div>
  );
}

export function OperatorHeroCard(props: {
  showPrizeDisplay: boolean;
  activePrize: Prize | null;
  activeGroup: PrizeGroup | null;
  activePrizeAwarded: number;
  prizesCount: number;
  stageBusy: boolean;
  isBusyAction: boolean;
  drawDisabled: boolean;
  connectedStages: number;
  activePrizeExhausted: boolean;
  eligibleCount: number;
  onSwitchPrize: () => void;
  onQuickAdd: () => void;
  onDraw: () => void;
}) {
  const { stageBusy, isBusyAction, drawDisabled, connectedStages, activePrizeExhausted, eligibleCount } = props;
  const label = stageBusy || isBusyAction ? "SORTEANDO..." : connectedStages === 0 ? "ABRA O TELÃO PRIMEIRO" : activePrizeExhausted ? "PRÊMIO ESGOTADO" : eligibleCount === 0 ? "SEM ELEGÍVEIS" : "SORTEAR";
  const btnCls = stageBusy || isBusyAction ? "bg-gradient-to-b from-[#27949e] to-[#1e7880] border border-[#155c63] text-white shadow-md text-lg" : drawDisabled ? "bg-[#e2e8f0] border border-[#cbd5e1] text-slate-500 cursor-not-allowed text-sm" : "bg-gradient-to-b from-[#ffbe4d] to-[#f6a429] border border-[#e08d12] text-slate-900 shadow-lg hover:brightness-[1.03] text-xl";
  return (
    <section className="rounded-[20px] bg-white border border-[#dbe4e8] p-3.5 shadow-md space-y-3">
      {props.showPrizeDisplay && props.activePrize && (
        <ActivePrizeCard activePrize={props.activePrize} activeGroup={props.activeGroup} activePrizeAwarded={props.activePrizeAwarded} canSwitch={props.prizesCount > 1} onSwitch={props.onSwitchPrize} onQuickAdd={props.onQuickAdd} />
      )}
      {props.showPrizeDisplay && !props.activePrize && (
        <div className="rounded-[14px] p-3 border border-dashed border-[#cbd5e1] bg-[#f8fafc] flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-600">Nenhum brinde ativo na rodada</span>
          <button type="button" onClick={props.onQuickAdd} data-testid="button-operator-quick-add-prize" className="min-h-[36px] px-3 rounded-[10px] bg-[#1e7880] hover:bg-[#155c63] text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition">
            <Plus className="w-3.5 h-3.5" /><span>Brinde rápido</span>
          </button>
        </div>
      )}
      <button type="button" onClick={props.onDraw} disabled={drawDisabled} data-testid="button-operator-draw" className={`w-full min-h-[72px] rounded-[18px] px-4 font-extrabold tracking-wide flex items-center justify-center gap-2.5 transition active:scale-[0.985] ${btnCls}`}>
        {stageBusy || isBusyAction ? <Loader2 className="w-6 h-6 animate-spin shrink-0" /> : connectedStages === 0 ? <Monitor className="w-5 h-5 shrink-0" /> : <Play className="w-6 h-6 fill-current shrink-0" />}
        <span>{label}</span>
      </button>
    </section>
  );
}

export function LastWinnerCard({
  lastConfirmed,
  showPrizeDisplay,
  disabled,
  onMarkAbsent,
}: {
  lastConfirmed: DrawRecord;
  showPrizeDisplay: boolean;
  disabled: boolean;
  onMarkAbsent: () => void;
}) {
  return (
    <section className="rounded-[16px] bg-white border border-[#dbe4e8] border-l-4 border-l-[#f6a429] p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#d9840f]">Último Ganhador</div>
        <div className="font-extrabold text-[15px] text-slate-900 truncate mt-0.5">#{lastConfirmed.participantNumero} · {lastConfirmed.participantNome}</div>
        {showPrizeDisplay && lastConfirmed.prizeTitle && <div className="text-xs font-semibold text-slate-500 truncate">{lastConfirmed.prizeTitle}</div>}
      </div>
      <button type="button" disabled={disabled} onClick={onMarkAbsent} className="w-full sm:w-auto min-h-[44px] px-3.5 rounded-xl bg-[#fff1f2] hover:bg-[#ffe4e6] border border-[#fecdd3] text-[#e11d48] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-45 transition">
        <UserX className="w-4 h-4" /><span>Ausente / Re-sortear</span>
      </button>
    </section>
  );
}

function PrizeRowItem({
  prize,
  awarded,
  selected,
  onSelect,
}: {
  prize: Prize;
  awarded: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const exhausted = awarded >= prize.quantity;
  const cls = exhausted
    ? "bg-[#eef3f5] border-[#dbe4e8] opacity-50 cursor-not-allowed"
    : prize.tier === "master"
      ? selected ? "bg-gradient-to-r from-[#fffbeb] to-white border-[#d9840f] ring-1 ring-[#d9840f]" : "bg-gradient-to-r from-[#fffbeb] to-white border-[#fde68a] hover:border-[#d9840f]"
      : selected ? "bg-[#eef8f8] border-[#1e7880] ring-1 ring-[#1e7880]" : "bg-white border-[#dbe4e8] hover:border-[#a7d7db]";
  return (
    <button type="button" disabled={exhausted} onClick={onSelect} className={`w-full min-h-[58px] px-3 py-2.5 rounded-[14px] border text-left flex items-center justify-between gap-2.5 transition ${cls}`}>
      <div className="min-w-0">
        <div className="font-extrabold text-[13.5px] text-slate-900 flex items-center gap-1.5">
          {prize.tier === "master" && <Crown className="w-3.5 h-3.5 text-[#d9840f] shrink-0" />}
          <span className="truncate">{prize.title}</span>
        </div>
        {prize.sponsorName && <div className="text-[11px] font-semibold text-slate-500 truncate mt-0.5">Patrocínio: {prize.sponsorName}</div>}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {exhausted && <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-slate-200 text-slate-600">Esgotado</span>}
        <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-white border border-[#dbe4e8] text-slate-800 tabular-nums">{awarded}/{prize.quantity}</span>
      </div>
    </button>
  );
}

function PrizeGroupFilterChips({
  groupedPrizes,
  prizeGroupFilter,
  setPrizeGroupFilter,
  draws,
  totalPrizesAwarded,
  totalPrizesQty,
}: {
  groupedPrizes: PrizeSectionGroup[];
  prizeGroupFilter: string;
  setPrizeGroupFilter: (v: string) => void;
  draws: DrawRecord[];
  totalPrizesAwarded: number;
  totalPrizesQty: number;
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1">
      <button type="button" onClick={() => setPrizeGroupFilter("all")} className={`min-h-[36px] px-3 rounded-full text-xs font-bold border whitespace-nowrap transition ${prizeGroupFilter === "all" ? "bg-[#1e7880] border-[#1e7880] text-white" : "bg-[#eef3f5] border-[#dbe4e8] text-slate-800 hover:border-slate-300"}`}>
        Todos ({totalPrizesAwarded}/{totalPrizesQty})
      </button>
      {groupedPrizes.map((sec) => {
        const secAw = sec.prizes.reduce((sum, p) => sum + getPrizeAwardedCount(p.id, draws), 0);
        const secTot = sec.prizes.reduce((sum, p) => sum + p.quantity, 0);
        const isSelected = prizeGroupFilter === sec.key;
        return (
          <button key={sec.key} type="button" onClick={() => setPrizeGroupFilter(sec.key)} className={`min-h-[36px] px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 whitespace-nowrap transition ${isSelected ? "bg-[#1e7880] border-[#1e7880] text-white" : "bg-[#eef3f5] border-[#dbe4e8] text-slate-800 hover:border-slate-300"}`}>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: isSelected ? "#ffffff" : sec.group?.color ?? "#64748b" }} />
            <span>{sec.group ? sec.group.name : "Sem grupo"} ({secAw}/{secTot})</span>
          </button>
        );
      })}
    </div>
  );
}

function PrizesTabHeader({ showPrizeDisplay, onQuickAdd, sendCommand }: { showPrizeDisplay: boolean; onQuickAdd: () => void; sendCommand: (cmd: OperatorCommand) => void }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onQuickAdd} className="min-h-[40px] px-3.5 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition">
          <Plus className="w-4 h-4" /><span>Brinde rápido</span>
        </button>
        <button type="button" onClick={() => sendCommand({ action: "TOGGLE_PRIZE_DISPLAY" })} className={`min-h-[40px] px-3 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition ${showPrizeDisplay ? "bg-[#eef8f8] border-[#a7d7db] text-[#155c63]" : "bg-[#fff1f2] border-[#fecdd3] text-[#e11d48]"}`}>
          {showPrizeDisplay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{showPrizeDisplay ? "Visível no telão" : "Oculto no telão"}</span>
        </button>
      </div>
      {!showPrizeDisplay && (
        <div className="rounded-xl bg-[#fffbeb] border border-[#fde68a] px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#92400e]">
          <span>Brindes ocultos no telão e no controle.</span>
          <button type="button" onClick={() => sendCommand({ action: "TOGGLE_PRIZE_DISPLAY", visible: true })} className="font-extrabold underline shrink-0">Mostrar</button>
        </div>
      )}
    </>
  );
}

export function OperatorPrizesTab(props: {
  campaign: PublicCampaign;
  activePrize: Prize | null;
  showPrizeDisplay: boolean;
  orderedGroups: PrizeGroup[];
  groupedPrizes: PrizeSectionGroup[];
  visiblePrizeSections: PrizeSectionGroup[];
  prizeGroupFilter: string;
  setPrizeGroupFilter: (v: string) => void;
  totalPrizesAwarded: number;
  totalPrizesQty: number;
  onQuickAdd: () => void;
  sendCommand: (cmd: OperatorCommand) => void;
}) {
  const { campaign, activePrize, orderedGroups, groupedPrizes, visiblePrizeSections } = props;
  return (
    <div className="p-3.5 space-y-3">
      <PrizesTabHeader showPrizeDisplay={props.showPrizeDisplay} onQuickAdd={props.onQuickAdd} sendCommand={props.sendCommand} />
      {campaign.prizes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-6 text-center space-y-2.5">
          <Gift className="w-7 h-7 text-[#1e7880] mx-auto" />
          <p className="text-xs font-bold text-slate-600">Nenhum brinde cadastrado ainda. Adicione agora mesmo durante o evento.</p>
          <button type="button" onClick={props.onQuickAdd} className="min-h-[40px] px-4 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition">
            <Plus className="w-4 h-4" /><span>Adicionar primeiro brinde</span>
          </button>
        </div>
      ) : (
        <>
          {orderedGroups.length > 0 && groupedPrizes.length > 1 && (
            <PrizeGroupFilterChips groupedPrizes={groupedPrizes} prizeGroupFilter={props.prizeGroupFilter} setPrizeGroupFilter={props.setPrizeGroupFilter} draws={campaign.draws} totalPrizesAwarded={props.totalPrizesAwarded} totalPrizesQty={props.totalPrizesQty} />
          )}
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-0.5">
            {visiblePrizeSections.map((section) => (
              <div key={section.key} className="space-y-2">
                {section.prizes.map((prize) => (
                  <PrizeRowItem key={prize.id} prize={prize} awarded={getPrizeAwardedCount(prize.id, campaign.draws)} selected={activePrize?.id === prize.id} onSelect={() => props.sendCommand({ action: "SELECT_PRIZE", prizeId: prize.id })} />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function OperatorStageTab({
  runtime,
  showPrizeDisplay,
  showStageControls,
  sendCommand,
}: {
  runtime: StageRuntimeState;
  showPrizeDisplay: boolean;
  showStageControls: boolean;
  sendCommand: (cmd: OperatorCommand) => void;
}) {
  return (
    <div className="p-3.5 grid grid-cols-2 gap-2.5">
      <button type="button" onClick={() => sendCommand({ action: "TOGGLE_QR_OVERLAY" })} className={`min-h-[104px] p-3.5 rounded-2xl border-[1.5px] flex flex-col items-center justify-center gap-1.5 text-center transition active:scale-[0.98] ${runtime.showQrOverlay ? "bg-[#ecfdf5] border-[#059669] text-[#065f46]" : "bg-white border-[#dbe4e8] text-slate-800 hover:bg-[#f8fafc]"}`}>
        <QrCode className="w-6 h-6 shrink-0" />
        <span className="text-[13px] font-extrabold">{runtime.showQrOverlay ? "Ocultar QR no Telão" : "Exibir QR Check-in"}</span>
        <span className="text-[11px] font-bold opacity-80">{runtime.showQrOverlay ? "Visível no telão" : "Oculto no telão"}</span>
      </button>
      <button type="button" onClick={() => sendCommand({ action: "TOGGLE_VOICE" })} className={`min-h-[104px] p-3.5 rounded-2xl border-[1.5px] flex flex-col items-center justify-center gap-1.5 text-center transition active:scale-[0.98] ${runtime.isVoiceEnabled ? "bg-[#eef8f8] border-[#1e7880] text-[#155c63]" : "bg-[#fff1f2] border-[#fecdd3] text-[#e11d48]"}`}>
        {runtime.isVoiceEnabled ? <Volume2 className="w-6 h-6 shrink-0" /> : <VolumeX className="w-6 h-6 shrink-0" />}
        <span className="text-[13px] font-extrabold">{runtime.isVoiceEnabled ? "Voz Ativada" : "Voz Mutada"}</span>
        <span className="text-[11px] font-bold opacity-80">{runtime.isVoiceEnabled ? "Locução liberada" : "Áudio silenciado"}</span>
      </button>
      <button type="button" onClick={() => sendCommand({ action: "TOGGLE_PRIZE_DISPLAY" })} data-testid="button-operator-toggle-prize-display" className={`min-h-[104px] p-3.5 rounded-2xl border-[1.5px] flex flex-col items-center justify-center gap-1.5 text-center transition active:scale-[0.98] ${showPrizeDisplay ? "bg-[#eef8f8] border-[#1e7880] text-[#155c63]" : "bg-[#fff1f2] border-[#fecdd3] text-[#e11d48]"}`}>
        {showPrizeDisplay ? <Eye className="w-6 h-6 shrink-0" /> : <EyeOff className="w-6 h-6 shrink-0" />}
        <span className="text-[13px] font-extrabold">{showPrizeDisplay ? "Ocultar Brindes" : "Exibir Brindes"}</span>
        <span className="text-[11px] font-bold opacity-80">{showPrizeDisplay ? "Visível no telão e controle" : "Oculto no telão e controle"}</span>
      </button>
      <button type="button" onClick={() => sendCommand({ action: "TOGGLE_STAGE_CONTROLS" })} data-testid="button-operator-toggle-stage-controls" className={`min-h-[104px] p-3.5 rounded-2xl border-[1.5px] flex flex-col items-center justify-center gap-1.5 text-center transition active:scale-[0.98] ${showStageControls ? "bg-[#eef8f8] border-[#1e7880] text-[#155c63]" : "bg-[#fff1f2] border-[#fecdd3] text-[#e11d48]"}`}>
        {showStageControls ? <SlidersHorizontal className="w-6 h-6 shrink-0" /> : <EyeOff className="w-6 h-6 shrink-0" />}
        <span className="text-[13px] font-extrabold">{showStageControls ? "Ocultar Botões" : "Exibir Botões"}</span>
        <span className="text-[11px] font-bold opacity-80">{showStageControls ? "Volume, cadeado, sortear e ausente" : "Botões ocultos no telão"}</span>
      </button>
    </div>
  );
}

export function OperatorVoiceTab({
  customMsg,
  setCustomMsg,
  recentLogs,
  onAnnounce,
}: {
  customMsg: string;
  setCustomMsg: (v: string) => void;
  recentLogs: Array<{ time: string; text: string }>;
  onAnnounce: (kind: "opening" | "closing" | "custom", text?: string) => void;
}) {
  return (
    <div className="p-3.5 space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onAnnounce("opening")} className="min-h-[46px] px-2.5 rounded-xl bg-[#eef3f5] hover:bg-[#eef8f8] border border-[#dbe4e8] hover:border-[#a7d7db] text-slate-900 hover:text-[#155c63] text-xs font-extrabold transition">Fala de Abertura</button>
        <button type="button" onClick={() => onAnnounce("closing")} className="min-h-[46px] px-2.5 rounded-xl bg-[#eef3f5] hover:bg-[#eef8f8] border border-[#dbe4e8] hover:border-[#a7d7db] text-slate-900 hover:text-[#155c63] text-xs font-extrabold transition">Fala de Encerramento</button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); const cleaned = customMsg.trim(); if (!cleaned) return; onAnnounce("custom", cleaned); setCustomMsg(""); }} className="flex gap-2">
        <input type="text" value={customMsg} onChange={(e) => setCustomMsg(e.target.value)} placeholder="Falar recado ao vivo no telão..." className="flex-1 min-h-[46px] rounded-xl bg-white border border-[#dbe4e8] px-3 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e7880]/30 focus:border-[#1e7880]" />
        <button type="submit" disabled={!customMsg.trim()} className="min-h-[46px] px-4 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white text-xs font-extrabold disabled:opacity-45 shrink-0 transition">Falar</button>
      </form>
      {recentLogs.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {recentLogs.map((item, idx) => (
            <div key={`${item.time}-${idx}`} className="text-[11.5px] font-semibold text-slate-600 bg-[#eef3f5] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2">
              <span className="truncate">{item.text}</span>
              <span className="font-mono text-[11px] text-slate-500 shrink-0">{item.time}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OperatorStatusFooter({
  campaignName,
  showQrOverlay,
  isVoiceEnabled,
  showPrizeDisplay,
  showStageControls,
}: {
  campaignName: string;
  showQrOverlay: boolean;
  isVoiceEnabled: boolean;
  showPrizeDisplay: boolean;
  showStageControls: boolean;
}) {
  const pill = (on: boolean, okLabel: string, offLabel: string, offNeutral = false) => (
    <span className={`px-2.5 py-0.5 rounded-full border ${on ? "bg-[#ecfdf5] border-[#a7f3d0] text-[#065f46]" : offNeutral ? "bg-[#eef3f5] border-[#dbe4e8] text-slate-700" : "bg-[#fff1f2] border-[#fecdd3] text-[#e11d48]"}`}>
      {on ? okLabel : offLabel}
    </span>
  );
  return (
    <footer className="fixed bottom-0 left-0 right-0 z-20 bg-white/95 backdrop-blur-md border-t border-[#dbe4e8] px-3.5 py-2 safe-bottom">
      <div className="max-w-[720px] mx-auto flex items-center justify-between gap-2 text-[11.5px] font-bold text-slate-500">
        <span className="hidden sm:inline truncate">{campaignName}</span>
        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 w-full sm:w-auto">
          {pill(showQrOverlay, "QR: Visível", "QR: Oculto", true)}
          {pill(isVoiceEnabled, "Voz: Ativa", "Voz: Mutada")}
          {pill(showPrizeDisplay, "Brinde: Visível", "Brinde: Oculto")}
          {pill(showStageControls, "Botões: Visíveis", "Botões: Ocultos")}
        </div>
      </div>
    </footer>
  );
}

export function ConfirmAbsentModal({
  lastConfirmed,
  isBusyAction,
  onCancel,
  onConfirm,
}: {
  lastConfirmed: DrawRecord;
  isBusyAction: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-[#f1f5f9]/85 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="absent-modal-title">
      <div className="w-full max-w-sm rounded-[22px] bg-white border border-[#dbe4e8] shadow-2xl p-5 space-y-4">
        <h2 id="absent-modal-title" className="font-extrabold text-lg text-slate-900">Confirmar Ausência?</h2>
        <p className="text-xs font-medium text-slate-600 leading-relaxed">
          Marcar <strong className="text-slate-900">#{lastConfirmed.participantNumero} {lastConfirmed.participantNome}</strong> como ausente? O prêmio voltará para re-sorteio imediato.
        </p>
        <div className="flex items-center justify-end gap-2">
          <button type="button" disabled={isBusyAction} onClick={onCancel} className="min-h-[42px] px-4 rounded-xl border border-[#dbe4e8] bg-white hover:bg-[#eef3f5] text-xs font-extrabold text-slate-700 transition">Cancelar</button>
          <button type="button" disabled={isBusyAction} onClick={onConfirm} className="min-h-[42px] px-4 rounded-xl bg-[#e11d48] hover:bg-[#be123c] text-white text-xs font-extrabold disabled:opacity-50 transition">
            {isBusyAction ? "Registrando..." : "Marcar Ausente"}
          </button>
        </div>
      </div>
    </div>
  );
}
