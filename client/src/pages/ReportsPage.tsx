import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { withBase } from "@/lib/basePath";

interface ReportSummary {
  slug: string;
  name: string;
  totalParticipants: number;
  preRegistered: number;
  checkedIn: number;
  pendingCheckin: number;
  withAllergy: number;
  withDietaryRestriction: number;
  withCompanion: number;
  totalDraws: number;
  shirtSizes: Array<{ size: string; count: number }>;
  shirtFits: Array<{ fit: string; count: number }>;
}

function ReportsHeader({ slug, name, onBack }: { slug: string; name?: string; onBack: () => void }) {
  return (
    <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <button type="button" onClick={onBack} className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center hover:bg-slate-50">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-base font-extrabold">Relatórios — {name || slug}</h1>
          <p className="text-[11px] font-semibold text-slate-500">Blusas, alergias, restrições, acompanhantes, presença e sorteios</p>
        </div>
      </div>
      <div className="flex gap-2">
        <a href={withBase(`/api/campaigns/${slug}/reports/excel`)} className="h-9 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5">
          <FileSpreadsheet className="w-4 h-4" /> Excel (.xlsx)
        </a>
        <a href={withBase(`/api/campaigns/${slug}/reports/pdf`)} className="h-9 px-3.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5">
          <FileText className="w-4 h-4" /> PDF
        </a>
      </div>
    </header>
  );
}

function ReportsSummaryContent({ summary }: { summary: ReportSummary }) {
  const cards = [
    { label: "Participantes", value: summary.totalParticipants },
    { label: "Pré-formulários", value: summary.preRegistered },
    { label: "Check-ins", value: summary.checkedIn },
    { label: "Pendentes", value: summary.pendingCheckin },
    { label: "Alergia / Intoler.", value: summary.withAllergy },
    { label: "Restrição Alimentar", value: summary.withDietaryRestriction },
    { label: "Acompanhantes", value: summary.withCompanion },
    { label: "Sorteios", value: summary.totalDraws },
  ];
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl bg-white border border-slate-200 p-4">
            <div className="text-[11px] font-bold text-slate-500 uppercase">{card.label}</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{card.value}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5">
          <h2 className="text-sm font-extrabold">Grade de Tamanhos de Blusa</h2>
          {summary.shirtSizes.map((s) => (
            <div key={s.size} className="flex justify-between text-sm border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-700">{s.size}</span>
              <span className="font-extrabold text-[#155c63]">{s.count}</span>
            </div>
          ))}
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5">
          <h2 className="text-sm font-extrabold">Modelagem</h2>
          {summary.shirtFits.map((f) => (
            <div key={f.fit} className="flex justify-between text-sm border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-700">{f.fit}</span>
              <span className="font-extrabold text-[#155c63]">{f.count}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export default function ReportsPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const [, setLocation] = useLocation();
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setLoading(true);
    fetch(withBase(`/api/campaigns/${slug}/reports/summary`))
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as ReportSummary & { error?: { message?: string } };
        if (!res.ok) throw new Error(body.error?.message || "Acesso restrito. Faça login para ver relatórios.");
        setSummary(body);
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : "Erro ao carregar resumo."))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <div className="min-h-[100dvh] bg-slate-50 font-sans text-slate-900">
      <ReportsHeader slug={slug} name={summary?.name} onBack={() => setLocation("/")} />
      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        {loading && <div className="p-8 text-center text-slate-500 font-semibold flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Carregando resumo...</div>}
        {errorMsg && <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm font-bold text-amber-800">{errorMsg}</div>}
        {summary && <ReportsSummaryContent summary={summary} />}
      </main>
    </div>
  );
}
