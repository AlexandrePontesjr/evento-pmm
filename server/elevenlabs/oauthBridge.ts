import http from "node:http";
import os from "node:os";
import { ElevenLabsAuthError, sanitizeAuthErrorMessage } from "./cliHelpers";

const CALLBACK_FORWARD_TIMEOUT_MS = 20_000;

function extractCallbackSearchParams(trimmed: string): URLSearchParams {
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    const normalized = trimmed.startsWith("?") ? trimmed.slice(1) : trimmed;
    return new URLSearchParams(normalized);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ElevenLabsAuthError(400, "INVALID_CALLBACK_URL", "URL de retorno inválida.");
  }
  if (parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new ElevenLabsAuthError(
      400,
      "INVALID_CALLBACK_URL",
      "A URL de retorno deve ser o redirecionamento localhost da ElevenLabs."
    );
  }
  return parsed.searchParams;
}

function extractSafeIss(searchParams: URLSearchParams): string | undefined {
  const rawIss = searchParams.get("iss")?.trim();
  if (!rawIss) return undefined;
  try {
    const issUrl = new URL(rawIss);
    return issUrl.protocol === "https:" ? rawIss : undefined;
  } catch {
    return undefined;
  }
}

export function parseOAuthCallbackParams(rawInput: string): {
  code: string;
  state: string;
  iss?: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new ElevenLabsAuthError(
      400,
      "INVALID_CALLBACK_URL",
      "Cole a URL de retorno gerada pelo navegador (ex.: http://localhost:8484/callback?code=...&state=...)."
    );
  }

  const searchParams = extractCallbackSearchParams(trimmed);
  const oauthError = searchParams.get("error");
  if (oauthError) {
    const desc = searchParams.get("error_description") || oauthError;
    throw new ElevenLabsAuthError(
      400,
      "OAUTH_ACCESS_DENIED",
      sanitizeAuthErrorMessage(`Autorização negada pela ElevenLabs: ${desc}`)
    );
  }

  const code = searchParams.get("code")?.trim() ?? "";
  const state = searchParams.get("state")?.trim() ?? "";
  if (!code || !state) {
    throw new ElevenLabsAuthError(
      400,
      "INVALID_CALLBACK_URL",
      "A URL colada não contém os parâmetros obrigatórios code e state."
    );
  }

  const iss = extractSafeIss(searchParams);
  return { code, state, ...(iss ? { iss } : {}) };
}

function forwardLoopbackRequest(
  host: string,
  port: number,
  pathWithQuery: string
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host,
        port,
        path: pathWithQuery,
        method: "GET",
        headers: { Host: `localhost:${port}` },
        timeout: CALLBACK_FORWARD_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode ?? 200,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("Callback forwarding timeout")));
    req.on("error", reject);
    req.end();
  });
}

export async function forwardToCliLoopback(
  port: number,
  pathWithQuery: string,
  preferredHost?: "127.0.0.1" | "::1"
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  const candidates: Array<"127.0.0.1" | "::1"> =
    preferredHost === "::1" ? ["::1", "127.0.0.1"] : ["127.0.0.1", "::1"];

  let lastError: unknown;
  for (const host of candidates) {
    try {
      return await forwardLoopbackRequest(host, port, pathWithQuery);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Callback forwarding failed");
}

function getNonLoopbackIpv4Addresses(): string[] {
  const ips: string[] = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal && entry.address) {
        ips.push(entry.address);
      }
    }
  }
  return ips;
}

function createBridgeServer(port: number, targetHost?: "127.0.0.1" | "::1"): http.Server {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? "/", `http://localhost:${port}`);
    if (req.method !== "GET" || reqUrl.pathname !== "/callback") {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const forwardPath = `/callback${reqUrl.search}`;
    void forwardToCliLoopback(port, forwardPath, targetHost)
      .then((upstream) => {
        const outHeaders: Record<string, string | string[]> = {};
        if (upstream.headers["content-type"]) outHeaders["Content-Type"] = upstream.headers["content-type"];
        if (upstream.headers.location) outHeaders.Location = upstream.headers.location;
        res.writeHead(upstream.statusCode, outHeaders);
        res.end(upstream.body);
      })
      .catch(() => {
        res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Não foi possível entregar o retorno OAuth ao CLI.");
      });
  });
}

function tryListenBridgeOnHost(
  port: number,
  host: string,
  targetHost?: "127.0.0.1" | "::1"
): Promise<{ server: http.Server | null; errorCode?: string }> {
  const server = createBridgeServer(port, targetHost);
  return new Promise((resolve) => {
    server.once("error", (err: NodeJS.ErrnoException) => {
      try {
        server.close();
      } catch {
        // ignore close errors
      }
      resolve({ server: null, errorCode: err.code });
    });
    server.listen(port, host, () => resolve({ server }));
  });
}

function closeBridgeServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

/**
 * Starts temporary HTTP callback bridges so IPv4/Docker redirects reach the ElevenLabs CLI loopback listener.
 */
export async function startCallbackBridges(port: number): Promise<{
  servers: http.Server[];
  cliLoopbackHost?: "127.0.0.1" | "::1";
}> {
  const servers: http.Server[] = [];
  const ipv4Loopback = await tryListenBridgeOnHost(port, "127.0.0.1", "::1");
  const ipv6Loopback = await tryListenBridgeOnHost(port, "::1", "127.0.0.1");

  let cliLoopbackHost: "127.0.0.1" | "::1" | undefined;
  if (ipv4Loopback.errorCode === "EADDRINUSE" && ipv6Loopback.server) {
    cliLoopbackHost = "127.0.0.1";
    servers.push(ipv6Loopback.server);
    if (ipv4Loopback.server) await closeBridgeServer(ipv4Loopback.server);
  } else if (ipv6Loopback.errorCode === "EADDRINUSE" && ipv4Loopback.server) {
    cliLoopbackHost = "::1";
    servers.push(ipv4Loopback.server);
    if (ipv6Loopback.server) await closeBridgeServer(ipv6Loopback.server);
  } else {
    if (ipv4Loopback.server) await closeBridgeServer(ipv4Loopback.server);
    if (ipv6Loopback.server) await closeBridgeServer(ipv6Loopback.server);
  }

  const containerIps = getNonLoopbackIpv4Addresses();
  const extraHosts =
    containerIps.length > 0 ? containerIps : cliLoopbackHost ? [] : ["0.0.0.0"];

  const extraResults = await Promise.all(
    extraHosts.map((host) => tryListenBridgeOnHost(port, host, cliLoopbackHost))
  );
  for (const res of extraResults) {
    if (res.server) servers.push(res.server);
  }
  return { servers, cliLoopbackHost };
}
