import { APP_BASE_PATH, joinPublicUrl, withBase } from "./basePath";

export type WifiSecurityType = "WPA" | "WEP" | "nopass";

export interface WifiQrConfig {
  ssid: string;
  password: string;
  security: WifiSecurityType;
}

export interface ResolvedCheckinUrlResult {
  url: string;
  error?: string;
}

export const DEFAULT_EVENT_WIFI: WifiQrConfig = {
  ssid: "CONFRA-SEMAD",
  password: "sorteio-pmm",
  security: "WPA",
};

/** Escapes special characters according to the ZXing Wi-Fi QR specification. */
export function escapeWifiQrValue(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

/** Builds a standard `WIFI:...;;` payload or empty string when SSID is blank. */
export function buildWifiQrPayload(config: WifiQrConfig): string {
  const ssid = config.ssid.trim();
  if (!ssid) return "";

  const escapedSsid = escapeWifiQrValue(ssid);
  const password = config.password;
  if (config.security === "nopass" || !password) {
    return `WIFI:T:nopass;S:${escapedSsid};;`;
  }

  return `WIFI:T:${config.security};S:${escapedSsid};P:${escapeWifiQrValue(password)};;`;
}

function buildDefaultCheckinUrl(origin: string, slug: string, basePath: string): string {
  const route = `/evento/${encodeURIComponent(slug || "dsti-2026")}/checkin`;
  return origin.trim() ? joinPublicUrl(origin, route, basePath) : withBase(route, basePath);
}

/** Normalizes and validates a relative route or full HTTP(S) URL for check-in QR codes. */
export function resolveCheckinQrUrl(
  origin: string,
  routeOrUrl: string,
  fallbackSlug: string,
  basePath = APP_BASE_PATH
): ResolvedCheckinUrlResult {
  const trimmed = routeOrUrl.trim();
  if (!trimmed) {
    return { url: buildDefaultCheckinUrl(origin, fallbackSlug, basePath) };
  }

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { url: "", error: "Use apenas links http://, https:// ou rotas iniciadas por /." };
      }
      return { url: parsed.toString() };
    } catch {
      return { url: "", error: "URL inválida. Verifique o endereço informado." };
    }
  }

  const normalizedRoute = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return {
    url: origin.trim()
      ? joinPublicUrl(origin, normalizedRoute, basePath)
      : withBase(normalizedRoute, basePath),
  };
}

/** Produces an ASCII slug safe for downloaded PNG filenames. */
export function sanitizeFilenamePart(value: string): string {
  const cleaned = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "evento";
}
