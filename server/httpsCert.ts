import { execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import type { NetworkInterfacesMap } from "./http/networkUrl";

export interface TlsCertificateBundle {
  key: Buffer;
  cert: Buffer;
  certPath: string;
  keyPath: string;
  sans: string[];
  generated: boolean;
}

interface CertMeta {
  sans: string[];
  createdAt: string;
  expiresAt: string;
}

const CERT_VALIDITY_DAYS = 825;
const RENEW_BEFORE_MS = 30 * 24 * 60 * 60 * 1000;
const WINDOWS_OPENSSL_FALLBACKS = [
  "C:\\Program Files\\Git\\usr\\bin\\openssl.exe",
  "C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe",
];

function findWindowsOpenSslFallback(): string | null {
  if (process.platform !== "win32") return null;
  return WINDOWS_OPENSSL_FALLBACKS.find((candidate) => fs.existsSync(candidate)) ?? null;
}

/**
 * Checks whether an OpenSSL binary can be executed directly or via Windows Git fallback.
 */
export function isOpenSslAvailable(): boolean {
  try {
    execFileSync("openssl", ["version"], { stdio: "ignore" });
    return true;
  } catch {
    return findWindowsOpenSslFallback() !== null;
  }
}

function execOpenSslReq(
  args: string[],
  customExec?: typeof execFileSync
): void {
  if (customExec) {
    customExec("openssl", args, { stdio: "pipe" });
    return;
  }

  try {
    execFileSync("openssl", args, { stdio: "pipe" });
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    const fallback = code === "ENOENT" ? findWindowsOpenSslFallback() : null;
    if (!fallback) throw err;
    execFileSync(fallback, args, { stdio: "pipe" });
  }
}

function formatSanEntry(rawValue: string): string | null {
  let candidate = rawValue.trim();
  if (!candidate) return null;

  if (/^(DNS|IP):/i.test(candidate)) {
    const prefix = candidate.slice(0, candidate.indexOf(":")).toUpperCase();
    const value = candidate.slice(candidate.indexOf(":") + 1).trim();
    if (!value) return null;
    if (prefix === "IP" && net.isIP(value) === 0) return null;
    return `${prefix}:${value}`;
  }

  if (candidate.includes("://")) {
    try {
      const parsed = new URL(candidate);
      candidate = parsed.hostname;
    } catch {
      return null;
    }
  } else if (candidate.startsWith("[")) {
    const endIdx = candidate.indexOf("]");
    candidate = endIdx > 0 ? candidate.slice(1, endIdx) : candidate;
  } else if (candidate.includes(":") && net.isIP(candidate) === 0) {
    candidate = candidate.slice(0, candidate.indexOf(":"));
  }

  candidate = candidate.trim().replace(/^\[|\]$/g, "");
  if (!candidate || candidate === "0.0.0.0" || candidate === "::") return null;

  if (net.isIP(candidate) !== 0) {
    return `IP:${candidate}`;
  }
  if (/^[a-zA-Z0-9.-]+$/.test(candidate)) {
    return `DNS:${candidate.toLowerCase()}`;
  }
  return null;
}

export function collectTlsSans(options: {
  hostLanIp?: string;
  publicBaseUrl?: string;
  extraSans?: string;
  interfaces?: NetworkInterfacesMap;
} = {}): string[] {
  const entries = new Set<string>(["DNS:localhost", "IP:127.0.0.1", "IP:::1"]);

  const addRaw = (raw?: string) => {
    if (!raw) return;
    const formatted = formatSanEntry(raw);
    if (formatted) entries.add(formatted);
  };

  addRaw(options.hostLanIp);
  addRaw(options.publicBaseUrl);

  if (options.extraSans) {
    for (const token of options.extraSans.split(/[\s,;]+/)) {
      addRaw(token);
    }
  }

  const ifaces = options.interfaces ?? os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const info of list) {
      const family = String(info.family);
      if ((family === "IPv4" || family === "4") && !info.internal && info.address) {
        if (!info.address.startsWith("169.254.") && !info.address.startsWith("127.")) {
          addRaw(info.address);
        }
      }
    }
  }

  return Array.from(entries).sort();
}

function buildOpenSslConfig(sans: string[]): string {
  const dnsNames: string[] = [];
  const ipAddresses: string[] = [];

  for (const entry of sans) {
    if (entry.startsWith("DNS:")) {
      dnsNames.push(entry.slice(4));
    } else if (entry.startsWith("IP:")) {
      ipAddresses.push(entry.slice(3));
    }
  }

  const altLines = [
    ...dnsNames.map((dns, idx) => `DNS.${idx + 1} = ${dns}`),
    ...ipAddresses.map((ip, idx) => `IP.${idx + 1} = ${ip}`),
  ];

  return [
    "[req]",
    "default_bits = 2048",
    "prompt = no",
    "default_md = sha256",
    "distinguished_name = dn",
    "x509_extensions = v3_req",
    "",
    "[dn]",
    "CN = Sorteio PMM Local HTTPS",
    "",
    "[v3_req]",
    "basicConstraints = CA:FALSE",
    "keyUsage = critical, digitalSignature, keyEncipherment",
    "extendedKeyUsage = serverAuth",
    "subjectAltName = @alt_names",
    "",
    "[alt_names]",
    ...altLines,
    "",
  ].join("\n");
}

function canReuseExistingCert(
  certPath: string,
  keyPath: string,
  metaPath: string,
  requestedSans: string[]
): boolean {
  if (!fs.existsSync(certPath) || !fs.existsSync(keyPath) || !fs.existsSync(metaPath)) {
    return false;
  }
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as Partial<CertMeta>;
    if (!Array.isArray(meta.sans) || typeof meta.expiresAt !== "string") {
      return false;
    }
    const expiresMs = Date.parse(meta.expiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs - Date.now() < RENEW_BEFORE_MS) {
      return false;
    }
    const existingSet = new Set(meta.sans);
    return requestedSans.every((san) => existingSet.has(san));
  } catch {
    return false;
  }
}

export function ensureTlsCertificate(options: {
  certsDir: string;
  sans: string[];
  customCertPath?: string;
  customKeyPath?: string;
  execFileSyncImpl?: typeof execFileSync;
  logger?: (msg: string) => void;
}): TlsCertificateBundle | null {
  const log = options.logger ?? ((msg: string) => console.log(`[https] ${msg}`));

  if (options.customCertPath && options.customKeyPath) {
    try {
      const cert = fs.readFileSync(options.customCertPath);
      const key = fs.readFileSync(options.customKeyPath);
      return {
        cert,
        key,
        certPath: options.customCertPath,
        keyPath: options.customKeyPath,
        sans: options.sans,
        generated: false,
      };
    } catch (err) {
      log(
        `Failed to read custom TLS cert/key (${options.customCertPath}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
      return null;
    }
  }

  fs.mkdirSync(options.certsDir, { recursive: true });
  const certPath = path.join(options.certsDir, "server.crt");
  const keyPath = path.join(options.certsDir, "server.key");
  const metaPath = path.join(options.certsDir, "meta.json");

  if (canReuseExistingCert(certPath, keyPath, metaPath, options.sans)) {
    try {
      return {
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath),
        certPath,
        keyPath,
        sans: options.sans,
        generated: false,
      };
    } catch {
      // Fall through to regenerate
    }
  }

  const configPath = path.join(options.certsDir, "openssl.cnf");

  try {
    fs.writeFileSync(configPath, buildOpenSslConfig(options.sans), "utf8");
    execOpenSslReq(
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-sha256",
        "-days",
        String(CERT_VALIDITY_DAYS),
        "-keyout",
        keyPath,
        "-out",
        certPath,
        "-config",
        configPath,
      ],
      options.execFileSyncImpl
    );
    try {
      fs.chmodSync(keyPath, 0o600);
    } catch {
      // ignore chmod failures on non-POSIX filesystems
    }

    const now = Date.now();
    const meta: CertMeta = {
      sans: options.sans,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + CERT_VALIDITY_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    };
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), "utf8");

    return {
      cert: fs.readFileSync(certPath),
      key: fs.readFileSync(keyPath),
      certPath,
      keyPath,
      sans: options.sans,
      generated: true,
    };
  } catch (err) {
    log(
      `HTTPS self-signed certificate unavailable (openssl failed): ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    return null;
  } finally {
    try {
      fs.unlinkSync(configPath);
    } catch {
      // ignore cleanup error
    }
  }
}
