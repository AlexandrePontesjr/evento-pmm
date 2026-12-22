import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  GLOBE_RADIUS,
  buildSphereShardBlueprints,
  easeOutExpo,
} from "./crystalBallSpecs";

describe("crystalBallSpecs", () => {
  it("generates shatterable glass shard blueprints with outward unit normals above the pedestal collar", () => {
    const ico = new THREE.IcosahedronGeometry(GLOBE_RADIUS, 1);
    const posAttr = ico.getAttribute("position");
    const shards = buildSphereShardBlueprints(posAttr.array, -0.92);
    ico.dispose();

    assert.ok(shards.length >= 40, `Expected at least 40 glass shards, got ${shards.length}`);
    for (const shard of shards) {
      assert.ok(shard.centroid[1] >= -0.92);
      const normalLen = Math.hypot(...shard.normal);
      assert.ok(Math.abs(normalLen - 1) < 1e-4);
      assert.equal(shard.localVertices.length, 3);
      assert.ok(shard.speed > 0);
      assert.ok(shard.delayMs >= 0);
    }
  });

  it("computes bounded easeOutExpo curve values", () => {
    assert.equal(easeOutExpo(0), 0);
    assert.equal(easeOutExpo(1), 1);
    assert.ok(easeOutExpo(0.25) > 0.7);
    assert.ok(easeOutExpo(0.5) > easeOutExpo(0.25));
  });
});
