import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildManagerExplanationText,
  computeDrawChances,
  formatChancePct,
} from "./drawExplanationHelpers";

describe("drawExplanationHelpers", () => {
  it("computes exact probabilities for 100 participants and 10 prizes", () => {
    const res = computeDrawChances(100, 10);
    assert.equal(res.participants, 100);
    assert.equal(res.prizes, 10);
    assert.equal(res.firstRoundChancePct, 1);
    assert.equal(res.lastRoundEligible, 91);
    assert.ok(Math.abs(res.lastRoundChancePct - (100 / 91)) < 1e-9);
    assert.equal(res.overallChancePct, 10);
  });

  it("clamps prizes to participant count and handles invalid inputs safely", () => {
    const capped = computeDrawChances(5, 20);
    assert.equal(capped.prizes, 5);
    assert.equal(capped.lastRoundEligible, 1);
    assert.equal(capped.lastRoundChancePct, 100);
    assert.equal(capped.overallChancePct, 100);

    const floor = computeDrawChances(0, -3);
    assert.equal(floor.participants, 1);
    assert.equal(floor.prizes, 1);
    assert.equal(floor.overallChancePct, 100);
  });

  it("formats percentages in pt-BR and builds a readable summary for managers", () => {
    const summary = computeDrawChances(100, 10);
    assert.equal(formatChancePct(summary.overallChancePct), "10,00%");

    const text = buildManagerExplanationText(summary);
    assert.ok(text.includes("100 participantes e 10 prêmio(s)"));
    assert.ok(text.includes("crypto.randomInt"));
    assert.ok(text.includes("SHA-256"));
    assert.ok(text.includes("10,00%"));
  });
});
