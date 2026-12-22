import { Loader2 } from "lucide-react";
import { useParams } from "wouter";
import { CheckinQrPoster } from "@/components/checkin/CheckinQrPoster";
import { CheckinQrToolbar } from "@/components/checkin/CheckinQrToolbar";
import { useCheckinQrState } from "@/hooks/useCheckinQrState";

function LoadingFallback() {
  return (
    <div className="min-h-[100dvh] bg-[#eef3f5] flex items-center justify-center p-6 font-bold text-slate-800 gap-2">
      <Loader2 className="w-5 h-5 animate-spin text-[#1e7880]" />
      <span>Carregando tela de QR Code...</span>
    </div>
  );
}

function ErrorFallback({ message }: { message: string }) {
  return (
    <div className="min-h-[100dvh] bg-[#eef3f5] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-2 shadow-lg">
        <h1 className="text-lg font-extrabold text-slate-900">Evento indisponível</h1>
        <p className="text-sm text-slate-600">{message || "Não foi possível carregar o evento."}</p>
      </div>
    </div>
  );
}

/** Dedicated Totem display + A4 printable QR code page for Wi-Fi and check-in link. */
export default function CheckinQrPrintPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const state = useCheckinQrState(slug);

  if (state.loading) return <LoadingFallback />;
  if (state.error || !state.summary) return <ErrorFallback message={state.error} />;

  const { summary } = state;
  const eventTitle = state.customTitle.trim() || summary.name;

  return (
    <div
      data-testid="checkin-qr-print-page"
      className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#e9f0f3] print:bg-white text-slate-900 font-sans flex flex-col"
    >
      <CheckinQrToolbar {...state} eventTitle={summary.name} />
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 print:p-0 print:block">
        <CheckinQrPoster
          viewMode={state.viewMode}
          eventTitle={eventTitle}
          subtitle={state.customSubtitle}
          footerMeta={summary.footerMeta}
          participantCount={summary.participantCount}
          checkedInCount={summary.checkedInCount}
          checkinMode={summary.checkinMode}
          checkinUrl={state.checkinUrl}
          checkinQrDataUrl={state.checkinQrDataUrl}
          includeWifi={state.includeWifi}
          wifiSsid={state.wifiSsid}
          wifiPassword={state.wifiPassword}
          wifiQrDataUrl={state.wifiQrDataUrl}
        />
      </main>
    </div>
  );
}
