import { CheckCircle2, QrCode, Users, Wifi } from "lucide-react";
import type { CheckinQrViewMode } from "@/hooks/useCheckinQrState";
import { withBase } from "@/lib/basePath";

interface CheckinQrPosterProps {
  viewMode: CheckinQrViewMode;
  eventTitle: string;
  subtitle: string;
  footerMeta?: string;
  participantCount: number;
  checkedInCount: number;
  checkinMode: "disabled" | "pre_registered" | "open_registration";
  checkinUrl: string;
  checkinQrDataUrl: string;
  includeWifi: boolean;
  wifiSsid: string;
  wifiPassword: string;
  wifiQrDataUrl: string;
}

function PrintPageStyles() {
  return (
    <style>{`
      @media print {
        @page { size: A4 portrait; margin: 10mm; }
        body { background: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      }
    `}</style>
  );
}

function LiveCheckinBadge(props: { checkedInCount: number; participantCount: number }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5 print:hidden">
      <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-sm font-extrabold text-emerald-900 tabular-nums">
        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
        <span><span className="font-mono">{props.checkedInCount}</span> confirmados</span>
      </div>
      <div className="inline-flex items-center gap-2 rounded-xl bg-slate-100 border border-slate-200 px-3.5 py-2 text-sm font-extrabold text-slate-800 tabular-nums">
        <Users className="w-4 h-4 text-slate-600" />
        <span><span className="font-mono">{props.participantCount}</span> inscritos</span>
      </div>
    </div>
  );
}

function WifiStepCard(props: {
  isPrint: boolean;
  wifiSsid: string;
  wifiPassword: string;
  wifiQrDataUrl: string;
}) {
  const qrSize = props.isPrint ? "w-52 h-52" : "w-56 h-56 sm:w-64 sm:h-64";
  return (
    <div className="rounded-3xl border-2 border-slate-200 bg-slate-50/70 p-5 sm:p-6 flex flex-col items-center text-center space-y-3 print:bg-white print:p-4">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider">
        <Wifi className="w-3.5 h-3.5" />
        <span>Passo 1 — Conecte no Wi-Fi</span>
      </span>

      <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-sm print:shadow-none">
        {props.wifiQrDataUrl ? (
          <img src={props.wifiQrDataUrl} alt="QR Code da rede Wi-Fi" className={`${qrSize} block`} />
        ) : (
          <div className={`${qrSize} flex items-center justify-center text-xs font-bold text-slate-400`}>
            Informe o nome do Wi-Fi
          </div>
        )}
      </div>

      <div className="w-full rounded-2xl bg-white border border-slate-200 px-4 py-2.5 text-sm space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 font-semibold">Rede:</span>
          <span className="font-mono font-extrabold text-slate-900">{props.wifiSsid || "—"}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 font-semibold">Senha:</span>
          <span className="font-mono font-extrabold text-slate-900">{props.wifiPassword || "Aberta"}</span>
        </div>
      </div>

      <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-snug">
        Se o celular avisar &ldquo;Sem internet&rdquo;, toque em <strong>Manter conexão</strong> / <strong>Usar esta rede</strong>.
      </p>
    </div>
  );
}

function CheckinStepCard(props: {
  isPrint: boolean;
  hasStepOne: boolean;
  checkinUrl: string;
  checkinQrDataUrl: string;
  instruction: string;
}) {
  const qrSize = props.hasStepOne
    ? props.isPrint ? "w-56 h-56" : "w-56 h-56 sm:w-64 sm:h-64"
    : props.isPrint ? "w-72 h-72" : "w-64 h-64 sm:w-80 sm:h-80";
  return (
    <div className="rounded-3xl border-2 border-[#1e7880]/30 bg-[#eef8f8]/60 p-5 sm:p-6 flex flex-col items-center text-center space-y-3 print:bg-white print:border-slate-800 print:p-5">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1e7880] text-white px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider print:bg-slate-900">
        <QrCode className="w-3.5 h-3.5" />
        <span>{props.hasStepOne ? "Passo 2 — Faça seu Check-in" : "Escaneie para Check-in"}</span>
      </span>

      <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-sm print:shadow-none">
        {props.checkinQrDataUrl ? (
          <img src={props.checkinQrDataUrl} alt="QR Code para check-in do sorteio" className={`${qrSize} block`} />
        ) : (
          <div className={`${qrSize} flex items-center justify-center text-xs font-bold text-slate-400`}>
            Link inválido
          </div>
        )}
      </div>

      <p className="text-sm font-bold text-slate-800 leading-snug max-w-xs">{props.instruction}</p>

      <div className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-[11px] sm:text-xs font-mono font-bold text-slate-700 break-all">
        {props.checkinUrl || "—"}
      </div>
    </div>
  );
}

function resolveInstruction(subtitle: string, checkinMode: CheckinQrPosterProps["checkinMode"]): string {
  if (subtitle.trim()) return subtitle.trim();
  return checkinMode === "open_registration"
    ? "Aponte a câmera do celular para escrever seu nome e entrar no sorteio!"
    : "Aponte a câmera do celular, procure seu nome e confirme presença no sorteio!";
}

/** Renders either a widescreen Totem display or an A4 printable check-in + Wi-Fi poster. */
export function CheckinQrPoster(props: CheckinQrPosterProps) {
  const isPrint = props.viewMode === "print";
  const instruction = resolveInstruction(props.subtitle, props.checkinMode);
  const sheetClasses = isPrint
    ? "w-full max-w-[210mm] mx-auto bg-white rounded-[24px] border border-slate-200 shadow-xl p-6 sm:p-8 print:max-w-none print:rounded-none print:border-0 print:shadow-none print:p-0"
    : "w-full max-w-5xl mx-auto bg-white rounded-[28px] border border-slate-200 shadow-xl p-6 sm:p-10";
  const gridCols = props.includeWifi
    ? "grid-cols-1 md:grid-cols-2 print:grid-cols-2"
    : "grid-cols-1 max-w-lg mx-auto print:grid-cols-1 print:max-w-md print:mx-auto";

  return (
    <>
      <PrintPageStyles />
      <section className={`${sheetClasses} space-y-6 print:space-y-4`}>
        <div className="flex flex-col items-center text-center space-y-2.5">
          <img src={withBase("/pmm.svg")} alt="PMM" className="h-10 sm:h-12 w-auto" />
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 leading-tight">
            {props.eventTitle}
          </h1>
          <p className="text-sm sm:text-base font-bold text-[#155c63]">Check-in Oficial do Sorteio</p>
          {!isPrint && (
            <LiveCheckinBadge checkedInCount={props.checkedInCount} participantCount={props.participantCount} />
          )}
        </div>

        <div className={`grid ${gridCols} gap-5 print:gap-4 items-stretch`}>
          {props.includeWifi && (
            <WifiStepCard
              isPrint={isPrint}
              wifiSsid={props.wifiSsid}
              wifiPassword={props.wifiPassword}
              wifiQrDataUrl={props.wifiQrDataUrl}
            />
          )}
          <CheckinStepCard
            isPrint={isPrint}
            hasStepOne={props.includeWifi}
            checkinUrl={props.checkinUrl}
            checkinQrDataUrl={props.checkinQrDataUrl}
            instruction={instruction}
          />
        </div>

        {props.footerMeta && (
          <p className="text-center text-xs font-semibold text-slate-500 pt-1">{props.footerMeta}</p>
        )}
      </section>
    </>
  );
}
