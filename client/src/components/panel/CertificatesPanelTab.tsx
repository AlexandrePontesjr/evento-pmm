import { useState } from "react";
import { Award, Download } from "lucide-react";
import { resolveCampaignModules, type Campaign } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { useToast } from "@/hooks/use-toast";

export function CertificatesPanelTab({ campaign, canEdit, onCampaignUpdated }: { campaign: Campaign; canEdit: boolean; onCampaignUpdated: (c: Campaign) => void }) {
  const { toast } = useToast();
  const [issuing, setIssuing] = useState(false);
  const cfg = resolveCampaignModules(campaign).certificados;
  const npsEnabled = resolveCampaignModules(campaign).nps.enabled;
  const certs = campaign.certificates ?? [];
  const nps = campaign.npsResponses ?? [];
  const avg = nps.length > 0 ? (nps.reduce((s, r) => s + r.score, 0) / nps.length).toFixed(1) : "—";

  const handleIssue = async () => {
    setIssuing(true);
    try {
      const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/certificates/issue`), { method: "POST", credentials: "same-origin" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || "Erro ao emitir.");
      if (data.campaign) onCampaignUpdated(data.campaign);
      toast({ title: `${data.issuedCount} certificado(s) emitido(s)` });
    } catch (err) {
      toast({ title: "Erro", description: err instanceof Error ? err.message : "Falha.", variant: "destructive" });
    } finally { setIssuing(false); }
  };

  return (
    <div className="space-y-4">
      <div><span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Pós-Evento</span><h1 className="text-xl font-bold text-[#0F2933]">Certificados ({certs.length})</h1></div>
      <div className="rounded-2xl border-[4px] border-double border-[#C7A46C] bg-[#FFFDF8] p-5 text-center space-y-2">
        <div className="font-mono text-[9.5px] text-[#8A7E66]">PREFEITURA DE MANAUS · SEMAD</div>
        <h2 className="text-xl font-bold text-[#0F2933]">Certificado de Participação</h2>
        <p className="text-xs text-[#4E636C]">Carga horária: <strong>{cfg.workloadHours}h</strong> · Frequência mínima: <strong>{cfg.minAttendancePercent}%</strong></p>
        <button type="button" disabled={!canEdit || issuing} onClick={() => void handleIssue()} className="mt-2 min-h-[46px] px-5 rounded-xl bg-[#0D6E6E] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60">
          <Award className="w-4 h-4" />{issuing ? "Emitindo..." : "Emitir certificados elegíveis"}
        </button>
      </div>
      {npsEnabled && (
        <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 flex items-center justify-between text-sm font-bold shadow-sm">
          <span>Pesquisa NPS ({nps.length} respostas)</span>
          <span className="font-mono text-lg text-[#0D6E6E]">★ {avg}</span>
        </div>
      )}
      {certs.length > 0 && <IssuedCertificatesCard slug={campaign.slug} certs={certs} />}
    </div>
  );
}

function IssuedCertificatesCard({ slug, certs }: { slug: string; certs: NonNullable<Campaign["certificates"]> }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2 shadow-sm">
      <h2 className="text-sm font-extrabold">Emitidos</h2>
      {certs.slice(0, 15).map((crt) => (
        <div key={crt.id} className="py-2 border-t border-[#DFDDD3] flex items-center justify-between gap-2 text-xs">
          <div><strong className="block">{crt.participantNome}</strong><span className="font-mono text-[10px] text-[#71858E]">{crt.code}</span></div>
          <a href={withBase(`/api/campaigns/${slug}/certificates/${crt.code}/pdf`)} className="min-h-[38px] px-3 rounded-lg bg-[#E3F2F2] text-[#0D6E6E] font-bold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" />PDF</a>
        </div>
      ))}
    </div>
  );
}
