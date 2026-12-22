import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CustomAvatar } from "@shared/campaignSchema";
import {
  DEFAULT_AVATAR_ID,
  DRAWS_PER_AVATAR,
  advanceAvatarRotation,
  buildStagePatchFromLineup,
  getAvatarConfig,
  getAvatarRotationForTotalDraws,
  getNextLineupAvatarId,
  isAvatarId,
  listAllAvailableAvatars,
  resolveAvatarLineup,
  resolveStageAvatarFromLineup,
  shouldRotateAvatar,
  toggleAvatarId,
} from "./avatarCatalog";

const CUSTOM_BEATRIZ: CustomAvatar = {
  id: "av-beatriz",
  displayName: "Beatriz",
  modelPath: "/uploads/avatars/av-beatriz.glb",
  previewImageUrl: "/uploads/avatars/av-beatriz-preview.png",
  voiceSlot: "default",
  customVoiceId: "voice-bea-123",
  hasEmbeddedAnimations: true,
  hasMixamoRig: true,
  source: "glb_upload",
  createdAt: "2026-12-16T20:00:00.000Z",
};

const CUSTOM_ALEX: CustomAvatar = {
  id: "av-alex",
  displayName: "Alexandre",
  modelPath: "/uploads/avatars/av-alex.glb",
  voiceSlot: "secret",
  hasEmbeddedAnimations: false,
  hasMixamoRig: true,
  source: "ai_pipeline",
  createdAt: "2026-12-16T20:01:00.000Z",
};

describe("avatarCatalog", () => {
  it("defaults to Botelinho so the secret avatar stays hidden until switched", () => {
    assert.equal(DEFAULT_AVATAR_ID, "default");
    const defaultAvatar = getAvatarConfig(DEFAULT_AVATAR_ID);
    assert.equal(defaultAvatar.id, "default");
    assert.equal(defaultAvatar.modelPath, "/models/botelinho-2.glb");
    assert.equal(defaultAvatar.voice, "default");
  });

  it("maps the secret avatar to secret.glb and ElevenLabs secret voice", () => {
    const secretAvatar = getAvatarConfig("secret");
    assert.equal(secretAvatar.id, "secret");
    assert.equal(secretAvatar.modelPath, "/models/secret.glb");
    assert.equal(secretAvatar.voice, "secret");
  });

  it("toggles cleanly back and forth between default and secret avatars", () => {
    assert.equal(toggleAvatarId("default"), "secret");
    assert.equal(toggleAvatarId("secret"), "default");
  });

  it("validates AvatarId values including built-in Beatriz and RenatinhoJr", () => {
    assert.equal(isAvatarId("default"), true);
    assert.equal(isAvatarId("secret"), true);
    assert.equal(isAvatarId("beatriz"), true);
    assert.equal(isAvatarId("renatinho"), true);
    assert.equal(isAvatarId("other"), false);
    assert.equal(isAvatarId(null), false);

    const beatriz = getAvatarConfig("beatriz");
    assert.equal(beatriz.modelPath, "/models/beatriz.glb");
    assert.equal(beatriz.displayName, "Beatriz");
    assert.equal(beatriz.voice, "beatriz");

    const renatinho = getAvatarConfig("renatinho");
    assert.equal(renatinho.modelPath, "/models/renatinho-jr.glb");
    assert.equal(renatinho.displayName, "RenatinhoJr");
    assert.equal(renatinho.voice, "renato");
  });

  it("rotates avatars every 3 draws by default and supports custom intervals", () => {
    assert.equal(DRAWS_PER_AVATAR, 3);
    assert.equal(shouldRotateAvatar(0), false);
    assert.equal(shouldRotateAvatar(1), false);
    assert.equal(shouldRotateAvatar(2), false);
    assert.equal(shouldRotateAvatar(3), true);
    assert.equal(shouldRotateAvatar(1, 1), true);
    assert.equal(shouldRotateAvatar(4, 5), false);
    assert.equal(shouldRotateAvatar(5, 5), true);

    assert.deepEqual(
      advanceAvatarRotation({ avatarId: "default", drawsWithCurrentAvatar: 2 }),
      { avatarId: "default", drawsWithCurrentAvatar: 2 }
    );
    assert.deepEqual(
      advanceAvatarRotation({ avatarId: "default", drawsWithCurrentAvatar: 3 }),
      { avatarId: "secret", drawsWithCurrentAvatar: 0 }
    );
    assert.deepEqual(
      advanceAvatarRotation({ avatarId: "secret", drawsWithCurrentAvatar: 3 }),
      { avatarId: "default", drawsWithCurrentAvatar: 0 }
    );
  });

  it("computes rotation state from total draws across blocks of 3", () => {
    assert.deepEqual(getAvatarRotationForTotalDraws(0), { avatarId: "default", drawsWithCurrentAvatar: 0 });
    assert.deepEqual(getAvatarRotationForTotalDraws(1), { avatarId: "default", drawsWithCurrentAvatar: 1 });
    assert.deepEqual(getAvatarRotationForTotalDraws(2), { avatarId: "default", drawsWithCurrentAvatar: 2 });
    assert.deepEqual(getAvatarRotationForTotalDraws(3), { avatarId: "secret", drawsWithCurrentAvatar: 0 });
    assert.deepEqual(getAvatarRotationForTotalDraws(4), { avatarId: "secret", drawsWithCurrentAvatar: 1 });
    assert.deepEqual(getAvatarRotationForTotalDraws(5), { avatarId: "secret", drawsWithCurrentAvatar: 2 });
    assert.deepEqual(getAvatarRotationForTotalDraws(6), { avatarId: "default", drawsWithCurrentAvatar: 0 });
  });

  it("lists built-in and custom avatars together for lineup controls", () => {
    const all = listAllAvailableAvatars([CUSTOM_BEATRIZ, CUSTOM_ALEX]);
    assert.deepEqual(
      all.map((a) => ({ id: a.id, isCustom: a.isCustom })),
      [
        { id: "default", isCustom: false },
        { id: "secret", isCustom: false },
        { id: "beatriz", isCustom: false },
        { id: "renatinho", isCustom: false },
        { id: "av-beatriz", isCustom: true },
        { id: "av-alex", isCustom: true },
      ]
    );
    assert.equal(all[4].customVoiceId, "voice-bea-123");
  });

  it("resolves ordered multi-avatar lineup from avatarPool and falls back safely for legacy or deleted ids", () => {
    const customPool = resolveAvatarLineup(
      { avatarMode: "rotating", avatarPool: ["av-beatriz", "default", "av-beatriz", "missing-id", "secret"] },
      [CUSTOM_BEATRIZ]
    );
    assert.deepEqual(
      customPool.map((a) => a.id),
      ["av-beatriz", "default", "secret"]
    );

    // Deleted-only pool falls back to Botelinho
    const deletedFallback = resolveAvatarLineup(
      { avatarMode: "rotating", avatarPool: ["deleted-1"] },
      [CUSTOM_BEATRIZ]
    );
    assert.deepEqual(
      deletedFallback.map((a) => a.id),
      ["default"]
    );

    // Disabled stage returns empty lineup
    assert.deepEqual(
      resolveAvatarLineup({ avatarMode: "none", avatarPool: ["default", "av-beatriz"] }, [CUSTOM_BEATRIZ]),
      []
    );

    // Legacy campaigns without avatarPool preserve exact previous behavior
    assert.deepEqual(
      resolveAvatarLineup({ avatarMode: "rotating" }, [CUSTOM_BEATRIZ]).map((a) => a.id),
      ["default", "secret"]
    );
    assert.deepEqual(
      resolveAvatarLineup({ avatarMode: "botelinho" }, [CUSTOM_BEATRIZ]).map((a) => a.id),
      ["default"]
    );
    assert.deepEqual(
      resolveAvatarLineup({ avatarMode: "secret" }, [CUSTOM_BEATRIZ]).map((a) => a.id),
      ["secret"]
    );
    assert.deepEqual(
      resolveAvatarLineup({ avatarMode: "custom", activeAvatarId: "av-beatriz" }, [CUSTOM_BEATRIZ]).map((a) => a.id),
      ["av-beatriz"]
    );
  });

  it("resolves active avatar and cycles cleanly across multi-avatar lineups", () => {
    const lineup = resolveAvatarLineup(
      { avatarMode: "rotating", avatarPool: ["default", "av-beatriz", "secret"] },
      [CUSTOM_BEATRIZ]
    );

    assert.equal(resolveStageAvatarFromLineup("av-beatriz", lineup)?.id, "av-beatriz");
    assert.equal(resolveStageAvatarFromLineup("unknown", lineup)?.id, "default");
    assert.equal(resolveStageAvatarFromLineup("default", []), null);

    assert.equal(getNextLineupAvatarId("default", lineup), "av-beatriz");
    assert.equal(getNextLineupAvatarId("av-beatriz", lineup), "secret");
    assert.equal(getNextLineupAvatarId("secret", lineup), "default");
    assert.equal(getNextLineupAvatarId("unknown", lineup), "default");
  });

  it("builds backward-compatible stage patches from visual lineup selections", () => {
    assert.deepEqual(buildStagePatchFromLineup(["default"], 5, false), {
      avatarMode: "none",
      activeAvatarId: undefined,
      avatarPool: [],
      drawsPerAvatar: 5,
    });
    assert.deepEqual(buildStagePatchFromLineup([], 3, true), {
      avatarMode: "none",
      activeAvatarId: undefined,
      avatarPool: [],
      drawsPerAvatar: 3,
    });
    assert.deepEqual(buildStagePatchFromLineup(["default"], 3, true), {
      avatarMode: "botelinho",
      activeAvatarId: undefined,
      avatarPool: ["default"],
      drawsPerAvatar: 3,
    });
    assert.deepEqual(buildStagePatchFromLineup(["secret"], 4, true), {
      avatarMode: "secret",
      activeAvatarId: undefined,
      avatarPool: ["secret"],
      drawsPerAvatar: 4,
    });
    assert.deepEqual(buildStagePatchFromLineup(["av-beatriz"], 2, true), {
      avatarMode: "custom",
      activeAvatarId: "av-beatriz",
      avatarPool: ["av-beatriz"],
      drawsPerAvatar: 2,
    });
    assert.deepEqual(buildStagePatchFromLineup(["av-beatriz", "default", "av-beatriz"], 2, true), {
      avatarMode: "rotating",
      activeAvatarId: undefined,
      avatarPool: ["av-beatriz", "default"],
      drawsPerAvatar: 2,
    });
  });
});
