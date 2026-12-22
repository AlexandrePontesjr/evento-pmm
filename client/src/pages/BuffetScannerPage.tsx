import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft, CheckCircle2, AlertTriangle } from "lucide-react";
import { withBase } from "@/lib/basePath";

export default function BuffetScannerPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const [, setLocation] = useLocation();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const redeem = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    setBusy(true); setResult(null);
    try {
      const res = await fetch(withBase(`/api/campaigns/${slug}/buffet/vouchers/redeem`), {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ code: clean }),
      });
      const body = await res.json();
      if (res.ok) { setResult({ ok: true, msg: `Voucher ${clean} baixado com sucesso!` }); setCode(""); }
      else setResult({ ok: false, msg: body?.error?.message || "Voucher inválido ou já utilizado." });
    } catch { setResult({ ok: false, msg: "Erro ao comunicar com o servidor." }); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F4F3EE] font-sans text-[#0F2933] max-w-md mx-auto">
      <header className="bg-white border-b border-[#DFDDD3] px-3.5 py-3 flex items-center gap-2.5 safe-top">
        <button type="button" onClick={() => setLocation(`/evento/${slug}/painel/buffet`)} className="w-10 h-10 rounded-xl border border-[#DFDDD3] flex items-center justify-center"><ArrowLeft className="w-4 h-4" /></button>
        <div><h1 className="text-sm font-extrabold">Leitor de Voucher Buffet</h1><p className="text-[11px] text-[#71858E]">Baixa idempotente anti-duplicidade</p></div>
      </header>
      <main className="p-4 space-y-4">
        <form onSubmit={(e) => { e.preventDefault(); void redeem(code); }} className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-3 shadow-sm">
          <label className="block text-xs font-bold">Código do Voucher (QR ou digitação)</label>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="VCH-XXXX-XXXX-0001" autoFocus className="w-full min-h-[48px] rounded-xl border border-[#C6C2B5] px-3 font-mono text-sm uppercase" />
          <button type="submit" disabled={busy} className="w-full min-h-[48px] rounded-xl bg-[#0D6E6E] text-white text-sm font-bold disabled:opacity-60">{busy ? "Validando..." : "Dar Baixa no Voucher"}</button>
        </form>
        {result && (
          <div className={`rounded-2xl p-4 flex items-center gap-3 text-sm font-bold border ${result.ok ? "bg-[#E5F4EE] border-[#B6E2D1] text-[#177E5B]" : "bg-[#FCEBEC] border-[#F2C3C6] text-[#C23640]"}`}>
            {result.ok ? <CheckCircle2 className="w-6 h-6 shrink-0" /> : <AlertTriangle className="w-6 h-6 shrink-0" />}
            <span>{result.msg}</span>
          </div>
        )}
      </main>
    </div>
  );
}
