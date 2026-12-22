import { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { withBase } from "@/lib/basePath";

interface DynamicSummary {
  slug: string;
  name: string;
  includedSections: string[];
  totalParticipants: number;
  preRegistered: number;
  checkedIn: number;
  pendingCheckin: number;
  withAllergy?: number;
  withDietaryRestriction?: number;
  withCompanion?: number;
  lbiCount?: number;
  totalDraws?: number;
  luckyNumbersCount?: number;
  sessionsCount?: number;
  certificatesCount?: number;
  npsAverage?: number;
  npsTotal?: number;
  shirtSizes?: Array<{ size: string; count: number }>;
}

function buildSummaryCards(s: DynamicSummary): Array<{ label: string; value: string | number }> {
  const cards: Array<{ label: string; value: string | number }> = [
    { label: "Participantes", value: s.totalParticipants },
    { label: "Check-ins", value: s.checkedIn },
    { label: "Pendentes", value: s.pendingCheckin },
  ];
  if (s.withAllergy !== undefined) cards.push({ label: "Alergias", value: s.withAllergy });
  if (s.withCompanion !== undefined) cards.push({ label: "Acompanhantes", value: s.withCompanion });
  if (s.lbiCount !== undefined) cards.push({ label: "Demandas LBI", value: s.lbiCount });
  if (s.totalDraws !== undefined) cards.push({ label: "Sorteios", value: s.totalDraws });
  if (s.certificatesCount !== undefined) cards.push({ label: "Certificados", value: s.certificatesCount });
  if (s.npsTotal !== undefined) cards.push({ label: "Nota NPS", value: `${s.npsAverage ?? 0} (${s.npsTotal})` });
  return cards;
}

export function ReportsPanelTab({ slug }: { slug: string }) {
  const [summary, setSummary] = useState<DynamicSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    fetch(withBase(`/api/campaigns/${slug}/reports/summary`), { credentials: "same-origin" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error?.message || "Erro ao carregar relatório.");
        setSummary(body as DynamicSummary);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Erro."))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) return <div className="p-6 flex items-center justify-center gap-2 text-xs font-bold text-[#4E636C]"><Loader2 className="w-4 h-4 animate-spin" />Carregando relatório...</div>;
  if (error || !summary) return <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs font-bold text-amber-800">{error || "Sem dados."}</div>;

  return (
    <div className="space-y-4">
      <div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Exportação Dinâmica</span>
        <h1 className="text-xl font-bold text-[#0F2933]">Relatórios — {summary.name}</h1>
        <p className="text-xs text-[#4E636C]">Excel (.xlsx) e PDF incluem exclusivamente os módulos ligados.</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {buildSummaryCards(summary).map((c) => (
          <div key={c.label} className="rounded-2xl bg-white border border-[#DFDDD3] p-3.5 shadow-sm">
            <div className="text-[11px] font-bold text-[#71858E]">{c.label}</div>
            <div className="text-2xl font-bold text-[#0F2933] tabular-nums">{c.value}</div>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2 shadow-sm">
        <div className="text-xs font-extrabold text-[#0F2933]">Abas / seções incluídas</div>
        <div className="flex flex-wrap gap-1.5">
          {summary.includedSections.map((sec) => <span key={sec} className="px-2.5 py-1 rounded-full bg-[#E3F2F2] text-[#0D6E6E] text-[11px] font-bold">{sec}</span>)}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <a href={withBase(`/api/campaigns/${slug}/reports/pdf`)} className="min-h-[46px] rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold inline-flex items-center justify-center gap-2"><FileText className="w-4 h-4 text-rose-700" />PDF</a>
        <a href={withBase(`/api/campaigns/${slug}/reports/excel`)} className="min-h-[46px] rounded-xl bg-[#0D6E6E] text-white text-xs font-bold inline-flex items-center justify-center gap-2"><FileSpreadsheet className="w-4 h-4" />Excel (.xlsx)</a>
      </div>
    </div>
  );
}
