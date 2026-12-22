import { resolveCampaignModules, type Campaign, type CampaignModules, type ModuleId } from "@shared/campaignSchema";

export type PanelTabId =
  | "overview"
  | "participants"
  | "cracha"
  | "buffet"
  | "programacao"
  | "sorteio"
  | "cerimonial"
  | "certificados"
  | "reports";

export interface PanelNavItem {
  id: PanelTabId;
  label: string;
  requiredModule?: ModuleId;
}

const CONDITIONAL_TABS: Array<PanelNavItem & { requiredModule: ModuleId }> = [
  { id: "cracha", label: "Crachás", requiredModule: "cracha" },
  { id: "buffet", label: "Buffet", requiredModule: "buffet" },
  { id: "programacao", label: "Programação", requiredModule: "programacao" },
  { id: "sorteio", label: "Sorteio & Nº", requiredModule: "sorteio" },
  { id: "cerimonial", label: "Cerimonial", requiredModule: "cerimonial" },
  { id: "certificados", label: "Certificados", requiredModule: "certificados" },
];

export const TAB_REQUIRED_MODULE: Partial<Record<PanelTabId, ModuleId>> = Object.fromEntries(
  CONDITIONAL_TABS.map((t) => [t.id, t.requiredModule])
);

export function getVisiblePanelTabs(modules: CampaignModules): PanelNavItem[] {
  const items: PanelNavItem[] = [
    { id: "overview", label: "Resumo" },
    { id: "participants", label: "Pessoas" },
  ];
  for (const tab of CONDITIONAL_TABS) {
    if (modules[tab.requiredModule].enabled) {
      items.push(tab);
    }
  }
  items.push({ id: "reports", label: "Relatórios" });
  return items;
}

export function isPanelTabAllowed(tab: PanelTabId, modules: CampaignModules): boolean {
  const required = TAB_REQUIRED_MODULE[tab];
  if (!required) return true;
  return modules[required].enabled;
}

export interface PanelKpiItem {
  label: string;
  value: string | number;
  hint: string;
  tone?: "ok" | "warn";
}

export function buildOverviewKpis(campaign: Campaign): PanelKpiItem[] {
  const modules = resolveCampaignModules(campaign);
  const total = campaign.participants.length;
  const checkedIn = campaign.participants.filter((p) => p.checkedIn).length;
  const pct = total > 0 ? Math.round((checkedIn / total) * 100) : 0;
  const kpis: PanelKpiItem[] = [
    { label: "Inscritos", value: total, hint: campaign.maxCapacity ? `${Math.round((total / campaign.maxCapacity) * 100)}% vagas` : "Total", tone: "ok" },
    { label: "Check-ins", value: checkedIn, hint: `${pct}% presentes`, tone: "ok" },
  ];

  if (modules.buffet.enabled) {
    const allergies = campaign.participants.filter((p) => p.possuiAlergia || p.restricaoAlimentar?.trim()).length;
    kpis.push({ label: "Dietas / Alerg.", value: allergies, hint: allergies > 0 ? "Atenção cozinha" : "Sem alertas", tone: allergies > 0 ? "warn" : "ok" });
  } else if (modules.acessibilidade.enabled) {
    const lbiCount = campaign.participants.filter((p) => (p.acessibilidade?.items?.length ?? 0) > 0).length;
    kpis.push({ label: "Demandas LBI", value: lbiCount, hint: "Atendimento especial", tone: "ok" });
  } else {
    kpis.push({ label: "Pendentes", value: Math.max(0, total - checkedIn), hint: "Aguardando QR", tone: "ok" });
  }

  if (modules.sorteio.enabled) {
    const prizesTotal = campaign.prizes.reduce((acc, p) => acc + p.quantity, 0);
    kpis.push({ label: "Brindes", value: prizesTotal, hint: `${campaign.luckyNumbers?.length ?? 0} nº sorte`, tone: "ok" });
  } else if (modules.certificados.enabled) {
    const issued = campaign.certificates?.length ?? 0;
    kpis.push({ label: "Certificados", value: issued, hint: `Mín. ${modules.certificados.minAttendancePercent}%`, tone: "ok" });
  } else if (modules.nps.enabled) {
    const responses = campaign.npsResponses ?? [];
    const avg = responses.length > 0 ? (responses.reduce((s, r) => s + r.score, 0) / responses.length).toFixed(1) : "—";
    kpis.push({ label: "Nota NPS", value: avg, hint: `${responses.length} respostas`, tone: "ok" });
  } else {
    kpis.push({ label: "Módulos", value: Object.values(modules).filter((m) => m.enabled).length, hint: "Ativos", tone: "ok" });
  }
  return kpis;
}

export function buildReadinessChecklist(campaign: Campaign): Array<{ ok: boolean; label: string }> {
  const modules = resolveCampaignModules(campaign);
  const items: Array<{ ok: boolean; label: string }> = [
    { ok: modules.inscricao.enabled, label: "Inscrição dinâmica + LGPD" },
    { ok: modules.checkin.enabled, label: "Check-in QR operacional" },
  ];
  if (modules.buffet.enabled) items.push({ ok: (campaign.buffetShifts?.length ?? 0) > 0, label: "Turnos do buffet configurados" });
  if (modules.cracha.enabled) items.push({ ok: campaign.participants.some((p) => p.badgeCode), label: "Credenciais geradas" });
  if (modules.sorteio.enabled) items.push({ ok: campaign.prizes.length > 0, label: "Brindes cadastrados no sorteio" });
  if (modules.programacao.enabled) items.push({ ok: (campaign.sessions?.length ?? 0) > 0, label: "Sessões / salas publicadas" });
  if (modules.cerimonial.enabled) items.push({ ok: (campaign.ceremonialAuthorities?.length ?? 0) > 0, label: "Mesa diretora definida" });
  if (modules.certificados.enabled) items.push({ ok: true, label: `Certificado (${modules.certificados.workloadHours}h)` });
  return items;
}
