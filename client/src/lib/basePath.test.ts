import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  APP_BASE_PATH,
  joinPublicUrl,
  normalizeBasePath,
  withBase,
} from "./basePath";

describe("basePath helpers", () => {
  it("loads safely in Node without Vite import.meta.env and defaults APP_BASE_PATH to empty string", () => {
    assert.equal(APP_BASE_PATH, "");
  });

  it("normalizes root, empty, and subpath base URLs cleanly", () => {
    assert.equal(normalizeBasePath("/"), "");
    assert.equal(normalizeBasePath(""), "");
    assert.equal(normalizeBasePath("   "), "");
    assert.equal(normalizeBasePath("/sorteio-pmm/"), "/sorteio-pmm");
    assert.equal(normalizeBasePath("sorteio-pmm"), "/sorteio-pmm");
    assert.equal(normalizeBasePath("///sorteio-pmm///"), "/sorteio-pmm");
  });

  it("prefixes relative paths with basePath while leaving absolute, data, blob, and already-prefixed URLs untouched", () => {
    assert.equal(withBase("/api/campaigns"), "/api/campaigns");
    assert.equal(withBase("/api/campaigns", "/sorteio-pmm"), "/sorteio-pmm/api/campaigns");
    assert.equal(withBase("api/campaigns", "/sorteio-pmm"), "/sorteio-pmm/api/campaigns");
    assert.equal(withBase("/sorteio-pmm/api/campaigns", "/sorteio-pmm"), "/sorteio-pmm/api/campaigns");
    assert.equal(withBase("/sorteio-pmm", "/sorteio-pmm"), "/sorteio-pmm");
    assert.equal(withBase("https://example.com/a.png", "/sorteio-pmm"), "https://example.com/a.png");
    assert.equal(withBase("data:image/png;base64,abc", "/sorteio-pmm"), "data:image/png;base64,abc");
    assert.equal(withBase("blob:http://localhost/123", "/sorteio-pmm"), "blob:http://localhost/123");
    assert.equal(withBase("", "/sorteio-pmm"), "");
  });

  it("joins origin/base URLs with route paths without duplicating basePath", () => {
    assert.equal(
      joinPublicUrl("https://sistemaspmm.manaus.am.gov.br/", "/cabine/foto/123", ""),
      "https://sistemaspmm.manaus.am.gov.br/cabine/foto/123"
    );
    assert.equal(
      joinPublicUrl("https://sistemaspmm.manaus.am.gov.br", "cabine/foto/123", "/sorteio-pmm"),
      "https://sistemaspmm.manaus.am.gov.br/sorteio-pmm/cabine/foto/123"
    );
    assert.equal(
      joinPublicUrl("https://sistemaspmm.manaus.am.gov.br/sorteio-pmm/", "/cabine/foto/123", "/sorteio-pmm"),
      "https://sistemaspmm.manaus.am.gov.br/sorteio-pmm/cabine/foto/123"
    );
  });
});
