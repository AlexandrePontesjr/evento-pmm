import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { DrawRecord } from "@shared/campaignSchema";
import { consumeRemoteDraw, reconcileRemoteDraw } from "./remoteDrawGuard";

function makeDraw(id: string, status: DrawRecord["status"] = "confirmed"): DrawRecord {
  return {
    id,
    participantNumero: 1,
    participantNome: "Maria Silva",
    status,
    drawnAt: "2026-12-17T12:00:00.000Z",
    auditHash: "abc123def456",
  };
}

describe("remoteDrawGuard", () => {
  it("clears remoteDraw once the stage consumes its draw id", () => {
    const draw = makeDraw("draw-1");
    assert.equal(consumeRemoteDraw(draw, "draw-1"), null);
    assert.equal(consumeRemoteDraw(null, "draw-1"), null);
  });

  it("keeps a newer remoteDraw if an older draw id is reported as consumed", () => {
    const newer = makeDraw("draw-2");
    assert.equal(consumeRemoteDraw(newer, "draw-1"), newer);
  });

  it("clears stale remoteDraw when campaign draws are reset (e.g. CSV participant upload)", () => {
    const previous = makeDraw("draw-old");
    assert.equal(reconcileRemoteDraw(previous, []), null);
  });

  it("clears remoteDraw when the draw was marked absent", () => {
    const previous = makeDraw("draw-1");
    assert.equal(reconcileRemoteDraw(previous, [makeDraw("draw-1", "absent")]), null);
  });

  it("retains remoteDraw while it is still present and confirmed in campaign draws", () => {
    const active = makeDraw("draw-2");
    assert.equal(reconcileRemoteDraw(active, [makeDraw("draw-1"), active]), active);
  });
});
