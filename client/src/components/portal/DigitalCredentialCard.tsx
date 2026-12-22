import { QrSvgCode } from "./QrSvgCode";

export interface CredentialPayload {
  campaign: {
    slug: string;
    name: string;
    eventDate?: string;
    eventLocation?: string;
    primaryColor: string;
    modules: import("@shared/campaignSchema").CampaignModules;
  };
  participant: {
    numero: number;
    nome: string;
    setor?: string;
    cargo?: string;
    categoria: string;
    mesa?: string;
    badgeCode: string;
    checkedIn: boolean;
    numeroSorte?: string;
    luckyStatus?: string;
    kit?: { tamanhoBlusa?: string; modelagemBlusa?: string; retirado: boolean };
    vouchers?: Array<{ id: string; code: string; shiftId: string; shiftName: string; used: boolean; usedAt?: string }>;
    acompanhantes?: Array<{ id: string; nome: string; categoria: string; checkedIn: boolean }>;
    certificado?: { code: string; workloadHours: number };
  };
}

export function DigitalCredentialCard({ data }: { data: CredentialPayload }) {
  const { campaign, participant: p } = data;
  const sub = [p.setor, p.mesa ? `Mesa ${p.mesa}` : ""].filter(Boolean).join(" · ") || "Participante";
  return (
    <div className="rounded-3xl bg-white border border-[#DFDDD3] overflow-hidden text-center shadow-md">
      <div className="p-5 text-white" style={{ background: `linear-gradient(140deg, ${campaign.primaryColor || "#0D6E6E"}, #0F2933)` }}>
        <span className="inline-block font-mono text-[9.5px] font-bold tracking-widest uppercase bg-white/20 px-2.5 py-1 rounded-full">
          {p.categoria} · {p.checkedIn ? "CONFIRMADO" : "INSCRITO"}
        </span>
        <div className="text-xl font-bold mt-2">{p.nome}</div>
        <div className="text-xs opacity-85 mt-0.5">{sub}</div>
      </div>
      <div className="p-5 flex flex-col items-center gap-2">
        <div className="p-2.5 rounded-2xl border border-[#DFDDD3] bg-white">
          <QrSvgCode value={p.badgeCode} size={140} />
        </div>
        <div className="font-mono text-[11px] font-bold text-[#71858E]">{p.badgeCode}</div>
      </div>
    </div>
  );
}

function VoucherListCard({ vouchers }: { vouchers: NonNullable<CredentialPayload["participant"]["vouchers"]> }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2 shadow-sm">
      <h3 className="text-sm font-extrabold text-[#0F2933]">Vouchers de Buffet</h3>
      {vouchers.map((v) => (
        <div key={v.id} className="rounded-xl bg-[#F4F3EE] p-3 flex items-center justify-between gap-2 text-xs font-bold">
          <div>
            <div className="text-[#0F2933]">{v.shiftName}</div>
            <div className="font-mono text-[10px] text-[#71858E]">{v.code}</div>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-[10.5px] ${v.used ? "bg-[#E5F4EE] text-[#177E5B]" : "bg-[#FBF1E4] text-[#9C5A12]"}`}>
            {v.used ? "✓ Utilizado" : "Disponível"}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CredentialConditionalCards({ data }: { data: CredentialPayload }) {
  const { participant: p, campaign } = data;
  const { modules } = campaign;
  return (
    <div className="space-y-3">
      {modules.sorteio.enabled && p.numeroSorte && (
        <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-1.5 shadow-sm">
          <h3 className="text-sm font-extrabold text-[#0F2933]">Meu Número da Sorte</h3>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#E3F2F2] border border-dashed border-[#0D6E6E] p-3">
            <div>
              <span className="block font-mono text-[9.5px] font-bold text-[#0D6E6E]">VÁLIDO NO PALCO</span>
              <strong className="font-mono text-2xl font-bold text-[#0F2933] tracking-wider">{p.numeroSorte}</strong>
            </div>
            <span className="text-[10.5px] font-bold px-2.5 py-1 rounded-full bg-[#E5F4EE] text-[#177E5B] uppercase">{p.luckyStatus || "gerado"}</span>
          </div>
        </div>
      )}
      {modules.buffet.enabled && p.vouchers && p.vouchers.length > 0 && <VoucherListCard vouchers={p.vouchers} />}
      {modules.kits.enabled && p.kit?.tamanhoBlusa && p.kit.tamanhoBlusa !== "NAO_QUERO" && (
        <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 flex items-center justify-between gap-2 text-xs font-bold shadow-sm">
          <span>Blusa {p.kit.tamanhoBlusa} · {p.kit.modelagemBlusa || "UNISSEX"}</span>
          <span className={`px-2.5 py-1 rounded-full text-[10.5px] ${p.kit.retirado ? "bg-[#E5F4EE] text-[#177E5B]" : "bg-[#FBF1E4] text-[#9C5A12]"}`}>
            {p.kit.retirado ? "Retirado" : "No balcão"}
          </span>
        </div>
      )}
      {modules.convidados.enabled && p.acompanhantes && p.acompanhantes.length > 0 && (
        <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-1.5 shadow-sm">
          <h3 className="text-sm font-extrabold text-[#0F2933]">Acompanhantes</h3>
          {p.acompanhantes.map((c) => (
            <div key={c.id} className="flex items-center justify-between text-xs font-semibold">
              <span>{c.nome} ({c.categoria})</span>
              <span className={c.checkedIn ? "text-emerald-700 font-bold" : "text-[#71858E]"}>{c.checkedIn ? "Presente" : "Aguardando"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
