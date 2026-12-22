import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  collectTlsSans,
  ensureTlsCertificate,
  isOpenSslAvailable,
} from "./httpsCert";

describe("HTTPS local TLS certificate helper", () => {
  it("collects deduplicated SANs for localhost, hostLanIp, publicBaseUrl, extraSans, and interfaces", () => {
    const mockIfaces = {
      enp1s0f0: [
        { address: "172.19.10.81", netmask: "255.255.254.0", family: "IPv4", mac: "", internal: false, cidr: null },
      ],
      lo: [
        { address: "127.0.0.1", netmask: "255.0.0.0", family: "IPv4", mac: "", internal: true, cidr: null },
      ],
    } as unknown as ReturnType<typeof os.networkInterfaces>;

    const sans = collectTlsSans({
      hostLanIp: "172.19.10.81",
      publicBaseUrl: "https://sorteio.pmm.local:5443/",
      extraSans: "192.168.1.50, cabine.local",
      interfaces: mockIfaces,
    });

    assert.ok(sans.includes("DNS:localhost"));
    assert.ok(sans.includes("IP:127.0.0.1"));
    assert.ok(sans.includes("IP:::1"));
    assert.ok(sans.includes("IP:172.19.10.81"));
    assert.ok(sans.includes("IP:192.168.1.50"));
    assert.ok(sans.includes("DNS:sorteio.pmm.local"));
    assert.ok(sans.includes("DNS:cabine.local"));
    assert.equal(sans.filter((s) => s === "IP:172.19.10.81").length, 1);
  });

  it("generates, reuses, regenerates on expanded SANs, cleans openssl.cnf, and handles failure deterministically", async () => {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "sorteio-pmm-tls-mock-"));
    try {
      let calls = 0;
      let capturedConfig = "";
      const fakeExec = (_cmd: string, args: readonly string[]) => {
        calls += 1;
        const keyOut = args[args.indexOf("-keyout") + 1];
        const certOut = args[args.indexOf("-out") + 1];
        const cfgPath = args[args.indexOf("-config") + 1];
        capturedConfig = fs.readFileSync(cfgPath, "utf8");
        fs.writeFileSync(keyOut, `-----BEGIN PRIVATE KEY-----\nKEY-${calls}\n-----END PRIVATE KEY-----\n`);
        fs.writeFileSync(certOut, `-----BEGIN CERTIFICATE-----\nCERT-${calls}\n-----END CERTIFICATE-----\n`);
        return Buffer.alloc(0);
      };

      const initialSans = ["DNS:localhost", "IP:127.0.0.1", "IP:172.19.10.81"];
      const first = ensureTlsCertificate({
        certsDir: tmpDir,
        sans: initialSans,
        execFileSyncImpl: fakeExec as unknown as typeof import("node:child_process").execFileSync,
        logger: () => undefined,
      });

      assert.ok(first);
      assert.equal(first.generated, true);
      assert.equal(calls, 1);
      assert.match(capturedConfig, /DNS\.1 = localhost/);
      assert.match(capturedConfig, /IP\.2 = 172\.19\.10\.81/);
      assert.equal(fs.existsSync(path.join(tmpDir, "openssl.cnf")), false);

      const reused = ensureTlsCertificate({
        certsDir: tmpDir,
        sans: initialSans,
        execFileSyncImpl: fakeExec as unknown as typeof import("node:child_process").execFileSync,
        logger: () => undefined,
      });
      assert.ok(reused);
      assert.equal(reused.generated, false);
      assert.equal(calls, 1);

      const expanded = ensureTlsCertificate({
        certsDir: tmpDir,
        sans: [...initialSans, "IP:192.168.10.25"],
        execFileSyncImpl: fakeExec as unknown as typeof import("node:child_process").execFileSync,
        logger: () => undefined,
      });
      assert.ok(expanded);
      assert.equal(expanded.generated, true);
      assert.equal(calls, 2);

      const failedDir = await fsp.mkdtemp(path.join(os.tmpdir(), "sorteio-pmm-tls-fail-"));
      try {
        const failed = ensureTlsCertificate({
          certsDir: failedDir,
          sans: initialSans,
          execFileSyncImpl: (() => {
            throw new Error("boom");
          }) as unknown as typeof import("node:child_process").execFileSync,
          logger: () => undefined,
        });
        assert.equal(failed, null);
        assert.equal(fs.existsSync(path.join(failedDir, "openssl.cnf")), false);
      } finally {
        await fsp.rm(failedDir, { recursive: true, force: true });
      }
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("generates a self-signed cert, reuses it on identical SANs, and regenerates when SANs expand", async (t) => {
    if (!isOpenSslAvailable()) {
      t.skip("openssl binary not available in this environment");
      return;
    }

    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "sorteio-pmm-tls-"));
    try {
      const initialSans = ["DNS:localhost", "IP:127.0.0.1", "IP:172.19.10.81"];
      const first = ensureTlsCertificate({
        certsDir: tmpDir,
        sans: initialSans,
        logger: () => undefined,
      });
      assert.ok(first, "expected openssl to generate certificate");
      assert.equal(first.generated, true);
      assert.match(first.cert.toString("utf8"), /BEGIN CERTIFICATE/);
      assert.match(first.key.toString("utf8"), /BEGIN PRIVATE KEY|BEGIN RSA PRIVATE KEY/);

      const reused = ensureTlsCertificate({
        certsDir: tmpDir,
        sans: initialSans,
        logger: () => undefined,
      });
      assert.ok(reused);
      assert.equal(reused.generated, false);
      assert.equal(reused.cert.toString("utf8"), first.cert.toString("utf8"));

      const expanded = ensureTlsCertificate({
        certsDir: tmpDir,
        sans: [...initialSans, "IP:192.168.10.25"],
        logger: () => undefined,
      });
      assert.ok(expanded);
      assert.equal(expanded.generated, true);
      assert.notEqual(expanded.cert.toString("utf8"), first.cert.toString("utf8"));
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
