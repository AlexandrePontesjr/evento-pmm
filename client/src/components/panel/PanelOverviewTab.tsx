import { Check, Clock } from "lucide-react";
import { resolveCampaignModules, type Campaign } from "@shared/campaignSchema";
import { buildOverviewKpis, buildReadinessChecklist, type PanelTabId } from "./panelNavigation";

interface PanelOverviewTabProps {
  campaign: Campaign;
  onSelectTab: (tab: PanelTabId) => void;
  onNavigate: (path: string) => void;
}

function QuickActionsCard({
  campaign,
  onSelectTab,
  onNavigate,
}: PanelOverviewTabProps) {
  const modules = resolveCampaignModules(campaign);
  const slug = campaign.slug;
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2.5 shadow-sm">
      <h2 className="text-sm font-extrabold text-[#0F2933]">Ações rápidas</h2>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => onSelectTab("participants")} className="min-h-[44px] rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white text-xs font-bold px-3 transition">Participantes & Check-in</button>
        <button type="button" onClick={() => onNavigate(`/evento/${slug}/estudio`)} className="min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] text-xs font-bold px-3 text-[#0F2933] transition">Estúdio Visual & Tema</button>
        {modules.inscricao.enabled && <button type="button" onClick={() => onNavigate(`/evento/${slug}/portal`)} className="min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] text-xs font-bold px-3 text-[#0F2933] transition">Abrir Portal do Participante</button>}
        {modules.buffet.enabled && <button type="button" onClick={() => onSelectTab("buffet")} className="min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold px-3">Mapa do Buffet & Alergias</button>}
        {modules.cracha.enabled && <button type="button" onClick={() => onSelectTab("cracha")} className="min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold px-3">Estúdio de Crachás</button>}
        {modules.sorteio.enabled && <button type="button" onClick={() => onNavigate(`/evento/${slug}`)} className="min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold px-3">Palco 3D do Sorteio</button>}
        <button type="button" onClick={() => onSelectTab("reports")} className="min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold px-3">Relatórios Dinâmicos</button>
      </div>
    </div>
  );
}

export function PanelOverviewTab({ campaign, onSelectTab, onNavigate }: PanelOverviewTabProps) {
  const kpis = buildOverviewKpis(campaign);
  const checklist = buildReadinessChecklist(campaign);
  const modules = resolveCampaignModules(campaign);
  const lbiCount = campaign.participants.filter((p) => (p.acessibilidade?.items?.length ?? 0) > 0).length;

  return (
    <div className="space-y-4">
      <div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Painel Modular</span>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0F2933] leading-tight">{campaign.name}</h1>
        <p className="text-xs text-[#4E636C] mt-0.5">
          {[campaign.eventDate, campaign.eventLocation].filter(Boolean).join(" · ") || "Use o botão Módulos para adaptar o evento ao vivo."}
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3.5">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl bg-white border border-[#DFDDD3] p-3.5 shadow-sm">
            <div className="text-[11px] font-bold text-[#71858E]">{k.label}</div>
            <div className="text-2xl font-bold text-[#0F2933] leading-tight my-0.5 tabular-nums">{k.value}</div>
            <div className={`text-[10.5px] font-bold ${k.tone === "warn" ? "text-rose-600" : "text-emerald-700"}`}>{k.hint}</div>
          </div>
        ))}
      </div>

      {modules.acessibilidade.enabled && (
        <div className="rounded-2xl bg-[#EFEEF9] border border-[#D4D0F2] px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-[#3D368C]">
          <span>Demandas de Acessibilidade (LBI) registradas</span>
          <span className="font-mono text-sm">{lbiCount}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr] gap-3.5">
        <ReadinessCard checklist={checklist} />
        <QuickActionsCard campaign={campaign} onSelectTab={onSelectTab} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

function ReadinessCard({ checklist }: { checklist: Array<{ ok: boolean; label: string }> }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-[#0F2933]">Prontidão operacional</h2>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2F2] text-[#0D6E6E]">Auto</span>
      </div>
      <div className="divide-y divide-[#DFDDD3]">
        {checklist.map((item) => (
          <div key={item.label} className="py-2.5 flex items-center gap-2.5 text-xs font-semibold text-[#0F2933]">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${item.ok ? "bg-[#E5F4EE] text-[#177E5B]" : "bg-[#FBF1E4] text-[#C9761F]"}`}>
              {item.ok ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
            </span>
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
