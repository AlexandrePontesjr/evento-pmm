import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { withBase } from "@/lib/basePath";
import {
  DEFAULT_EVENT_WIFI,
  buildWifiQrPayload,
  resolveCheckinQrUrl,
  sanitizeFilenamePart,
  type WifiSecurityType,
} from "@/lib/qrPrintHelpers";

export type CheckinQrViewMode = "totem" | "print";

interface CampaignCheckinSummary {
  name: string;
  checkinMode: "disabled" | "pre_registered" | "open_registration";
  participantCount: number;
  checkedInCount: number;
  footerMeta?: string;
}

function readInitialViewMode(): CheckinQrViewMode {
  if (typeof window === "undefined") return "totem";
  const mode = new URLSearchParams(window.location.search).get("modo");
  return mode === "imprimir" || mode === "print" ? "print" : "totem";
}

function getFallbackOrigin(): string {
  return typeof window !== "undefined" ? window.location.origin : "";
}

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "localhost" || lower === "127.0.0.1" || lower === "::1" || lower === "[::1]";
}

async function fetchNetworkOrigin(): Promise<string> {
  const fallback = getFallbackOrigin();
  if (typeof window !== "undefined" && !isLocalHostname(window.location.hostname)) {
    return fallback;
  }
  try {
    const res = await fetch(withBase("/api/network/info"), {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return fallback;
    const info = (await res.json()) as {
      baseUrl?: string;
      isLocalhostOnly?: boolean;
      needsPublicUrlConfig?: boolean;
    };
    if (info.baseUrl && !info.isLocalhostOnly && !info.needsPublicUrlConfig) {
      return info.baseUrl.replace(/\/+$/, "");
    }
    return fallback;
  } catch {
    return fallback;
  }
}

async function fetchCampaignCheckinSummary(slug: string): Promise<CampaignCheckinSummary | null> {
  const res = await fetch(withBase(`/api/campaigns/${encodeURIComponent(slug)}/checkin-info`), {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    name?: string;
    checkinMode?: CampaignCheckinSummary["checkinMode"];
    participantCount?: number;
    checkedInCount?: number;
    branding?: { footerMeta?: string };
  };
  return {
    name: data.name || slug,
    checkinMode: data.checkinMode || "pre_registered",
    participantCount: data.participantCount ?? 0,
    checkedInCount: data.checkedInCount ?? 0,
    footerMeta: data.branding?.footerMeta,
  };
}

function useQrDataUrl(payload: string): string {
  const [dataUrl, setDataUrl] = useState("");
  useEffect(() => {
    if (!payload) {
      setDataUrl("");
      return;
    }
    let active = true;
    QRCode.toDataURL(payload, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => active && setDataUrl(url))
      .catch(() => active && setDataUrl(""));
    return () => {
      active = false;
    };
  }, [payload]);
  return dataUrl;
}

function useCampaignPolling(slug: string, viewMode: CheckinQrViewMode) {
  const [summary, setSummary] = useState<CampaignCheckinSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async (initial: boolean) => {
      try {
        const next = await fetchCampaignCheckinSummary(slug);
        if (!active) return;
        if (!next) setError("Campanha não encontrada.");
        else {
          setSummary(next);
          setError("");
        }
      } catch {
        if (active && initial) setError("Falha ao carregar dados do evento.");
      } finally {
        if (active && initial) setLoading(false);
      }
    };
    void load(true);
    if (viewMode !== "totem") return () => { active = false; };
    const timer = window.setInterval(() => void load(false), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [slug, viewMode]);

  return { summary, loading, error };
}

function useResolvedOrigin() {
  const [resolvedOrigin, setResolvedOrigin] = useState<string>(getFallbackOrigin);
  useEffect(() => {
    let active = true;
    void fetchNetworkOrigin().then((origin) => {
      if (active && origin) setResolvedOrigin(origin);
    });
    return () => {
      active = false;
    };
  }, []);
  return resolvedOrigin;
}

export function triggerPngDownload(dataUrl: string, filename: string): void {
  if (!dataUrl || typeof document === "undefined") return;
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** Manages live check-in summary, LAN origin resolution, and Wi-Fi + check-in QR codes. */
export function useCheckinQrState(slug: string) {
  const [viewMode, setViewMode] = useState<CheckinQrViewMode>(readInitialViewMode);
  const [customTarget, setCustomTarget] = useState(() => `/evento/${encodeURIComponent(slug)}/checkin`);
  const [includeWifi, setIncludeWifi] = useState(false);
  const [wifiSsid, setWifiSsid] = useState(DEFAULT_EVENT_WIFI.ssid);
  const [wifiPassword, setWifiPassword] = useState(DEFAULT_EVENT_WIFI.password);
  const [wifiSecurity, setWifiSecurity] = useState<WifiSecurityType>(DEFAULT_EVENT_WIFI.security);
  const [customTitle, setCustomTitle] = useState("");
  const [customSubtitle, setCustomSubtitle] = useState("");
  const resolvedOrigin = useResolvedOrigin();
  const { summary, loading, error } = useCampaignPolling(slug, viewMode);

  const resolvedCheckin = useMemo(
    () => resolveCheckinQrUrl(resolvedOrigin, customTarget, slug),
    [resolvedOrigin, customTarget, slug]
  );
  const wifiPayload = useMemo(
    () => (includeWifi ? buildWifiQrPayload({ ssid: wifiSsid, password: wifiPassword, security: wifiSecurity }) : ""),
    [includeWifi, wifiSsid, wifiPassword, wifiSecurity]
  );
  const checkinQrDataUrl = useQrDataUrl(resolvedCheckin.url);
  const wifiQrDataUrl = useQrDataUrl(wifiPayload);

  return {
    slug,
    safeSlug: sanitizeFilenamePart(slug),
    summary,
    loading,
    error,
    viewMode,
    setViewMode,
    resolvedOrigin,
    customTarget,
    setCustomTarget,
    checkinUrl: resolvedCheckin.url,
    checkinUrlError: resolvedCheckin.error,
    includeWifi,
    setIncludeWifi,
    wifiSsid,
    setWifiSsid,
    wifiPassword,
    setWifiPassword,
    wifiSecurity,
    setWifiSecurity,
    customTitle,
    setCustomTitle,
    customSubtitle,
    setCustomSubtitle,
    checkinQrDataUrl,
    wifiQrDataUrl,
  };
}
