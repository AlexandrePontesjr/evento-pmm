import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft, Loader2, LogOut, Plus, RefreshCw, Search, Wifi, WifiOff, X } from "lucide-react";
import { resolveCampaignModules } from "@shared/campaignSchema";
import LoginPage from "@/pages/LoginPage";
import { useAuth } from "@/contexts/AuthContext";
import { resetThemeToDefault } from "@/contexts/CampaignContext";
import type { StatusFilter } from "./checkin/checkinHelpers";
import type { SocketConnectionStatus } from "@/hooks/use-campaign-socket";
import type { ParticipantStats } from "./participants-control/participantsControlHelpers";
import { useParticipantsControlState } from "./participants-control/useParticipantsControlState";
import { ParticipantControlRow } from "./participants-control/ParticipantControlRow";
import { AddParticipantDrawer } from "./participants-control/AddParticipantDrawer";

function WsStatusBadge({ status }: { status: SocketConnectionStatus }) {
  const connected = status === "connected";
  return (
    <span
      data-testid="control-ws-status"
      title={connected ? "Atualização em tempo real ativa" : "Reconectando..."}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold border shrink-0 ${
        connected
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-amber-50 text-amber-700 border-amber-200"
      }`}
    >
      {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
      <span className="hidden sm:inline">{connected ? "Ao vivo" : "Sync"}</span>
    </span>
  );
}

function ControlHeader({
  campaignName, wsStatus, refreshing, onBack, onRefresh, onLogout,
}: {
  campaignName: string;
  wsStatus: SocketConnectionStatus;
  refreshing: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onLogout: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 safe-top">
      <div className="max-w-3xl mx-auto px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" onClick={onBack} aria-label="Voltar" className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center shrink-0">
            <ArrowLeft className="w-4 h-4 text-slate-700" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{campaignName}</h1>
              <WsStatusBadge status={wsStatus} />
            </div>
            <p className="text-[11px] font-semibold text-slate-500 truncate">Controle de Check-in</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={onRefresh} disabled={refreshing} aria-label="Atualizar lista" className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center">
            <RefreshCw className={`w-4 h-4 text-slate-700 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <button type="button" onClick={onLogout} data-testid="button-control-logout" aria-label="Sair" className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-700">
            <LogOut className="w-3.5 h-3.5" /><span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function StatsSummaryStrip({
  stats, statusFilter, onSelectStatus,
}: {
  stats: ParticipantStats;
  statusFilter: StatusFilter;
  onSelectStatus: (next: StatusFilter) => void;
}) {
  const items: Array<{ id: StatusFilter; label: string; value: number; activeCls: string }> = [
    { id: "all", label: "Todos", value: stats.total, activeCls: "border-slate-900 bg-slate-900 text-white" },
    { id: "confirmed", label: "Presentes", value: stats.checkedIn, activeCls: "border-emerald-600 bg-emerald-600 text-white" },
    { id: "pending", label: "Pendentes", value: stats.pending, activeCls: "border-amber-500 bg-amber-500 text-white" },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {items.map((item) => {
          const active = statusFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectStatus(item.id)}
              data-testid={`control-stat-${item.id}`}
              className={`rounded-xl border px-2.5 py-2 text-center transition active:scale-[0.97] ${
                active ? item.activeCls : "border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100"
              }`}
            >
              <div className="text-lg sm:text-xl font-extrabold leading-tight">{item.value}</div>
              <div className={`text-[11px] font-bold ${active ? "text-white/90" : "text-slate-500"}`}>{item.label}</div>
            </button>
          );
        })}
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
          <span>Progresso de presença</span>
          <span className="text-emerald-700 font-extrabold">{stats.percent}%</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${stats.percent}%` }} />
        </div>
      </div>
    </section>
  );
}

interface ControlSearchBarProps {
  query: string;
  setQuery: (v: string) => void;
  sectorFilter: string;
  setSectorFilter: (v: string) => void;
  sectors: string[];
  filteredCount: number;
  totalCount: number;
}

function ControlSearchBar({ query, setQuery, sectorFilter, setSectorFilter, sectors, filteredCount, totalCount }: ControlSearchBarProps) {
  return (
    <div className="sticky top-[57px] z-20 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 py-2 bg-[#f4f7fa]/95 backdrop-blur-md space-y-1.5">
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar nome ou #..."
            data-testid="input-control-search"
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm font-semibold text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#1e7880]/25 focus:border-[#1e7880]"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {sectors.length >= 2 && (
          <select value={sectorFilter} onChange={(e) => setSectorFilter(e.target.value)} aria-label="Filtrar por setor" data-testid="select-control-sector-filter" className="max-w-[140px] min-h-[44px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900 shadow-sm">
            <option value="all">Todos setores</option>
            {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
      </div>
      <div className="text-[11px] font-semibold text-slate-500 px-1">Exibindo {filteredCount} de {totalCount} participante(s)</div>
    </div>
  );
}

function ControlEmptyOrMissing({ state, onBack }: { state: ReturnType<typeof useParticipantsControlState>; onBack: () => void }) {
  if (state.loading) {
    return (
      <div className="min-h-[100dvh] bg-[#f4f7fa] flex items-center justify-center gap-2 text-sm font-bold text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-[#1e7880]" />Carregando participantes...
      </div>
    );
  }
  return (
    <div className="min-h-[100dvh] bg-[#f4f7fa] flex items-center justify-center p-4">
      <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-3 max-w-sm w-full">
        <p className="text-sm font-bold text-slate-800">Evento não encontrado.</p>
        <button type="button" onClick={onBack} className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-extrabold">Voltar ao Hub</button>
      </div>
    </div>
  );
}

function ParticipantsControlList({ state }: { state: ReturnType<typeof useParticipantsControlState> }) {
  const hasFilter = Boolean(state.query.trim()) || state.statusFilter !== "all" || state.sectorFilter !== "all";
  const modules = state.campaign ? resolveCampaignModules(state.campaign) : undefined;
  return (
    <div className="space-y-2">
      {state.visible.length > 0 ? state.visible.map((p) => (
        <ParticipantControlRow key={p.numero} participant={p} modules={modules} busy={state.busyNumero === p.numero} onTogglePresence={(item) => void state.togglePresence(item)} onRemove={(item) => void state.removeParticipant(item)} />
      )) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-8 text-center space-y-2.5">
          <p className="text-sm font-bold text-slate-600">Nenhum participante encontrado.</p>
          {hasFilter && (
            <button type="button" onClick={state.clearFilters} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-[#155c63]">Limpar filtros</button>
          )}
        </div>
      )}
      {state.remaining > 0 && (
        <button type="button" onClick={state.showMore} className="w-full rounded-xl border border-slate-200 bg-white hover:bg-slate-50 min-h-[44px] text-xs font-extrabold text-[#155c63] shadow-sm">
          Mostrar mais (restam {state.remaining})
        </button>
      )}
    </div>
  );
}

function ParticipantsControlBody({ slug, onLogout }: { slug: string; onLogout: () => void }) {
  const [, setLocation] = useLocation();
  const [addOpen, setAddOpen] = useState(false);
  const state = useParticipantsControlState(slug, true);

  if (state.loading || !state.campaign) return <ControlEmptyOrMissing state={state} onBack={() => setLocation("/")} />;

  return (
    <div data-testid="participants-control-page" className="min-h-[100dvh] bg-[#f4f7fa] text-slate-900 pb-28 safe-bottom">
      <ControlHeader campaignName={state.campaign.name} wsStatus={state.wsStatus} refreshing={state.refreshing} onBack={() => setLocation("/")} onRefresh={() => void state.loadCampaign(true)} onLogout={onLogout} />
      <main className="max-w-3xl mx-auto px-3.5 sm:px-5 pt-4 space-y-3">
        <StatsSummaryStrip stats={state.stats} statusFilter={state.statusFilter} onSelectStatus={state.setStatusFilter} />
        <ControlSearchBar query={state.query} setQuery={state.setQuery} sectorFilter={state.sectorFilter} setSectorFilter={state.setSectorFilter} sectors={state.sectors} filteredCount={state.filtered.length} totalCount={state.stats.total} />
        <ParticipantsControlList state={state} />
      </main>
      <button type="button" onClick={() => setAddOpen(true)} data-testid="button-control-fab-add" className="fixed right-4 bottom-5 z-30 inline-flex items-center gap-1.5 rounded-2xl bg-[#1e7880] hover:bg-[#155c63] text-white px-4 min-h-[50px] shadow-lg shadow-[#1e7880]/25 text-sm font-extrabold transition active:scale-[0.96] safe-bottom">
        <Plus className="w-5 h-5" /><span>Adicionar</span>
      </button>
      <AddParticipantDrawer open={addOpen} onOpenChange={setAddOpen} slug={slug} participants={state.participants} sectors={state.sectors} submitting={state.adding} onAdd={state.addParticipant} onCampaignUpdated={state.setCampaign} onConfirmExisting={(num) => { const found = state.participants.find((item) => item.numero === num); if (found && !found.checkedIn) void state.togglePresence(found); }} />
    </div>
  );
}

export default function ParticipantsControlPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const auth = useAuth();

  useEffect(() => {
    resetThemeToDefault();
  }, []);

  if (auth.loading) {
    return (
      <div className="min-h-[100dvh] bg-[#f4f7fa] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-slate-500" />
      </div>
    );
  }
  if (!auth.authenticated) {
    return <LoginPage />;
  }
  return (
    <ParticipantsControlBody
      slug={slug}
      onLogout={() => void auth.logout()}
    />
  );
}
