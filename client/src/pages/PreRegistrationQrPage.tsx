import { useEffect, useState } from "react";
import { useParams } from "wouter";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import { withBase } from "@/lib/basePath";

export default function PreRegistrationQrPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const defaultUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${withBase(`/evento/${slug}/inscricao`)}`
      : `/evento/${slug}/inscricao`;

  const [targetUrl, setTargetUrl] = useState(defaultUrl);
  const [qrDataUrl, setQrDataUrl] = useState("");

  useEffect(() => {
    void QRCode.toDataURL(targetUrl, { width: 420, margin: 2 }).then(setQrDataUrl);
  }, [targetUrl]);

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#e9f0f3] print:bg-white p-6 font-sans text-slate-900">
      <div className="max-w-xl mx-auto mb-4 flex gap-2 print:hidden">
        <input
          value={targetUrl}
          onChange={(e) => setTargetUrl(e.target.value)}
          className="flex-1 h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
        />
        <button
          type="button"
          onClick={() => window.print()}
          className="h-10 px-4 rounded-xl bg-[#1e7880] text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0"
        >
          <Printer className="w-4 h-4" /> Imprimir A4
        </button>
      </div>

      <div className="max-w-xl mx-auto rounded-3xl bg-white border border-slate-200 shadow-lg print:shadow-none print:border-0 p-10 text-center space-y-6">
        <img src={withBase("/pmm.svg")} alt="PMM" className="h-12 mx-auto" />
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight">Pré-formulário do Evento</h1>
          <p className="text-sm font-semibold text-slate-500">
            Aponte a câmera do celular para informar tamanho de blusa, alergias e restrições alimentares.
          </p>
        </div>
        {qrDataUrl && (
          <img
            src={qrDataUrl}
            alt="QR Code Pré-formulário"
            className="w-64 h-64 mx-auto rounded-2xl border border-slate-200 p-2 bg-white"
          />
        )}
        <p className="text-xs font-mono text-slate-500 break-all">{targetUrl}</p>
      </div>
    </div>
  );
}
