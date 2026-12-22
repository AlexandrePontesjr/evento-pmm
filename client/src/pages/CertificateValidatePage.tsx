import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { withBase } from "@/lib/basePath";

interface ValidationResult {
  valid: boolean;
  code?: string;
  eventName?: string;
  participantNome?: string;
  workloadHours?: number;
  attendancePercent?: number;
  issuedAt?: string;
}

export default function CertificateValidatePage() {
  const params = useParams<{ code?: string }>();
  const [inputCode, setInputCode] = useState(params.code || "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ValidationResult | null>(null);

  const check = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setBusy(true); setResult(null);
    try {
      const res = await fetch(withBase(`/api/certificates/validate/${encodeURIComponent(clean)}`));
      const body = (await res.json().catch(() => ({ valid: false }))) as ValidationResult;
      setResult(body);
    } catch { setResult({ valid: false }); }
    finally { setBusy(false); }
  };

  useEffect(() => { if (params.code) void check(params.code); }, [params.code]);

  return (
    <div className="min-h-[100dvh] bg-[#F4F3EE] flex items-center justify-center p-4 font-sans text-[#0F2933]">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#DFDDD3] p-6 space-y-4 shadow-md">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Prefeitura de Manaus · SEMAD</span>
          <h1 className="text-xl font-bold mt-0.5">Validar Certificado</h1>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void check(inputCode); }} className="flex gap-2">
          <input value={inputCode} onChange={(e) => setInputCode(e.target.value)} placeholder="PMM-CERT-XXXX-2026" className="flex-1 min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 font-mono text-sm uppercase" />
          <button type="submit" disabled={busy} className="min-h-[44px] px-4 rounded-xl bg-[#0D6E6E] text-white text-xs font-bold">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Validar"}</button>
        </form>
        {result && result.valid && (
          <div className="rounded-xl bg-[#E5F4EE] border border-[#B6E2D1] p-4 space-y-1 text-xs text-[#177E5B]">
            <div className="flex items-center gap-1.5 font-extrabold text-sm"><CheckCircle2 className="w-5 h-5" />Certificado Autêntico</div>
            <div><strong>Participante:</strong> {result.participantNome}</div>
            <div><strong>Evento:</strong> {result.eventName}</div>
            <div><strong>Carga horária:</strong> {result.workloadHours}h ({result.attendancePercent}%)</div>
            <div className="font-mono pt-1">{result.code}</div>
          </div>
        )}
        {result && !result.valid && (
          <div className="rounded-xl bg-[#FCEBEC] border border-[#F2C3C6] p-4 flex items-center gap-2 text-xs font-bold text-[#C23640]">
            <ShieldAlert className="w-5 h-5 shrink-0" />Código inválido ou não encontrado.
          </div>
        )}
      </div>
    </div>
  );
}
