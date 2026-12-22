import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_EVENT_WIFI,
  buildWifiQrPayload,
  escapeWifiQrValue,
  resolveCheckinQrUrl,
  sanitizeFilenamePart,
} from "./qrPrintHelpers";

describe("qrPrintHelpers", () => {
  it("escapa caracteres especiais no padrão QR de Wi-Fi", () => {
    assert.equal(escapeWifiQrValue("CONFRA-SEMAD"), "CONFRA-SEMAD");
    assert.equal(escapeWifiQrValue("rede;com:dois\\pontos,e\"aspas"), "rede\\;com\\:dois\\\\pontos\\,e\\\"aspas");
  });

  it("gera payload Wi-Fi padrão WPA2 para CONFRA-SEMAD / sorteio-pmm", () => {
    const payload = buildWifiQrPayload(DEFAULT_EVENT_WIFI);
    assert.equal(payload, "WIFI:T:WPA;S:CONFRA-SEMAD;P:sorteio-pmm;;");
  });

  it("gera payload Wi-Fi para rede aberta sem senha e retorna vazio quando SSID está vazio", () => {
    assert.equal(
      buildWifiQrPayload({ ssid: "CONFRA-LIVRE", password: "", security: "nopass" }),
      "WIFI:T:nopass;S:CONFRA-LIVRE;;"
    );
    assert.equal(
      buildWifiQrPayload({ ssid: "   ", password: "123", security: "WPA" }),
      ""
    );
  });

  it("resolve URL de check-in a partir de rota relativa, URL absoluta, fallback e bloqueia esquemas inválidos", () => {
    assert.deepEqual(
      resolveCheckinQrUrl("http://192.168.0.10:5000", "/evento/dsti-2026/checkin", "dsti-2026"),
      { url: "http://192.168.0.10:5000/evento/dsti-2026/checkin" }
    );

    assert.deepEqual(
      resolveCheckinQrUrl("http://192.168.0.10:5000", "evento/confra/checkin", "dsti-2026"),
      { url: "http://192.168.0.10:5000/evento/confra/checkin" }
    );

    assert.deepEqual(
      resolveCheckinQrUrl("http://192.168.0.10:5000", "https://sorteio.pmm.gov.br/evento/dsti-2026/checkin", "dsti-2026"),
      { url: "https://sorteio.pmm.gov.br/evento/dsti-2026/checkin" }
    );

    assert.deepEqual(
      resolveCheckinQrUrl("http://192.168.0.10:5000", "   ", "dsti-2026"),
      { url: "http://192.168.0.10:5000/evento/dsti-2026/checkin" }
    );

    const invalid = resolveCheckinQrUrl("http://192.168.0.10:5000", "javascript:alert(1)", "dsti-2026");
    assert.equal(invalid.url, "");
    assert.ok(invalid.error);

    const invalidData = resolveCheckinQrUrl("http://192.168.0.10:5000", "data:text/html,hi", "dsti-2026");
    assert.equal(invalidData.url, "");
    assert.ok(invalidData.error);
  });

  it("preserva sub-path /sorteio-pmm sem duplicar ao resolver URL de check-in", () => {
    assert.deepEqual(
      resolveCheckinQrUrl(
        "https://sistemaspmm.manaus.am.gov.br/sorteio-pmm",
        "/evento/dsti-2026/checkin",
        "dsti-2026",
        "/sorteio-pmm"
      ),
      { url: "https://sistemaspmm.manaus.am.gov.br/sorteio-pmm/evento/dsti-2026/checkin" }
    );

    assert.deepEqual(
      resolveCheckinQrUrl(
        "https://sistemaspmm.manaus.am.gov.br",
        "/evento/dsti-2026/checkin",
        "dsti-2026",
        "/sorteio-pmm"
      ),
      { url: "https://sistemaspmm.manaus.am.gov.br/sorteio-pmm/evento/dsti-2026/checkin" }
    );

    assert.deepEqual(
      resolveCheckinQrUrl(
        "https://sistemaspmm.manaus.am.gov.br/sorteio-pmm",
        "   ",
        "dsti-2026",
        "/sorteio-pmm"
      ),
      { url: "https://sistemaspmm.manaus.am.gov.br/sorteio-pmm/evento/dsti-2026/checkin" }
    );
  });

  it("sanitiza sufixos de nome de arquivo para download PNG", () => {
    assert.equal(sanitizeFilenamePart("dsti-2026 / Confraternização!"), "dsti-2026-confraternizacao");
    assert.equal(sanitizeFilenamePart("   "), "evento");
  });
});
