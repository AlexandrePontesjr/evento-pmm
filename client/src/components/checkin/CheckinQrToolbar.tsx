import { useState } from "react";
import { Link } from "wouter";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
  Monitor,
  Printer,
  SlidersHorizontal,
  Wifi,
} from "lucide-react";
import { triggerPngDownload, type CheckinQrViewMode } from "@/hooks/useCheckinQrState";
import { withBase } from "@/lib/basePath";

interface CheckinQrToolbarProps {
  slug: string;
  safeSlug: string;
  viewMode: CheckinQrViewMode;
  setViewMode: (mode: CheckinQrViewMode) => void;
  customTarget: string;
  setCustomTarget: (value: string) => void;
  checkinUrl: string;
  checkinUrlError?: string;
  includeWifi: boolean;
  setIncludeWifi: (value: boolean) => void;
  wifiSsid: string;
  setWifiSsid: (value: string) => void;
  wifiPassword: string;
  setWifiPassword: (value: string) => void;
  customTitle: string;
  setCustomTitle: (value: string) => void;
  customSubtitle: string;
  setCustomSubtitle: (value: string) => void;
  checkinQrDataUrl: string;
  wifiQrDataUrl: string;
  eventTitle: string;
}

function togglePageFullscreen(setIsFs: (v: boolean) => void) {
  if (typeof document === "undefined") return;
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().then(() => setIsFs(true)).catch(() => {});
    return;
  }
  document.exitFullscreen?.().then(() => setIsFs(false)).catch(() => {});
}

function TargetUrlField(props: {
  customTarget: string;
  setCustomTarget: (v: string) => void;
  checkinUrl: string;
  checkinUrlError?: string;
}) {
  return (
    <div className="space-y-1 md:col-span-2 lg:col-span-1">
      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
        Link ou Rota do Check-in
      </label>
      <input
        type="text"
        value={props.customTarget}
        onChange={(e) => props.setCustomTarget(e.target.value)}
        placeholder="/evento/dsti-2026/checkin ou https://..."
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1e7880]"
      />
      {props.checkinUrlError ? (
        <p className="text-[11px] font-semibold text-rose-600">{props.checkinUrlError}</p>
      ) : (
        <p className="text-[11px] font-mono text-slate-500 truncate">Destino: {props.checkinUrl}</p>
      )}
    </div>
  );
}

function TitleSubtitleFields(props: {
  customTitle: string;
  setCustomTitle: (v: string) => void;
  customSubtitle: string;
  setCustomSubtitle: (v: string) => void;
  eventTitle: string;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
        Título do Cartaz / Telão
      </label>
      <input
        type="text"
        value={props.customTitle}
        onChange={(e) => props.setCustomTitle(e.target.value)}
        placeholder={props.eventTitle}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1e7880]"
      />
      <input
        type="text"
        value={props.customSubtitle}
        onChange={(e) => props.setCustomSubtitle(e.target.value)}
        placeholder="Subtítulo opcional (ex.: Aponte a câmera para participar)"
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1e7880]"
      />
    </div>
  );
}

function WifiFields(props: {
  includeWifi: boolean;
  setIncludeWifi: (v: boolean) => void;
  wifiSsid: string;
  setWifiSsid: (v: string) => void;
  wifiPassword: string;
  setWifiPassword: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
        <input
          type="checkbox"
          checked={props.includeWifi}
          onChange={(e) => props.setIncludeWifi(e.target.checked)}
          className="rounded border-slate-300 text-[#1e7880] focus:ring-[#1e7880]"
        />
        <Wifi className="w-3.5 h-3.5 text-[#1e7880]" />
        <span>Incluir Passo 1 (QR do Wi-Fi)</span>
      </label>
      {props.includeWifi && (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={props.wifiSsid}
            onChange={(e) => props.setWifiSsid(e.target.value)}
            placeholder="Nome do Wi-Fi"
            aria-label="Nome do Wi-Fi"
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
          />
          <input
            type="text"
            value={props.wifiPassword}
            onChange={(e) => props.setWifiPassword(e.target.value)}
            placeholder="Senha do Wi-Fi"
            aria-label="Senha do Wi-Fi"
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
          />
        </div>
      )}
    </div>
  );
}

function CustomizePanel(props: CheckinQrToolbarProps) {
  return (
    <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-left">
      <TargetUrlField
        customTarget={props.customTarget}
        setCustomTarget={props.setCustomTarget}
        checkinUrl={props.checkinUrl}
        checkinUrlError={props.checkinUrlError}
      />
      <TitleSubtitleFields
        customTitle={props.customTitle}
        setCustomTitle={props.setCustomTitle}
        customSubtitle={props.customSubtitle}
        setCustomSubtitle={props.setCustomSubtitle}
        eventTitle={props.eventTitle}
      />
      <WifiFields
        includeWifi={props.includeWifi}
        setIncludeWifi={props.setIncludeWifi}
        wifiSsid={props.wifiSsid}
        setWifiSsid={props.setWifiSsid}
        wifiPassword={props.wifiPassword}
        setWifiPassword={props.setWifiPassword}
      />
    </div>
  );
}

function ModeSwitcher(props: { viewMode: CheckinQrViewMode; setViewMode: (m: CheckinQrViewMode) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Link
        href={withBase("/")}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Hub</span>
      </Link>
      <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
        <button
          type="button"
          onClick={() => props.setViewMode("totem")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
            props.viewMode === "totem" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Monitor className="w-3.5 h-3.5" />
          <span>Tela QR (Totem)</span>
        </button>
        <button
          type="button"
          onClick={() => props.setViewMode("print")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
            props.viewMode === "print" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Cartaz A4</span>
        </button>
      </div>
    </div>
  );
}

function DownloadQrButtons(props: {
  safeSlug: string;
  includeWifi: boolean;
  checkinQrDataUrl: string;
  wifiQrDataUrl: string;
}) {
  return (
    <>
      <button
        type="button"
        disabled={!props.checkinQrDataUrl}
        onClick={() => triggerPngDownload(props.checkinQrDataUrl, `qrcode-checkin-${props.safeSlug}.png`)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 px-3 py-1.5 text-xs font-bold text-slate-700 transition"
      >
        <Download className="w-3.5 h-3.5" />
        <span>PNG Check-in</span>
      </button>
      {props.includeWifi && props.wifiQrDataUrl && (
        <button
          type="button"
          onClick={() => triggerPngDownload(props.wifiQrDataUrl, `qrcode-wifi-${props.safeSlug}.png`)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition"
        >
          <Download className="w-3.5 h-3.5" />
          <span>PNG Wi-Fi</span>
        </button>
      )}
    </>
  );
}

function FullscreenAndLinkButtons(props: {
  slug: string;
  viewMode: CheckinQrViewMode;
  isFs: boolean;
  onToggleFullscreen: () => void;
}) {
  return (
    <>
      {props.viewMode === "totem" && (
        <button
          type="button"
          onClick={props.onToggleFullscreen}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition"
          title="Alternar tela cheia"
        >
          {props.isFs ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      )}
      <a
        href={withBase(`/evento/${encodeURIComponent(props.slug)}/checkin`)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition"
      >
        <span>Check-in</span>
        <ExternalLink className="w-3 h-3" />
      </a>
    </>
  );
}

function ToolbarActions(props: {
  slug: string;
  safeSlug: string;
  viewMode: CheckinQrViewMode;
  includeWifi: boolean;
  checkinQrDataUrl: string;
  wifiQrDataUrl: string;
  isFs: boolean;
  onToggleCustomize: () => void;
  onPrint: () => void;
  onToggleFullscreen: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={props.onToggleCustomize}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>Personalizar</span>
      </button>
      <DownloadQrButtons
        safeSlug={props.safeSlug}
        includeWifi={props.includeWifi}
        checkinQrDataUrl={props.checkinQrDataUrl}
        wifiQrDataUrl={props.wifiQrDataUrl}
      />
      <button
        type="button"
        onClick={props.onPrint}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1e7880] hover:bg-[#176067] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition"
      >
        <Printer className="w-3.5 h-3.5" />
        <span>Imprimir / PDF A4</span>
      </button>
      <FullscreenAndLinkButtons
        slug={props.slug}
        viewMode={props.viewMode}
        isFs={props.isFs}
        onToggleFullscreen={props.onToggleFullscreen}
      />
    </div>
  );
}

/** Control bar for switching Totem vs A4 print modes, customizing targets, and downloading PNGs. */
export function CheckinQrToolbar(props: CheckinQrToolbarProps) {
  const [showCustomize, setShowCustomize] = useState(false);
  const [isFs, setIsFs] = useState(false);

  const handlePrint = () => {
    if (props.viewMode !== "print") props.setViewMode("print");
    window.setTimeout(() => window.print(), 120);
  };

  return (
    <header className="print:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-5 py-2.5">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ModeSwitcher viewMode={props.viewMode} setViewMode={props.setViewMode} />
          <ToolbarActions
            slug={props.slug}
            safeSlug={props.safeSlug}
            viewMode={props.viewMode}
            includeWifi={props.includeWifi}
            checkinQrDataUrl={props.checkinQrDataUrl}
            wifiQrDataUrl={props.wifiQrDataUrl}
            isFs={isFs}
            onToggleCustomize={() => setShowCustomize((v) => !v)}
            onPrint={handlePrint}
            onToggleFullscreen={() => togglePageFullscreen(setIsFs)}
          />
        </div>
        {showCustomize && <CustomizePanel {...props} />}
      </div>
    </header>
  );
}
