import { spawn, spawnSync, type ChildProcessByStdio } from "node:child_process";
import type http from "node:http";
import path from "node:path";
import type { Readable } from "node:stream";

export const MAX_OUTPUT_LINES = 30;
export const DEFAULT_CALLBACK_PORT = 8484;

export interface ElevenLabsOAuthStatus {
  cliAvailable: boolean;
  authenticated: boolean;
  hasPendingSession: boolean;
  pendingSessionId?: string;
  pendingAuthUrl?: string;
  bridgeActive?: boolean;
  lastError?: string;
}

export interface ElevenLabsOAuthStartResult {
  sessionId: string;
  authUrl: string;
  bridgeActive: boolean;
  instructions: string;
}

export interface IElevenLabsAuthManager {
  getStatus(): ElevenLabsOAuthStatus;
  getOAuthToken(): string | null;
  refreshOAuthToken(): Promise<string | null>;
  startLogin(): Promise<ElevenLabsOAuthStartResult>;
  submitCallbackUrl(sessionId: string, callbackUrl: string): Promise<void>;
  cancelLogin(): Promise<void>;
  logout(): Promise<void>;
}

export interface ElevenLabsAuthManagerOptions {
  configDir?: string;
  cliBin?: string;
  cliPrefixArgs?: string[];
  ttlMs?: number;
  enableBridge?: boolean;
}

export interface ActiveLoginSession {
  sessionId: string;
  authUrl: string;
  callbackPort: number;
  cliLoopbackHost?: "127.0.0.1" | "::1";
  child: ChildProcessByStdio<null, Readable, Readable>;
  bridgeServers: http.Server[];
  bridgeActive: boolean;
  outputLines: string[];
  ttlTimer: NodeJS.Timeout;
  cancelled: boolean;
  exitPromise: Promise<number | null>;
}

export class ElevenLabsAuthError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "ElevenLabsAuthError";
  }
}

export function sanitizeAuthErrorMessage(raw: string): string {
  const cleaned = raw
    .replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/\bsk_[A-Za-z0-9_-]+/g, "[REDACTED]")
    .trim();
  if (!cleaned) return "Falha na autenticação OAuth com a ElevenLabs.";
  return cleaned.length > 220 ? `${cleaned.slice(0, 217)}...` : cleaned;
}

export function extractCliErrorMessage(lines: string[]): string | null {
  if (lines.length === 0) return null;
  const joined = lines.join("\n");
  const jsonStart = joined.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(joined.slice(jsonStart)) as {
        error?: { message?: unknown };
        message?: unknown;
      };
      const msg = parsed?.error?.message ?? parsed?.message;
      if (typeof msg === "string" && msg.trim()) {
        return sanitizeAuthErrorMessage(msg);
      }
    } catch {
      // fall through to raw lines
    }
  }
  const lastMeaningful = [...lines].reverse().find((line) => line.trim().length > 0);
  return lastMeaningful ? sanitizeAuthErrorMessage(lastMeaningful) : null;
}

export function killProcessTree(
  child:
    | Pick<ChildProcessByStdio<null, Readable, Readable>, "pid" | "kill">
    | { pid?: number; kill: (signal?: NodeJS.Signals) => boolean },
  signal: NodeJS.Signals
): void {
  if (process.platform !== "win32" && typeof child.pid === "number" && child.pid > 0) {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      // fallback to direct child kill
    }
  }
  try {
    child.kill(signal);
  } catch {
    // ignore
  }
}

export function extractBearerToken(rawEntry: unknown): string | null {
  if (typeof rawEntry === "string") {
    const trimmed = rawEntry.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        return extractBearerToken(parsed);
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }

  if (rawEntry && typeof rawEntry === "object") {
    const obj = rawEntry as Record<string, unknown>;
    const candidate = obj.access_token ?? obj.accessToken ?? obj.token;
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }
  return null;
}

export function resolveDefaultConfigDir(): string {
  const fromEnv = process.env.ELEVENLABS_CLI_CONFIG_DIR?.trim();
  if (fromEnv) return fromEnv;
  return path.resolve(process.cwd(), "data", "elevenlabs-cli");
}

function commandExists(cmd: string): boolean {
  const checker = process.platform === "win32" ? "where" : "which";
  try {
    const res = spawnSync(checker, [cmd], { stdio: "ignore", timeout: 2000 });
    return res.status === 0;
  } catch {
    return false;
  }
}

export function resolveCliSpawn(options: ElevenLabsAuthManagerOptions): {
  command: string;
  prefixArgs: string[];
  available: boolean;
} {
  if (options.cliBin) {
    return {
      command: options.cliBin,
      prefixArgs: options.cliPrefixArgs ?? [],
      available: true,
    };
  }
  const directBin = process.platform === "win32" ? "elevenlabs.exe" : "elevenlabs";
  if (commandExists(directBin)) {
    return { command: directBin, prefixArgs: [], available: true };
  }
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  if (commandExists(npxBin)) {
    return {
      command: npxBin,
      prefixArgs: ["-y", "@elevenlabs/cli@latest"],
      available: true,
    };
  }
  return { command: directBin, prefixArgs: [], available: false };
}

/**
 * Runs a one-shot CLI subcommand with bounded timeout and process-tree cleanup.
 */
export function runCliCommandWithTimeout(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeoutMs: number
): Promise<void> {
  return new Promise<void>((resolve) => {
    const child = spawn(command, args, {
      env,
      detached: process.platform !== "win32",
      stdio: "ignore",
    });
    const timer = setTimeout(() => {
      killProcessTree(child, "SIGKILL");
      resolve();
    }, timeoutMs);
    timer.unref();
    child.on("close", () => {
      clearTimeout(timer);
      resolve();
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
