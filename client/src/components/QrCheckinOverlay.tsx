import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, Printer, QrCode, Users, X } from "lucide-react";
import { joinPublicUrl, withBase } from "@/lib/basePath";

interface QrCheckinOverlayProps {
  open: boolean;
  slug: string;
  eventTitle: string;
  checkinMode: "disabled" | "pre_registered" | "open_registration";
  participantCount: number;
  checkedInCount: number;
  primaryColor?: string;
  onClose: () => void;
}

export default function QrCheckinOverlay({
  open,
  slug,
  eventTitle,
  checkinMode,
  participantCount,
  checkedInCount,
  onClose,
}: QrCheckinOverlayProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [resolvedOrigin, setResolvedOrigin] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.origin : ""
  );

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const hostname = window.location.hostname.toLowerCase();
    const isLocal = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    if (!isLocal) {
      setResolvedOrigin(window.location.origin);
      return;
    }

    let active = true;
    fetch(withBase("/api/network/info"), { headers: { Accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((info: { baseUrl?: string; isLocalhostOnly?: boolean; needsPublicUrlConfig?: boolean } | null) => {
        if (!active) return;
        if (info?.baseUrl && !info.isLocalhostOnly && !info.needsPublicUrlConfig) {
          setResolvedOrigin(info.baseUrl.replace(/\/+$/, ""));
        } else {
          setResolvedOrigin(window.location.origin);
        }
      })
      .catch(() => {
        if (active) setResolvedOrigin(window.location.origin);
      });

    return () => {
      active = false;
    };
  }, [open]);

  const checkinUrl = resolvedOrigin
    ? joinPublicUrl(resolvedOrigin, `/evento/${encodeURIComponent(slug)}/checkin`)
    : withBase(`/evento/${encodeURIComponent(slug)}/checkin`);

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toDataURL(checkinUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [open, checkinUrl]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Check-in por QR Code"
    >
      <div className="relative my-auto w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-[24px] bg-white border border-[#dbe4e8] shadow-2xl p-5 sm:p-7 text-center text-slate-900 font-sans space-y-4 sm:space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar QR Code"
          className="absolute right-3.5 top-3.5 sm:right-4 sm:top-4 rounded-xl bg-white hover:bg-[#eef3f5] border border-[#dbe4e8] text-slate-700 p-2 min-w-[40px] min-h-[40px] flex items-center justify-center transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1.5 pt-1 pr-6 sm:pr-0">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eef8f8] border border-[#a7d7db] text-[#155c63] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
            <QrCode className="w-3.5 h-3.5" />
            <span>Check-in ao vivo</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 break-words">{eventTitle}</h2>
          <p className="text-xs sm:text-sm font-semibold text-slate-600">
            {checkinMode === "open_registration"
              ? "Escaneie o QR Code com a câmera do celular para se inscrever e entrar na urna!"
              : "Escaneie o QR Code com a câmera do celular e confirme sua presença no sorteio!"}
          </p>
        </div>

        <div className="flex justify-center">
          <div className="p-3 sm:p-4 rounded-2xl bg-white border border-[#dbe4e8] shadow-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR Code para check-in do sorteio"
                className="w-48 h-48 sm:w-64 sm:h-64 block"
              />
            ) : (
              <div className="w-48 h-48 sm:w-64 sm:h-64 flex items-center justify-center text-sm font-bold text-slate-400">
                Gerando QR Code...
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-[#065f46] tabular-nums">
            <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            <span><span className="font-mono">{checkedInCount}</span> confirmados</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#eef3f5] border border-[#dbe4e8] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-slate-800 tabular-nums">
            <Users className="w-4 h-4 text-slate-600" />
            <span><span className="font-mono">{participantCount}</span> inscritos</span>
          </div>
        </div>

        <p className="text-xs font-mono font-semibold text-slate-600 break-all bg-[#eef3f5] rounded-xl px-3 py-2 border border-[#dbe4e8]">
          {checkinUrl}
        </p>

        <div className="flex justify-center pt-1">
          <a
            href={withBase(`/evento/${encodeURIComponent(slug)}/checkin-qr`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-[#dbe4e8] bg-white hover:bg-[#eef3f5] px-4 py-2 text-xs font-extrabold text-slate-800 transition"
          >
            <Printer className="w-3.5 h-3.5 text-[#1e7880]" />
            <span>Abrir Tela QR / Cartaz A4</span>
          </a>
        </div>
      </div>
    </div>
  );
}
