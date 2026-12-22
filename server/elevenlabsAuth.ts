import crypto from "node:crypto";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import { spawn, type ChildProcessByStdio } from "node:child_process";
import type { Readable } from "node:stream";
import {
  DEFAULT_CALLBACK_PORT,
  ElevenLabsAuthError,
  MAX_OUTPUT_LINES,
  extractBearerToken,
  extractCliErrorMessage,
  killProcessTree,
  resolveCliSpawn,
  resolveDefaultConfigDir,
  runCliCommandWithTimeout,
  sanitizeAuthErrorMessage,
  type ActiveLoginSession,
  type ElevenLabsAuthManagerOptions,
  type ElevenLabsOAuthStartResult,
  type ElevenLabsOAuthStatus,
  type IElevenLabsAuthManager,
} from "./elevenlabs/cliHelpers";
import {
  forwardToCliLoopback,
  parseOAuthCallbackParams,
  startCallbackBridges,
} from "./elevenlabs/oauthBridge";
import {
  decorateElevenLabsPublicStatus,
  resolveEffectiveElevenLabsEnv,
  type ResolvedElevenLabsAuth,
} from "./elevenlabs/envResolver";

export {
  ElevenLabsAuthError,
  decorateElevenLabsPublicStatus,
  extractBearerToken,
  parseOAuthCallbackParams,
  resolveEffectiveElevenLabsEnv,
  sanitizeAuthErrorMessage,
  type ElevenLabsAuthManagerOptions,
  type ElevenLabsOAuthStartResult,
  type ElevenLabsOAuthStatus,
  type IElevenLabsAuthManager,
  type ResolvedElevenLabsAuth,
};

const LOGIN_START_TIMEOUT_MS = 15_000;
const LOGIN_SESSION_TTL_MS = 5 * 60_000;
const REFRESH_TIMEOUT_MS = 10_000;
const SUBMIT_WAIT_TIMEOUT_MS = 20_000;
const CANCEL_EXIT_WAIT_MS = 1_000;

interface StartParseState {
  authUrl: string | null;
  callbackPort: number;
  sawListening: boolean;
  collectedLines: string[];
}

function parseStartOutputChunk(raw: Buffer, state: StartParseState): boolean {
  for (const line of raw.toString("utf8").split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean) continue;
    state.collectedLines.push(clean);

    const urlMatch = clean.match(/https:\/\/elevenlabs\.io\/app\/oauth\/authorize\S+/);
    if (urlMatch) state.authUrl = urlMatch[0];

    const listenMatch = clean.match(
      /Listening on http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):(\d+)\/callback/
    );
    if (listenMatch) {
      state.callbackPort = Number.parseInt(listenMatch[1], 10) || DEFAULT_CALLBACK_PORT;
      state.sawListening = true;
    }

    if (state.authUrl && state.sawListening) return true;
  }
  return false;
}

function appendRollingOutputLines(outputLines: string[], raw: Buffer): void {
  for (const line of raw.toString("utf8").split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean) continue;
    outputLines.push(clean);
    if (outputLines.length > MAX_OUTPUT_LINES) {
      outputLines.shift();
    }
  }
}

export class ElevenLabsAuthManager implements IElevenLabsAuthManager {
  private readonly configDir: string;
  private readonly keyringPath: string;
  private readonly cliCommand: string;
  private readonly cliPrefixArgs: string[];
  private readonly cliAvailable: boolean;
  private readonly ttlMs: number;
  private readonly enableBridge: boolean;

  private activeSession: ActiveLoginSession | null = null;
  private lastError: string | undefined;

  constructor(options: ElevenLabsAuthManagerOptions = {}) {
    this.configDir = options.configDir ?? resolveDefaultConfigDir();
    this.keyringPath = path.join(this.configDir, "elevenlabs", "auth-keyring.json");
    const cli = resolveCliSpawn(options);
    this.cliCommand = cli.command;
    this.cliPrefixArgs = cli.prefixArgs;
    this.cliAvailable = cli.available;
    this.ttlMs = options.ttlMs ?? LOGIN_SESSION_TTL_MS;
    this.enableBridge = options.enableBridge ?? true;
  }

  private buildCliEnv(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { ...process.env, XDG_CONFIG_HOME: this.configDir };
    delete env.ELEVENLABS_API_KEY;
    return env;
  }

  getOAuthToken(): string | null {
    try {
      const raw = fs.readFileSync(this.keyringPath, "utf8");
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return extractBearerToken(parsed.OAuth);
    } catch {
      return null;
    }
  }

  getStatus(): ElevenLabsOAuthStatus {
    return {
      cliAvailable: this.cliAvailable,
      authenticated: Boolean(this.getOAuthToken()),
      hasPendingSession: Boolean(this.activeSession),
      ...(this.activeSession
        ? {
            pendingSessionId: this.activeSession.sessionId,
            pendingAuthUrl: this.activeSession.authUrl,
            bridgeActive: this.activeSession.bridgeActive,
          }
        : {}),
      ...(this.lastError ? { lastError: this.lastError } : {}),
    };
  }

  async refreshOAuthToken(): Promise<string | null> {
    if (!this.cliAvailable || !this.getOAuthToken()) return null;
    await runCliCommandWithTimeout(
      this.cliCommand,
      [...this.cliPrefixArgs, "user", "get", "--format", "json"],
      this.buildCliEnv(),
      REFRESH_TIMEOUT_MS
    );
    return this.getOAuthToken();
  }

  private async cleanupSession(session: ActiveLoginSession | null): Promise<void> {
    if (!session) return;
    clearTimeout(session.ttlTimer);
    if (session.bridgeServers.length > 0) {
      await Promise.all(
        session.bridgeServers.map(
          (srv) => new Promise<void>((resolve) => srv.close(() => resolve()))
        )
      );
      session.bridgeServers = [];
    }
    if (this.activeSession?.sessionId === session.sessionId) {
      this.activeSession = null;
    }
  }

  private monitorSessionExit(
    session: ActiveLoginSession,
    appendOutput: (raw: Buffer) => void
  ): void {
    void session.exitPromise.then(async (code) => {
      session.child.stdout.off("data", appendOutput);
      session.child.stderr.off("data", appendOutput);
      if (!session.cancelled && code !== 0 && !this.getOAuthToken()) {
        this.lastError =
          extractCliErrorMessage(session.outputLines) ??
          "Autenticação ElevenLabs não concluída. Tente conectar novamente.";
      } else if (this.getOAuthToken()) {
        this.lastError = undefined;
      }
      await this.cleanupSession(session);
    });
  }

  private async activateLoginSession(
    child: ChildProcessByStdio<null, Readable, Readable>,
    exitPromise: Promise<number | null>,
    parsed: StartParseState
  ): Promise<ElevenLabsOAuthStartResult> {
    const outputLines = [...parsed.collectedLines.slice(-MAX_OUTPUT_LINES)];
    const appendOutput = (raw: Buffer) => appendRollingOutputLines(outputLines, raw);
    child.stdout.on("data", appendOutput);
    child.stderr.on("data", appendOutput);

    const bridgeResult = this.enableBridge
      ? await startCallbackBridges(parsed.callbackPort)
      : { servers: [], cliLoopbackHost: undefined };
    const bridgeActive = bridgeResult.servers.length > 0;
    const sessionId = crypto.randomUUID();
    const ttlTimer = setTimeout(() => {
      if (this.activeSession?.sessionId === sessionId) {
        this.lastError = "Sessão de login ElevenLabs expirou. Clique para tentar novamente.";
        void this.cancelLogin();
      }
    }, this.ttlMs);
    ttlTimer.unref();

    const session: ActiveLoginSession = {
      sessionId,
      authUrl: parsed.authUrl!,
      callbackPort: parsed.callbackPort,
      cliLoopbackHost: bridgeResult.cliLoopbackHost,
      child,
      bridgeServers: bridgeResult.servers,
      bridgeActive,
      outputLines,
      ttlTimer,
      cancelled: false,
      exitPromise,
    };
    this.activeSession = session;
    this.monitorSessionExit(session, appendOutput);

    return {
      sessionId,
      authUrl: parsed.authUrl!,
      bridgeActive,
      instructions: bridgeActive
        ? "Autorize na aba da ElevenLabs aberta no navegador; o retorno será capturado automaticamente."
        : "Autorize na aba da ElevenLabs; se o navegador não concluir o retorno, cole a URL de redirecionamento abaixo.",
    };
  }

  async startLogin(): Promise<ElevenLabsOAuthStartResult> {
    if (!this.cliAvailable) {
      throw new ElevenLabsAuthError(
        503,
        "ELEVENLABS_CLI_UNAVAILABLE",
        "CLI oficial da ElevenLabs não encontrado no servidor."
      );
    }

    await this.cancelLogin();
    this.lastError = undefined;
    await fsPromises.mkdir(this.configDir, { recursive: true, mode: 0o700 });

    const child = spawn(this.cliCommand, [...this.cliPrefixArgs, "auth", "login", "--no-browser"], {
      env: this.buildCliEnv(),
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const exitPromise = new Promise<number | null>((resolve) => {
      child.on("close", (code) => resolve(code));
      child.on("error", () => resolve(null));
    });

    const parsed = await this.waitForOAuthStartOutput(child);
    if (!parsed.authUrl || !parsed.sawListening) {
      killProcessTree(child, "SIGKILL");
      const msg = sanitizeAuthErrorMessage(
        parsed.collectedLines.join(" ") || "Não foi possível obter o link de autorização da ElevenLabs."
      );
      this.lastError = msg;
      throw new ElevenLabsAuthError(502, "AUTH_START_FAILED", msg);
    }

    return this.activateLoginSession(child, exitPromise, parsed);
  }

  private waitForOAuthStartOutput(
    child: ChildProcessByStdio<null, Readable, Readable>
  ): Promise<StartParseState> {
    return new Promise((resolve) => {
      const state: StartParseState = {
        authUrl: null,
        callbackPort: DEFAULT_CALLBACK_PORT,
        sawListening: false,
        collectedLines: [],
      };
      let settled = false;

      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        child.stdout.off("data", handleText);
        child.stderr.off("data", handleText);
        child.off("error", finish);
        child.off("close", finish);
        resolve(state);
      };

      const timer = setTimeout(finish, LOGIN_START_TIMEOUT_MS);
      timer.unref();

      const handleText = (raw: Buffer) => {
        if (parseStartOutputChunk(raw, state)) finish();
      };

      child.stdout.on("data", handleText);
      child.stderr.on("data", handleText);
      child.on("error", finish);
      child.on("close", finish);
    });
  }

  private validateActiveSession(sessionId: string): ActiveLoginSession | null {
    const session = this.activeSession;
    if (!session) {
      if (this.getOAuthToken()) {
        this.lastError = undefined;
        return null;
      }
      throw new ElevenLabsAuthError(
        404,
        "NO_ACTIVE_AUTH_SESSION",
        "Nenhuma sessão de login ElevenLabs ativa. Clique em 'Conectar conta ElevenLabs pelo navegador' primeiro."
      );
    }
    if (session.sessionId !== sessionId) {
      if (this.getOAuthToken()) {
        this.lastError = undefined;
        return null;
      }
      throw new ElevenLabsAuthError(
        409,
        "AUTH_SESSION_MISMATCH",
        "A sessão de login expirou ou foi substituída. Inicie um novo login."
      );
    }
    return session;
  }

  async submitCallbackUrl(sessionId: string, callbackUrl: string): Promise<void> {
    const session = this.validateActiveSession(sessionId);
    if (!session) return;

    const { code, state, iss } = parseOAuthCallbackParams(callbackUrl);
    const query = new URLSearchParams({ code, state, ...(iss ? { iss } : {}) }).toString();
    try {
      await forwardToCliLoopback(session.callbackPort, `/callback?${query}`, session.cliLoopbackHost);
    } catch {
      throw new ElevenLabsAuthError(
        502,
        "CALLBACK_DELIVERY_FAILED",
        "Não foi possível enviar o código de autorização para a sessão OAuth em andamento."
      );
    }

    let waitTimer: NodeJS.Timeout | undefined;
    const exitCode = await Promise.race([
      session.exitPromise,
      new Promise<number | null>((resolve) => {
        waitTimer = setTimeout(() => resolve(-1), SUBMIT_WAIT_TIMEOUT_MS);
        waitTimer.unref();
      }),
    ]).finally(() => {
      if (waitTimer) clearTimeout(waitTimer);
    });

    if (this.getOAuthToken()) {
      this.lastError = undefined;
      return;
    }
    const cliError = extractCliErrorMessage(session.outputLines);
    const message =
      exitCode === -1
        ? "Tempo esgotado aguardando a confirmação do login ElevenLabs."
        : cliError ?? "Não foi possível confirmar o login na ElevenLabs com a URL informada.";
    this.lastError = message;
    throw new ElevenLabsAuthError(502, "OAUTH_EXCHANGE_FAILED", message);
  }

  async cancelLogin(): Promise<void> {
    const session = this.activeSession;
    if (!session) return;
    session.cancelled = true;
    killProcessTree(session.child, "SIGTERM");

    let waitTimer: NodeJS.Timeout | undefined;
    const exited = await Promise.race([
      session.exitPromise.then(() => true),
      new Promise<boolean>((resolve) => {
        waitTimer = setTimeout(() => resolve(false), CANCEL_EXIT_WAIT_MS);
        waitTimer.unref();
      }),
    ]).finally(() => {
      if (waitTimer) clearTimeout(waitTimer);
    });

    if (!exited) {
      killProcessTree(session.child, "SIGKILL");
      let killTimer: NodeJS.Timeout | undefined;
      await Promise.race([
        session.exitPromise.then(() => undefined),
        new Promise<void>((resolve) => {
          killTimer = setTimeout(resolve, 300);
          killTimer.unref();
        }),
      ]).finally(() => {
        if (killTimer) clearTimeout(killTimer);
      });
    }

    await this.cleanupSession(session);
  }

  async logout(): Promise<void> {
    await this.cancelLogin();
    this.lastError = undefined;
    if (this.cliAvailable) {
      await runCliCommandWithTimeout(
        this.cliCommand,
        [...this.cliPrefixArgs, "auth", "logout"],
        this.buildCliEnv(),
        5000
      );
    }
    await fsPromises.rm(this.keyringPath, { force: true }).catch(() => undefined);
  }
}
