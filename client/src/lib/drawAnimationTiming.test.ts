import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_VOICE_EXTENSION_MS,
  MIN_TOTAL_ANIMATION_MS,
  WINNER_STAGE_RESET_DELAY_MS,
  computeAdaptiveTickDelayMs,
  computeDrawTimingPlan,
  resolveStageVisualState,
  shouldFinishSpinning,
} from "./drawAnimationTiming";

describe("computeAdaptiveTickDelayMs", () => {
  it("decreases tick delay monotonically as participant count grows", () => {
    const d2 = computeAdaptiveTickDelayMs(2);
    const d10 = computeAdaptiveTickDelayMs(10);
    const d50 = computeAdaptiveTickDelayMs(50);
    const d100 = computeAdaptiveTickDelayMs(100);
    const d400 = computeAdaptiveTickDelayMs(400);
    const d800 = computeAdaptiveTickDelayMs(800);

    assert.ok(d2 > d10, `expected d2 (${d2}) > d10 (${d10})`);
    assert.ok(d10 > d50, `expected d10 (${d10}) > d50 (${d50})`);
    assert.ok(d50 > d100, `expected d50 (${d50}) > d100 (${d100})`);
    assert.ok(d100 > d400, `expected d100 (${d100}) > d400 (${d400})`);
    assert.ok(d400 >= d800, `expected d400 (${d400}) >= d800 (${d800})`);
    assert.ok(d400 <= 30, `expected d400 (${d400}) <= 30ms`);
  });
});

describe("computeDrawTimingPlan", () => {
  it("enforces at least 5000ms total animation regardless of opening duration", () => {
    for (const openingDurationMs of [400, 1600, 3400]) {
      const plan = computeDrawTimingPlan({ participantCount: 400, openingDurationMs });
      assert.ok(
        plan.minTotalDurationMs >= MIN_TOTAL_ANIMATION_MS,
        `expected total >= 5000ms for opening=${openingDurationMs}, got ${plan.minTotalDurationMs}`
      );
      assert.equal(plan.maxSpinDurationMs, plan.minSpinDurationMs + MAX_VOICE_EXTENSION_MS);
    }
  });
});

describe("shouldFinishSpinning", () => {
  it("waits until minSpinDurationMs, extends while voice downloads, and caps at maxSpinDurationMs", () => {
    const minSpinDurationMs = 3400;
    const maxSpinDurationMs = 7400;

    assert.equal(
      shouldFinishSpinning({
        elapsedSpinMs: 2500,
        minSpinDurationMs,
        maxSpinDurationMs,
        isVoiceReady: true,
      }),
      false
    );

    assert.equal(
      shouldFinishSpinning({
        elapsedSpinMs: 3400,
        minSpinDurationMs,
        maxSpinDurationMs,
        isVoiceReady: true,
      }),
      true
    );

    assert.equal(
      shouldFinishSpinning({
        elapsedSpinMs: 4200,
        minSpinDurationMs,
        maxSpinDurationMs,
        isVoiceReady: false,
      }),
      false
    );

    assert.equal(
      shouldFinishSpinning({
        elapsedSpinMs: 4250,
        minSpinDurationMs,
        maxSpinDurationMs,
        isVoiceReady: true,
      }),
      true
    );

    assert.equal(
      shouldFinishSpinning({
        elapsedSpinMs: 7400,
        minSpinDurationMs,
        maxSpinDurationMs,
        isVoiceReady: false,
      }),
      true
    );
  });
});

describe("resolveStageVisualState", () => {
  it("keeps stageResetDelay at 3000ms and resets only winner state back to idle", () => {
    assert.equal(WINNER_STAGE_RESET_DELAY_MS, 3000);
    assert.equal(resolveStageVisualState("idle", false), "idle");
    assert.equal(resolveStageVisualState("idle", true), "idle");
    assert.equal(resolveStageVisualState("spinning", false), "spinning");
    assert.equal(resolveStageVisualState("spinning", true), "spinning");
    assert.equal(resolveStageVisualState("opening", false), "opening");
    assert.equal(resolveStageVisualState("opening", true), "opening");
    assert.equal(resolveStageVisualState("winner", false), "winner");
    assert.equal(resolveStageVisualState("winner", true), "idle");
  });
});
