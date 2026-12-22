import { constants as fsConstants } from "node:fs";
import fs from "node:fs/promises";
import express, { type Express } from "express";
import { type Server } from "http";
import { type Server as HttpsServer } from "https";
import {
  createErrorHandlerMiddleware,
  getRequestId,
  requestIdMiddleware,
  type ApiLogger,
} from "./http/observability";
import {
  ElevenLabsAuthManager,
  resolveEffectiveElevenLabsEnv,
  type IElevenLabsAuthManager,
} from "./elevenlabsAuth";
import {
  parseTtsRequestBody,
  synthesizeElevenLabsSpeech,
} from "./elevenlabsTts";
import { campaignStore, type ICampaignStore } from "./storage/campaignStore";
import { CampaignWsHub } from "./realtime/wsHub";
import { registerCampaignRoutes } from "./routes/campaigns";
import { registerCheckinRoutes } from "./routes/checkin";
import { registerAvatarRoutes } from "./routes/avatars";
import { registerOracleAuthRoutes } from "./routes/oracleAuthRoutes";
import { registerPreRegistrationRoutes } from "./routes/preRegistration";
import { registerImportacaoLogRoutes } from "./routes/importacaoLog";
import { registerAuditRoutes } from "./routes/audit";
import { registerReportRoutes } from "./routes/reports";
import { registerCredentialAndGuestRoutes } from "./routes/modular/credentialRoutes";
import { registerBuffetRoutes } from "./routes/modular/buffetRoutes";
import { registerLuckyNumberRoutes } from "./routes/modular/luckyNumberRoutes";
import { registerScheduleAndCeremonialRoutes } from "./routes/modular/scheduleCeremonialRoutes";
import { registerPostEventRoutes } from "./routes/modular/postEventRoutes";
import { AuditLogger } from "./audit/auditLogger";
import { closeOraclePool } from "./db/oraclePool";
import { getSessionUser, requireRole } from "./auth/oracleAuth";
import { createFixedWindowRateLimiter } from "./http/rateLimit";
import { FileSettingsStore, type ISettingsStore } from "./storage/settingsStore";
import { AvatarJobManager } from "./avatar/avatarJobManager";
import type { IAvatarStylizer } from "./avatar/avatarStylizer";
import type { IAvatar3DProvider } from "./avatar/tripoClient";
import { registerSettingsRoutes } from "./routes/settings";
import { registerElevenLabsVoiceRoutes } from "./routes/elevenlabsVoices";
import { registerElevenLabsAuthRoutes } from "./routes/elevenlabsAuth";
import { resolvePublicBaseUrl } from "./http/networkUrl";

function logTts(message: string) {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  console.log(`${formattedTime} [tts] ${message}`);
}

export interface RegisterRoutesOptions {
  ttsFetch?: typeof fetch;
  elevenlabsFetch?: typeof fetch;
  ttsEnv?: Record<string, string | undefined>;
  authEnv?: Record<string, string | undefined>;
  tripoFetch?: typeof fetch;
  store?: ICampaignStore;
  settingsStore?: ISettingsStore;
  elevenLabsAuth?: IElevenLabsAuthManager;
  enableWebSocket?: boolean;
  avatarStylizer?: IAvatarStylizer;
  avatar3DProvider?: IAvatar3DProvider;
  avatarJobManager?: AvatarJobManager;
  geminiFetch?: typeof fetch;
  extraServers?: Array<Server | HttpsServer>;
  httpsPort?: number;
  healthCheck?: () => Promise<void>;
  logger?: ApiLogger;
}

async function checkDefaultStorageHealth(store: ICampaignStore): Promise<void> {
  await store.ensureInitialized();
  await fs.access(store.getBaseDir(), fsConstants.R_OK | fsConstants.W_OK);
}

export async function registerRoutes(
  httpServer: Server,
  app: Express,
  options: RegisterRoutesOptions = {}
): Promise<Server> {
  const store = options.store ?? campaignStore;
  await store.ensureInitialized();
  const envResolver = () => options.authEnv ?? options.ttsEnv ?? process.env;

  const settingsStore = options.settingsStore ?? new FileSettingsStore(store.getBaseDir());
  await settingsStore.ensureLoaded();
  const elevenLabsAuth = options.elevenLabsAuth ?? new ElevenLabsAuthManager();

  app.use(requestIdMiddleware);

  // Serve uploaded logos/banners safely (SVG served with CSP sandbox)
  app.use(
    "/uploads",
    express.static(store.getUploadsDir(), {
      maxAge: "1d",
      setHeaders: (res, filePath) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        if (filePath.endsWith(".svg")) {
          res.setHeader("Content-Security-Policy", "sandbox");
        } else if (filePath.endsWith(".glb")) {
          res.setHeader("Content-Type", "model/gltf-binary");
        }
      },
    })
  );

  const wsHub =
    options.enableWebSocket === false
      ? undefined
      : new CampaignWsHub(httpServer, store, envResolver);

  if (wsHub && options.extraServers) {
    for (const extraServer of options.extraServers) {
      wsHub.attachServer(extraServer);
    }
  }

  const avatarJobManager =
    options.avatarJobManager ??
    new AvatarJobManager({
      store,
      stylizer: options.avatarStylizer,
      provider3d: options.avatar3DProvider,
      tripoApiKeyResolver: () =>
        settingsStore.getEffectiveEnv(options.ttsEnv ?? process.env).TRIPO_API_KEY,
      geminiApiKeyResolver: () =>
        settingsStore.getEffectiveEnv(options.ttsEnv ?? process.env).GEMINI_API_KEY,
      geminiModelResolver: () =>
        settingsStore.getEffectiveEnv(options.ttsEnv ?? process.env).PHOTOBOOTH_MODEL,
      wsHub,
      geminiFetch: options.geminiFetch,
    });

  const auditLogger = new AuditLogger(store.getBaseDir());
  registerOracleAuthRoutes(app, auditLogger, envResolver);
  registerCampaignRoutes(app, store, wsHub, envResolver, auditLogger);
  registerCheckinRoutes(app, store, wsHub, envResolver);
  registerPreRegistrationRoutes(app, store, auditLogger, wsHub, envResolver);
  registerImportacaoLogRoutes(app, { store, auditLogger, wsHub, envResolver });
  registerAuditRoutes(app, auditLogger, envResolver);
  registerReportRoutes(app, store, auditLogger, envResolver);
  registerCredentialAndGuestRoutes(app, { store, wsHub, auditLogger, envResolver });
  registerBuffetRoutes(app, { store, wsHub, auditLogger, envResolver });
  registerLuckyNumberRoutes(app, { store, wsHub, auditLogger, envResolver });
  registerScheduleAndCeremonialRoutes(app, { store, wsHub, auditLogger, envResolver });
  registerPostEventRoutes(app, { store, wsHub, auditLogger, envResolver });
  registerAvatarRoutes(app, store, avatarJobManager, wsHub, envResolver);
  const publicBaseUrlResolver = () =>
    settingsStore.getEffectiveEnv(options.ttsEnv ?? process.env).PUBLIC_BASE_URL;

  app.get("/api/health", async (_req, res) => {
    const requestId = getRequestId(res);
    const timestamp = new Date().toISOString();
    const uptimeSec = Math.floor(process.uptime());
    try {
      if (options.healthCheck) {
        await options.healthCheck();
      } else {
        await checkDefaultStorageHealth(store);
      }
      return res.status(200).json({
        status: "ok",
        timestamp,
        uptimeSec,
        checks: { storage: "ok" },
        requestId,
      });
    } catch {
      return res.status(503).json({
        status: "degraded",
        timestamp,
        uptimeSec,
        checks: { storage: "error" },
        error: {
          code: "STORAGE_UNAVAILABLE",
          message: "Armazenamento indisponível.",
          requestId,
        },
      });
    }
  });

  app.get("/api/network/info", (req, res) => {
    const network = resolvePublicBaseUrl({
      configuredPublicBaseUrl: publicBaseUrlResolver(),
      hostLanIp: (options.ttsEnv ?? process.env).HOST_LAN_IP,
      reqProtocol: req.protocol,
      reqHost: req.get("host"),
      httpsPort: options.httpsPort,
    });
    return res.json(network);
  });

  app.use("/api/settings", requireRole(["ADMIN"], envResolver));
  registerSettingsRoutes(app, settingsStore, {
    ttsFetch: options.ttsFetch,
    ttsEnv: options.ttsEnv,
    tripoFetch: options.tripoFetch,
    elevenLabsAuth,
    uploadsDir: store.getUploadsDir(),
  });
  registerElevenLabsVoiceRoutes(app, settingsStore, {
    fetchImpl: options.elevenlabsFetch ?? options.ttsFetch,
    ttsEnv: options.ttsEnv,
    elevenLabsAuth,
  });
  registerElevenLabsAuthRoutes(app, settingsStore, elevenLabsAuth, {
    ttsEnv: options.ttsEnv,
  });

  const ttsEnv = options.ttsEnv ?? process.env;
  const rawTtsLimit = Number(ttsEnv.TTS_RATE_LIMIT_PER_MIN);
  const ttsRateLimitPerMin = Number.isFinite(rawTtsLimit) && rawTtsLimit > 0 ? rawTtsLimit : 60;
  const ttsRateLimiter = createFixedWindowRateLimiter({
    maxRequests: ttsRateLimitPerMin,
    windowMs: 60_000,
  });

  app.post("/api/tts/announce", async (req, res) => {
    const requestId = getRequestId(res);
    const baseEnv = options.ttsEnv ?? process.env;

    if (baseEnv.TTS_REQUIRE_AUTH?.trim().toLowerCase() === "true") {
      const user = await getSessionUser(req, envResolver());
      if (!user) {
        return res.status(401).json({
          error: {
            code: "AUTH_REQUIRED",
            message: "Faça login com sua conta institucional para usar o anúncio por voz.",
            requestId,
          },
        });
      }
    }

    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const rateCheck = ttsRateLimiter.consume(clientIp);
    if (rateCheck.limited) {
      res.setHeader("Retry-After", String(rateCheck.retryAfterSec));
      return res.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message: "Muitas solicitações de voz. Aguarde alguns segundos.",
          requestId,
        },
      });
    }

    const parsed = parseTtsRequestBody(req.body);
    if (!parsed.ok) {
      return res.status(400).json({
        error: {
          code: "INVALID_TTS_REQUEST",
          message: parsed.message,
          requestId,
        },
      });
    }

    const abortController = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const resolved = resolveEffectiveElevenLabsEnv(settingsStore, baseEnv, elevenLabsAuth);
    const ttsOpts = {
      mode: parsed.mode,
      voice: parsed.voice,
      customVoiceId: parsed.customVoiceId,
      pronunciationGlossary: parsed.pronunciationGlossary,
      voiceSettings: settingsStore.getVoiceSettings(),
      signal: abortController.signal,
      fetchImpl: options.ttsFetch,
    };

    let result = await synthesizeElevenLabsSpeech(parsed.text, {
      ...ttsOpts,
      env: resolved.env,
    });

    if (!result.ok && resolved.source === "oauth" && result.upstreamStatus === 401) {
      const refreshed = await elevenLabsAuth.refreshOAuthToken();
      if (refreshed) {
        result = await synthesizeElevenLabsSpeech(parsed.text, {
          ...ttsOpts,
          env: { ...resolved.env, ELEVENLABS_OAUTH_TOKEN: refreshed },
        });
      }
    }

    if (!result.ok) {
      const details = [
        result.upstreamStatus ? `upstream=${result.upstreamStatus}` : "",
        result.reason ? `reason=${result.reason}` : "",
      ]
        .filter(Boolean)
        .join(" ");
      logTts(`tts failed [${requestId}] code=${result.code}${details ? ` ${details}` : ""}`);
      return res.status(result.status).json({
        error: {
          code: result.code,
          message: result.message,
          requestId,
        },
      });
    }

    res.setHeader("Content-Type", result.contentType);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(Buffer.from(result.audioBuffer));
  });

  httpServer.on("close", () => {
    ttsRateLimiter.dispose();
    wsHub?.close();
    void closeOraclePool();
  });

  app.use("/api/*", (req, res) => {
    return res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: `Rota da API não encontrada: ${req.method} ${req.originalUrl}`,
      },
    });
  });

  app.use(createErrorHandlerMiddleware(options.logger));

  return httpServer;
}
