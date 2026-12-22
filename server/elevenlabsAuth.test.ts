import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  ElevenLabsAuthError,
  ElevenLabsAuthManager,
  decorateElevenLabsPublicStatus,
  extractBearerToken,
  parseOAuthCallbackParams,
  resolveEffectiveElevenLabsEnv,
} from "./elevenlabsAuth";
import { FileSettingsStore } from "./storage/settingsStore";
import { registerElevenLabsAuthRoutes } from "./routes/elevenlabsAuth";

async function writeMockCliScript(dir: string): Promise<string> {
  const scriptPath = path.join(dir, "mock-elevenlabs.mjs");
  const script = `
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const args = process.argv.slice(2);
const cfgHome = process.env.XDG_CONFIG_HOME;
const keyringDir = path.join(cfgHome, "elevenlabs");
const keyringFile = path.join(keyringDir, "auth-keyring.json");

if (args[0] === "auth" && args[1] === "login") {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/callback" && url.searchParams.get("code") === "ok_code" && url.searchParams.get("state") === "ok_state") {
      fs.mkdirSync(keyringDir, { recursive: true });
      fs.writeFileSync(keyringFile, JSON.stringify({ OAuth: "oauth_mock_token_xyz" }));
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("ok");
      setTimeout(() => { server.close(() => process.exit(0)); }, 20);
      return;
    }
    res.writeHead(400);
    res.end("bad");
  });
  server.listen(0, "127.0.0.1", () => {
    const port = server.address().port;
    console.error("Opening browser to authenticate…");
    console.error("  URL: https://elevenlabs.io/app/oauth/authorize?client_id=test&state=ok_state");
    console.error("  Listening on http://localhost:" + port + "/callback");
  });
} else if (args[0] === "auth" && args[1] === "logout") {
  fs.rmSync(keyringFile, { force: true });
  process.exit(0);
} else {
  process.exit(0);
}
`;
  await fs.writeFile(scriptPath, script, "utf8");
  return scriptPath;
}

describe("elevenlabsAuth", () => {
  it("extracts bearer tokens from raw string and JSON keyring formats", () => {
    assert.equal(extractBearerToken("tok_raw_123"), "tok_raw_123");
    assert.equal(
      extractBearerToken(JSON.stringify({ access_token: "tok_json_456" })),
      "tok_json_456"
    );
    assert.equal(extractBearerToken({ accessToken: "tok_obj_789" }), "tok_obj_789");
    assert.equal(extractBearerToken("   "), null);
    assert.equal(extractBearerToken(null), null);
  });

  it("validates callback URLs and rejects non-localhost SSRF targets", () => {
    const ok = parseOAuthCallbackParams(
      "http://localhost:8484/callback?code=abc123&state=xyz789&iss=https%3A%2F%2Fapi.us.elevenlabs.io"
    );
    assert.deepEqual(ok, {
      code: "abc123",
      state: "xyz789",
      iss: "https://api.us.elevenlabs.io",
    });

    assert.throws(
      () => parseOAuthCallbackParams("https://evil.example/callback?code=abc&state=xyz"),
      (err) => err instanceof ElevenLabsAuthError && err.statusCode === 400
    );
    assert.throws(
      () => parseOAuthCallbackParams("http://localhost:8484/callback?code=only_code"),
      (err) => err instanceof ElevenLabsAuthError && err.statusCode === 400
    );
  });

  it("resolves credential precedence (saved account > OAuth > env) and decorates public status", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-el-auth-prec-"));
    const cfgDir = path.join(tempDir, "cli-cfg");
    await fs.mkdir(path.join(cfgDir, "elevenlabs"), { recursive: true });
    await fs.writeFile(
      path.join(cfgDir, "elevenlabs", "auth-keyring.json"),
      JSON.stringify({ OAuth: "oauth_tok_abc" }),
      "utf8"
    );

    const store = new FileSettingsStore(tempDir);
    await store.ensureLoaded();
    const authMgr = new ElevenLabsAuthManager({
      configDir: cfgDir,
      cliBin: process.execPath,
      enableBridge: false,
    });

    const baseEnv = { ELEVENLABS_API_KEY: "sk_env_old_key", ELEVENLABS_VOICE_ID: "JBFqnCBsd6RMkjVDRZzb" };

    // Without saved key, OAuth takes precedence over .env
    const resolvedOAuth = resolveEffectiveElevenLabsEnv(store, baseEnv, authMgr);
    assert.equal(resolvedOAuth.source, "oauth");
    assert.deepEqual(resolvedOAuth.credential, { type: "bearer", value: "oauth_tok_abc" });
    assert.equal(resolvedOAuth.env.ELEVENLABS_OAUTH_TOKEN, "oauth_tok_abc");
    assert.equal(resolvedOAuth.env.ELEVENLABS_API_KEY, undefined);

    const decoratedOAuth = decorateElevenLabsPublicStatus(
      store.getPublicStatus(baseEnv).elevenlabs,
      authMgr
    );
    assert.equal(decoratedOAuth.apiKeyConfigured, true);
    assert.equal(decoratedOAuth.apiKeySource, "oauth");
    assert.equal(decoratedOAuth.maskedApiKey, "OAuth (Navegador)");
    assert.equal(decoratedOAuth.ready, true);
    assert.equal(decoratedOAuth.oauth?.authenticated, true);

    // Explicit saved key overrides OAuth
    await store.updateSettings({ elevenlabsApiKey: "sk_saved_override_999" });
    const resolvedSaved = resolveEffectiveElevenLabsEnv(store, baseEnv, authMgr);
    assert.equal(resolvedSaved.source, "saved");
    assert.deepEqual(resolvedSaved.credential, {
      type: "apiKey",
      value: "sk_saved_override_999",
    });

    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("handles full start -> submit callback -> status -> logout flow over HTTP routes", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-el-auth-http-"));
    const cfgDir = path.join(tempDir, "cli-cfg");
    const scriptPath = await writeMockCliScript(tempDir);

    const store = new FileSettingsStore(tempDir);
    await store.ensureLoaded();
    const authMgr = new ElevenLabsAuthManager({
      configDir: cfgDir,
      cliBin: process.execPath,
      cliPrefixArgs: [scriptPath],
      enableBridge: false,
    });

    const app = express();
    app.use(express.json());
    registerElevenLabsAuthRoutes(app, store, authMgr, { ttsEnv: {} });
    const srv = createServer(app);
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

    try {
      const st0 = await (await fetch(`${baseUrl}/api/settings/elevenlabs/auth/status`)).json();
      assert.equal(st0.cliAvailable, true);
      assert.equal(st0.authenticated, false);

      const startRes = await fetch(`${baseUrl}/api/settings/elevenlabs/auth/start`, {
        method: "POST",
      });
      assert.equal(startRes.status, 200);
      const startJson = await startRes.json();
      assert.equal(startJson.ok, true);
      assert.match(startJson.authUrl, /^https:\/\/elevenlabs\.io\/app\/oauth\/authorize/);

      // Rejects non-localhost callback URL
      const badSubmit = await fetch(`${baseUrl}/api/settings/elevenlabs/auth/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: startJson.sessionId,
          callbackUrl: "https://evil.example/callback?code=ok_code&state=ok_state",
        }),
      });
      assert.equal(badSubmit.status, 400);

      // Accepts valid callback URL and persists token
      const submitRes = await fetch(`${baseUrl}/api/settings/elevenlabs/auth/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: startJson.sessionId,
          callbackUrl: "http://localhost:8484/callback?code=ok_code&state=ok_state",
        }),
      });
      assert.equal(submitRes.status, 200);
      const submitJson = await submitRes.json();
      assert.equal(submitJson.authenticated, true);
      assert.equal(submitJson.elevenlabs.apiKeySource, "oauth");
      assert.equal(authMgr.getOAuthToken(), "oauth_mock_token_xyz");

      // Logout clears keyring
      const logoutRes = await fetch(`${baseUrl}/api/settings/elevenlabs/auth/logout`, {
        method: "POST",
      });
      assert.equal(logoutRes.status, 200);
      const logoutJson = await logoutRes.json();
      assert.equal(logoutJson.elevenlabs.apiKeyConfigured, false);
      assert.equal(logoutJson.elevenlabs.oauth.authenticated, false);
      assert.equal(authMgr.getOAuthToken(), null);
    } finally {
      await authMgr.cancelLogin();
      await new Promise<void>((resolve) => srv.close(() => resolve()));
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("kills grandchild CLI process tree on cancel/restart so callback port is freed", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-el-auth-tree-"));
    const cfgDir = path.join(tempDir, "cli-cfg");
    const wrapperPath = path.join(tempDir, "wrapper-cli.mjs");
    const childPath = path.join(tempDir, "grandchild-cli.mjs");
    const pidFile = path.join(tempDir, "grandchild.pid");

    await fs.writeFile(
      childPath,
      `
import fs from "node:fs";
import http from "node:http";
fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
const server = http.createServer((_req, res) => { res.writeHead(200); res.end("ok"); });
server.listen(0, "127.0.0.1", () => {
  const port = server.address().port;
  console.error("  URL: https://elevenlabs.io/app/oauth/authorize?client_id=test&state=tree_state");
  console.error("  Listening on http://localhost:" + port + "/callback");
});
setInterval(() => {}, 1000);
`,
      "utf8"
    );

    await fs.writeFile(
      wrapperPath,
      `
import { execFileSync } from "node:child_process";
execFileSync(process.execPath, [${JSON.stringify(childPath)}], { stdio: "inherit" });
`,
      "utf8"
    );

    const authMgr = new ElevenLabsAuthManager({
      configDir: cfgDir,
      cliBin: process.execPath,
      cliPrefixArgs: [wrapperPath],
      enableBridge: false,
    });

    try {
      await authMgr.startLogin();
      const grandchildPid = Number.parseInt(await fs.readFile(pidFile, "utf8"), 10);
      assert.ok(Number.isFinite(grandchildPid) && grandchildPid > 0);

      // Process should be alive before cancel
      assert.doesNotThrow(() => process.kill(grandchildPid, 0));

      await authMgr.cancelLogin();

      // Grandchild must no longer be alive after cancelLogin resolves
      assert.throws(() => process.kill(grandchildPid, 0));
    } finally {
      await authMgr.cancelLogin();
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("bridges IPv4 127.0.0.1 callback to IPv6-only ::1 CLI without self-loop and preserves Host header", async () => {
    // Check if ::1 bind is supported in this environment
    const ipv6Supported = await new Promise<boolean>((resolve) => {
      const probe = createServer();
      probe.once("error", () => resolve(false));
      probe.listen(0, "::1", () => {
        probe.close(() => resolve(true));
      });
    });
    if (!ipv6Supported) return;

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-el-auth-bridge-"));
    const cfgDir = path.join(tempDir, "cli-cfg");
    const scriptPath = path.join(tempDir, "ipv6-cli.mjs");
    const capturedPath = path.join(tempDir, "captured.json");

    await fs.writeFile(
      scriptPath,
      `
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const keyringDir = path.join(process.env.XDG_CONFIG_HOME, "elevenlabs");
const keyringFile = path.join(keyringDir, "auth-keyring.json");

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  fs.writeFileSync(${JSON.stringify(capturedPath)}, JSON.stringify({
    pathname: url.pathname,
    code: url.searchParams.get("code"),
    state: url.searchParams.get("state"),
    iss: url.searchParams.get("iss"),
    host: req.headers.host,
  }));
  fs.mkdirSync(keyringDir, { recursive: true });
  fs.writeFileSync(keyringFile, JSON.stringify({ OAuth: "oauth_ipv6_bridge_token" }));
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("ok");
  setTimeout(() => server.close(() => process.exit(0)), 20);
});

server.listen(0, "::1", () => {
  const port = server.address().port;
  console.error("  URL: https://elevenlabs.io/app/oauth/authorize?client_id=test&state=v6_state");
  console.error("  Listening on http://localhost:" + port + "/callback");
});
`,
      "utf8"
    );

    const authMgr = new ElevenLabsAuthManager({
      configDir: cfgDir,
      cliBin: process.execPath,
      cliPrefixArgs: [scriptPath],
      enableBridge: true,
    });

    try {
      const started = await authMgr.startLogin();
      assert.equal(started.bridgeActive, true);

      const status = authMgr.getStatus();
      assert.equal(status.hasPendingSession, true);

      // Extract the ephemeral port from the auth/bridge? We can submit via 127.0.0.1 directly
      // by reading the port from the bridge or testing submitCallbackUrl, plus hit 127.0.0.1 bridge:
      // Let's inspect the port from the active bridge by calling submitCallbackUrl or hitting 127.0.0.1.
      // Since the mock CLI listens on ephemeral port, we can read it from the bridge or test submitCallbackUrl:
      // Actually, let's verify the 127.0.0.1 bridge directly by finding the port via lsof/or deterministic port!
      // Instead, use a free port chosen beforehand for the mock CLI so we can hit http://127.0.0.1:<port>/callback directly.
      await authMgr.cancelLogin();

      const freePort = await new Promise<number>((resolve) => {
        const s = createServer();
        s.listen(0, "::1", () => {
          const p = (s.address() as AddressInfo).port;
          s.close(() => resolve(p));
        });
      });

      await fs.writeFile(
        scriptPath,
        (await fs.readFile(scriptPath, "utf8")).replace("server.listen(0,", `server.listen(${freePort},`),
        "utf8"
      );

      const started2 = await authMgr.startLogin();
      assert.equal(started2.bridgeActive, true);

      const cbRes = await fetch(
        `http://127.0.0.1:${freePort}/callback?code=v6_code&state=v6_state&iss=https%3A%2F%2Fapi.us.elevenlabs.io`
      );
      assert.equal(cbRes.status, 200);

      const captured = JSON.parse(await fs.readFile(capturedPath, "utf8"));
      assert.equal(captured.pathname, "/callback");
      assert.equal(captured.code, "v6_code");
      assert.equal(captured.state, "v6_state");
      assert.equal(captured.iss, "https://api.us.elevenlabs.io");
      assert.equal(captured.host, `localhost:${freePort}`);

      // Wait briefly for CLI exit, then verify idempotent submitCallbackUrl succeeds when already authenticated
      await new Promise((r) => setTimeout(r, 80));
      assert.equal(authMgr.getOAuthToken(), "oauth_ipv6_bridge_token");
      await authMgr.submitCallbackUrl(
        started2.sessionId,
        `http://localhost:${freePort}/callback?code=v6_code&state=v6_state`
      );
    } finally {
      await authMgr.cancelLogin();
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("propagates sanitized CLI JSON error message when PKCE token exchange fails", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "sorteio-el-auth-err-"));
    const cfgDir = path.join(tempDir, "cli-cfg");
    const scriptPath = path.join(tempDir, "fail-cli.mjs");

    await fs.writeFile(
      scriptPath,
      `
import http from "node:http";
const server = http.createServer((_req, res) => {
  console.error(JSON.stringify({
    error: {
      code: 401,
      message: "PKCE token exchange failed (HTTP 400 Bad Request): invalid_grant Bearer secret_tok_abc"
    }
  }));
  res.writeHead(302, { Location: "https://elevenlabs.io/app/oauth/cli/error" });
  res.end();
  setTimeout(() => server.close(() => process.exit(2)), 20);
});
server.listen(0, "127.0.0.1", () => {
  const port = server.address().port;
  console.error("  URL: https://elevenlabs.io/app/oauth/authorize?client_id=test&state=err_state");
  console.error("  Listening on http://localhost:" + port + "/callback");
});
`,
      "utf8"
    );

    const authMgr = new ElevenLabsAuthManager({
      configDir: cfgDir,
      cliBin: process.execPath,
      cliPrefixArgs: [scriptPath],
      enableBridge: false,
    });

    try {
      const started = await authMgr.startLogin();
      await assert.rejects(
        () =>
          authMgr.submitCallbackUrl(
            started.sessionId,
            "http://localhost:8484/callback?code=bad_code&state=err_state"
          ),
        (err: unknown) => {
          assert.ok(err instanceof ElevenLabsAuthError);
          assert.equal(err.code, "OAUTH_EXCHANGE_FAILED");
          assert.match(err.message, /PKCE token exchange failed/);
          assert.doesNotMatch(err.message, /secret_tok_abc/);
          assert.match(err.message, /Bearer \[REDACTED\]/);
          return true;
        }
      );
    } finally {
      await authMgr.cancelLogin();
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});
