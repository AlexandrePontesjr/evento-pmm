import { useLocation, useParams } from "wouter";
import { ArrowLeft } from "lucide-react";
import { ReportsPanelTab } from "@/components/panel/ReportsPanelTab";

export default function ReportsPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-[100dvh] bg-[#F4F3EE] font-sans text-[#0F2933]">
      <header className="bg-white border-b border-[#DFDDD3] px-4 py-3 flex items-center gap-2.5 safe-top">
        <button type="button" onClick={() => setLocation(`/evento/${slug}/painel`)} className="w-10 h-10 rounded-xl border border-[#DFDDD3] flex items-center justify-center hover:bg-[#F4F3EE]" aria-label="Voltar">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-sm font-extrabold">Relatórios Dinâmicos</h1>
          <p className="text-[11px] font-semibold text-[#71858E]">Evento: {slug}</p>
        </div>
      </header>
      <main className="max-w-5xl mx-auto p-4 sm:p-6">
        <ReportsPanelTab slug={slug} />
      </main>
    </div>
  );
}
