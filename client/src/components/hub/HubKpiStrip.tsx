import type { CampaignSummary } from "@shared/campaignSchema";

interface HubKpiStripProps {
  campaigns: CampaignSummary[];
  moduleCount: number;
}

export function HubKpiStrip({ campaigns, moduleCount }: HubKpiStripProps) {
  const totalParticipants = campaigns.reduce((sum, c) => sum + c.participantCount, 0);
  const totalCheckins = campaigns.reduce((sum, c) => sum + c.checkedInCount, 0);
  const liveCount = campaigns.filter((c) => c.status === "live").length;

  const items = [
    { label: "Eventos ativos", value: campaigns.length, meta: `${liveCount} ao vivo`, tone: "text-emerald-700" },
    { label: "Inscritos", value: totalParticipants.toLocaleString("pt-BR"), meta: "Total consolidado", tone: "text-emerald-700" },
    { label: "Módulos", value: moduleCount, meta: "Liga / desliga", tone: "text-[#0D6E6E]" },
    { label: "Check-ins", value: totalCheckins.toLocaleString("pt-BR"), meta: "QR Code rápido", tone: "text-emerald-700" },
  ];

  return (
    <section aria-label="Indicadores gerais" className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3.5">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-2xl bg-white border border-[#DFDDD3] px-3.5 py-3 shadow-sm"
        >
          <div className="text-[11px] font-bold text-[#71858E]">{item.label}</div>
          <div className="font-bold text-2xl text-[#0F2933] leading-tight my-0.5 tabular-nums">
            {item.value}
          </div>
          <div className={`text-[10.5px] font-bold ${item.tone}`}>{item.meta}</div>
        </div>
      ))}
    </section>
  );
}
