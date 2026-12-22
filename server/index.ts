import express from "express";
import { createServer } from "http";
import { createServer as createHttpsServer, type Server as HttpsServer } from "https";
import path from "node:path";
import { loadLocalEnv } from "./env";
import { collectTlsSans, ensureTlsCertificate } from "./httpsCert";
import {
  apiRequestLoggerMiddleware,
  createErrorHandlerMiddleware,
  requestIdMiddleware,
} from "./http/observability";
import { registerProcessShutdownHooks, type ClosableServer } from "./http/shutdown";
import { detectLanIpv4 } from "./http/networkUrl";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { campaignStore } from "./storage/campaignStore";

loadLocalEnv();

const app = express();
app.set("trust proxy", 1);
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use(requestIdMiddleware);
app.use(apiRequestLoggerMiddleware(log));

app.use(
  express.json({
    limit: "8mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

(async () => {
  const httpsEnabled = process.env.HTTPS_ENABLED?.trim().toLowerCase() !== "false";
  const parsedHttpsPort = parseInt(process.env.HTTPS_PORT || "5443", 10);
  const httpsPort = Number.isFinite(parsedHttpsPort) && parsedHttpsPort > 0 ? parsedHttpsPort : 5443;

  let httpsServer: HttpsServer | undefined;
  let activeHttpsPort: number | undefined;

  if (httpsEnabled) {
    const certsDir = path.join(campaignStore.getBaseDir(), "certs");
    const sans = collectTlsSans({
      hostLanIp: process.env.HOST_LAN_IP,
      publicBaseUrl: process.env.PUBLIC_BASE_URL,
      extraSans: process.env.TLS_EXTRA_SANS,
    });
    const certBundle = ensureTlsCertificate({
      certsDir,
      sans,
      customCertPath: process.env.TLS_CERT_PATH?.trim() || undefined,
      customKeyPath: process.env.TLS_KEY_PATH?.trim() || undefined,
      logger: (msg) => log(msg, "https"),
    });

    if (certBundle) {
      httpsServer = createHttpsServer(
        {
          key: certBundle.key,
          cert: certBundle.cert,
        },
        app,
      );
      activeHttpsPort = httpsPort;
      log(
        `${certBundle.generated ? "generated" : "loaded"} TLS cert (${certBundle.sans.join(", ")})`,
        "https",
      );
    }
  }

  await registerRoutes(httpServer, app, {
    extraServers: httpsServer ? [httpsServer] : undefined,
    httpsPort: activeHttpsPort,
    logger: log,
  });

  app.use(createErrorHandlerMiddleware(log));

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  const hostHint = process.env.HOST_LAN_IP?.trim() || detectLanIpv4() || "localhost";
  const listenOptions = {
    host: "0.0.0.0",
    ...(process.platform !== "win32" ? { reusePort: true } : {}),
  };

  httpServer.listen(
    {
      ...listenOptions,
      port,
    },
    () => {
      log(`serving HTTP on http://0.0.0.0:${port} (LAN: http://${hostHint}:${port})`);
    },
  );

  if (httpsServer && activeHttpsPort) {
    httpsServer.on("error", (err) => {
      log(`failed to start HTTPS on port ${activeHttpsPort}: ${err.message}`, "https");
    });
    httpsServer.listen(
      {
        ...listenOptions,
        port: activeHttpsPort,
      },
      () => {
        log(
          `serving HTTPS on https://0.0.0.0:${activeHttpsPort} (LAN: https://${hostHint}:${activeHttpsPort})`,
          "https",
        );
      },
    );
  }

  const closableServers: ClosableServer[] = httpsServer ? [httpServer, httpsServer] : [httpServer];
  registerProcessShutdownHooks({
    servers: closableServers,
    logger: log,
  });
})();
