import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ACCENT_PROP_SPECS,
  CONFETTI_COLORS,
  MINI_BOX_SPECS,
  easeOutBack,
  easeOutCubic,
  easeOutQuart,
  easeOutWallDrop,
  parseHexInt,
} from "./giftBoxSpecs";

describe("giftBoxSpecs & easing helpers", () => {
  it("evaluates easing endpoints and expected rebound curves cleanly", () => {
    assert.equal(easeOutQuart(0), 0);
    assert.equal(easeOutQuart(1), 1);
    assert.ok(easeOutQuart(0.5) > 0.5);

    assert.equal(easeOutCubic(0), 0);
    assert.equal(easeOutCubic(1), 1);
    assert.ok(easeOutCubic(0.5) > 0.5);

    assert.equal(easeOutBack(0), 0);
    assert.equal(easeOutBack(1), 1);
    assert.ok(easeOutBack(0.75) > 1, "easeOutBack should overshoot past 1");

    assert.equal(easeOutWallDrop(0), 0);
    assert.equal(easeOutWallDrop(-0.2), 0);
    assert.equal(easeOutWallDrop(1), 1);
    assert.equal(easeOutWallDrop(1.5), 1);
    assert.ok(easeOutWallDrop(0.8) < 1 && easeOutWallDrop(0.8) > 0.85);
  });

  it("parses valid #RRGGBB hex strings and falls back safely otherwise", () => {
    assert.equal(parseHexInt("#1e7d86", 0xffffff), 0x1e7d86);
    assert.equal(parseHexInt("#FFC845", 0x000000), 0xffc845);
    assert.equal(parseHexInt("invalid", 0x123456), 0x123456);
    assert.equal(parseHexInt(undefined, 0x654321), 0x654321);
  });

  it("ships non-empty mini-box, accent-prop, and confetti specs", () => {
    assert.ok(CONFETTI_COLORS.length >= 6);
    assert.ok(MINI_BOX_SPECS.length >= 10);
    assert.ok(ACCENT_PROP_SPECS.length >= 8);
    for (const spec of MINI_BOX_SPECS) {
      assert.ok(spec.scale > 0);
      assert.equal(spec.target.length, 3);
      assert.equal(spec.rot.length, 3);
    }
  });
});
