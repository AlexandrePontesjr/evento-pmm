import fs from "node:fs";
import os from "node:os";

export type NetworkInterfacesMap = ReturnType<typeof os.networkInterfaces>;

export interface ResolvedNetworkUrl {
  baseUrl: string;
  httpsBaseUrl?: string;
  httpsPort?: number;
  httpsEnabled?: boolean;
  source:
    | "configured"
    | "request_host"
    | "host_lan_env"
    | "lan_auto"
    | "docker_bridge_fallback"
    | "localhost_fallback";
  isLocalhostOnly: boolean;
  needsPublicUrlConfig: boolean;
}

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

export function isDockerBridgeIp(ip: string): boolean {
  return /^172\.(1[6-9]|2\d|3[01])\./.test(ip.trim());
}

export function isRunningInContainer(): boolean {
  if (process.env.CONTAINER === "true" || process.env.DOCKER_CONTAINER === "true") {
    return true;
  }
  try {
    return fs.existsSync("/.dockerenv");
  } catch {
    return false;
  }
}

function extractHostname(rawHost: string): string {
  const trimmed = rawHost.trim().toLowerCase();
  if (trimmed.startsWith("[")) {
    const endIdx = trimmed.indexOf("]");
    return endIdx > 0 ? trimmed.slice(0, endIdx + 1) : trimmed;
  }
  const colonIdx = trimmed.indexOf(":");
  return colonIdx >= 0 ? trimmed.slice(0, colonIdx) : trimmed;
}

function extractPort(rawHost?: string, fallbackPort?: string | number): string {
  if (rawHost) {
    const trimmed = rawHost.trim();
    if (trimmed.startsWith("[")) {
      const idx = trimmed.indexOf("]:");
      if (idx > 0) return trimmed.slice(idx + 2);
    } else {
      const idx = trimmed.indexOf(":");
      if (idx > 0) return trimmed.slice(idx + 1);
    }
  }
  if (fallbackPort !== undefined && String(fallbackPort).trim()) {
    return String(fallbackPort).trim();
  }
  return "5000";
}

function buildHttpOrigin(protocol: string, host: string, port: string): string {
  const portSuffix =
    (protocol === "http" && port === "80") || (protocol === "https" && port === "443")
      ? ""
      : `:${port}`;
  return `${protocol}://${host}${portSuffix}`;
}

function scoreIpv4Candidate(ifaceName: string, address: string): number {
  const lowerName = ifaceName.toLowerCase();
  if (address.startsWith("127.") || address.startsWith("169.254.")) return -100;

  let score = 0;
  if (address.startsWith("192.168.")) score += 50;
  else if (address.startsWith("10.")) score += 40;
  else if (isDockerBridgeIp(address)) score += 15;
  else score += 10;

  if (/(wi-fi|wifi|wlan|wlp|ethernet|eth|en0|en1|enp|eno|ens)/i.test(lowerName)) score += 25;
  if (
    /(^br-[0-9a-f]+|^veth|^cni|vethernet|wsl|docker|hyper-v|virtual|vbox|vmware|loopback|tailscale|tun|tap)/i.test(
      lowerName
    )
  ) {
    score -= 40;
  }
  return score;
}

export function detectLanIpv4(
  interfaces: NetworkInterfacesMap = os.networkInterfaces()
): string | null {
  const candidates: Array<{ address: string; score: number }> = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      const family = String(entry.family);
      if ((family === "IPv4" || family === "4") && !entry.internal && entry.address) {
        const score = scoreIpv4Candidate(name, entry.address);
        if (score > -50) {
          candidates.push({ address: entry.address, score });
        }
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address ?? null;
}

function listOwnBridgeIps(interfaces: NetworkInterfacesMap): Set<string> {
  const own = new Set<string>();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      const family = String(entry.family);
      if ((family === "IPv4" || family === "4") && !entry.internal && entry.address) {
        if (isDockerBridgeIp(entry.address)) {
          own.add(entry.address);
        }
      }
    }
  }
  return own;
}

function attachHttpsMetadata(
  result: ResolvedNetworkUrl,
  httpsPort?: number
): ResolvedNetworkUrl {
  if (!httpsPort || !Number.isFinite(httpsPort) || httpsPort <= 0) {
    return result;
  }

  let httpsBaseUrl: string | undefined;
  try {
    const parsed = new URL(result.baseUrl);
    if (parsed.protocol === "https:") {
      httpsBaseUrl = result.baseUrl;
    } else if (parsed.hostname) {
      httpsBaseUrl = buildHttpOrigin("https", parsed.hostname, String(httpsPort));
    }
  } catch {
    // ignore invalid URL
  }

  return {
    ...result,
    httpsEnabled: true,
    httpsPort,
    ...(httpsBaseUrl ? { httpsBaseUrl } : {}),
  };
}

function tryResolveConfiguredUrl(
  configuredRaw: string | undefined,
  ctx: { inContainer: boolean; ifaces: NetworkInterfacesMap; reqHostname: string; cleanHostLanIp?: string; httpsPort?: number }
): ResolvedNetworkUrl | null {
  const configured = configuredRaw?.trim().replace(/\/+$/, "");
  if (!configured) return null;
  let isLocalhostOnly = false;
  let configuredHostname = "";
  try {
    configuredHostname = new URL(configured).hostname.toLowerCase();
    isLocalhostOnly = LOCAL_HOSTNAMES.has(configuredHostname);
  } catch {
    // keep false
  }
  const ownBridgeIps = ctx.inContainer ? listOwnBridgeIps(ctx.ifaces) : new Set<string>();
  const isStaleContainerBridge =
    ctx.inContainer &&
    configuredHostname !== "" &&
    ownBridgeIps.has(configuredHostname) &&
    ((ctx.reqHostname !== "" && !LOCAL_HOSTNAMES.has(ctx.reqHostname) && ctx.reqHostname !== configuredHostname) ||
      Boolean(ctx.cleanHostLanIp && ctx.cleanHostLanIp !== configuredHostname));
  if (isStaleContainerBridge) return null;
  return attachHttpsMetadata(
    { baseUrl: configured, source: "configured", isLocalhostOnly, needsPublicUrlConfig: isLocalhostOnly },
    ctx.httpsPort
  );
}

function resolveFallbackNetworkUrl(params: {
  protocol: string;
  reqHost?: string;
  reqHostname: string;
  cleanHostLanIp?: string;
  port: string;
  ifaces: NetworkInterfacesMap;
  inContainer: boolean;
  httpsPort?: number;
}): ResolvedNetworkUrl {
  const { protocol, reqHost, reqHostname, cleanHostLanIp, port, ifaces, inContainer, httpsPort } = params;
  if (reqHost && reqHostname && !LOCAL_HOSTNAMES.has(reqHostname)) {
    return attachHttpsMetadata(
      { baseUrl: `${protocol}://${reqHost}`, source: "request_host", isLocalhostOnly: false, needsPublicUrlConfig: false },
      httpsPort
    );
  }
  if (cleanHostLanIp && !LOCAL_HOSTNAMES.has(cleanHostLanIp.toLowerCase())) {
    const baseUrl = cleanHostLanIp.includes("://") ? cleanHostLanIp.replace(/\/+$/, "") : buildHttpOrigin(protocol, cleanHostLanIp, port);
    return attachHttpsMetadata(
      { baseUrl, source: "host_lan_env", isLocalhostOnly: false, needsPublicUrlConfig: false },
      httpsPort
    );
  }
  const lanIp = detectLanIpv4(ifaces);
  if (lanIp) {
    const dockerBridge = inContainer && isDockerBridgeIp(lanIp);
    return attachHttpsMetadata(
      { baseUrl: buildHttpOrigin(protocol, lanIp, port), source: dockerBridge ? "docker_bridge_fallback" : "lan_auto", isLocalhostOnly: false, needsPublicUrlConfig: dockerBridge },
      httpsPort
    );
  }
  return attachHttpsMetadata(
    { baseUrl: `${protocol}://${reqHost || `localhost:${port}`}`, source: "localhost_fallback", isLocalhostOnly: true, needsPublicUrlConfig: true },
    httpsPort
  );
}

export function resolvePublicBaseUrl(options: {
  configuredPublicBaseUrl?: string;
  hostLanIp?: string;
  reqProtocol?: string;
  reqHost?: string;
  port?: string | number;
  httpsPort?: number;
  interfaces?: NetworkInterfacesMap;
  inContainer?: boolean;
}): ResolvedNetworkUrl {
  const ifaces = options.interfaces ?? os.networkInterfaces();
  const inContainer = options.inContainer ?? isRunningInContainer();
  const reqHost = options.reqHost?.trim();
  const reqHostname = reqHost ? extractHostname(reqHost) : "";
  const cleanHostLanIp = options.hostLanIp?.trim();
  const configured = tryResolveConfiguredUrl(options.configuredPublicBaseUrl, {
    inContainer, ifaces, reqHostname, cleanHostLanIp, httpsPort: options.httpsPort,
  });
  if (configured) return configured;
  const protocol = options.reqProtocol === "https" ? "https" : "http";
  const port = extractPort(reqHost, options.port ?? process.env.PORT ?? "5000");
  return resolveFallbackNetworkUrl({
    protocol, reqHost, reqHostname, cleanHostLanIp, port, ifaces, inContainer, httpsPort: options.httpsPort,
  });
}
