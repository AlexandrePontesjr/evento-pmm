import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CustomAvatar } from "@shared/campaignSchema";
import type { StageAvatarConfig } from "@/lib/avatarCatalog";
import type { ElevenLabsVoiceSummary } from "@/lib/elevenlabsApi";
import type { ElevenLabsStatus } from "@/lib/settingsApi";
import {
  applyAvatarEventRoleChange,
  getAvatarInitials,
  getAvatarOriginSummary,
  getAvatarRigSummary,
  getAvatarToneGradient,
  moveAvatarInLineup,
  resolveAvatarEventSchedule,
  resolveAvatarVoiceSummary,
  resolveStageStatusBadge,
  resolveVoiceSlotLabel,
} from "./avatarStudioHelpers";

const BUILTIN_DEFAULT: StageAvatarConfig = {
  id: "default",
  modelPath: "/models/botelinho-2.glb",
  voice: "default",
  displayName: "Botelinho",
  messageTooltip: "Ouvir mensagem",
  isCustom: false,
};

const BUILTIN_SECRET: StageAvatarConfig = {
  id: "secret",
  modelPath: "/models/secret.glb",
  voice: "secret",
  displayName: "Avatar Secreto",
  messageTooltip: "Ouvir mensagem",
  isCustom: false,
};

const CUSTOM_MARIA: CustomAvatar = {
  id: "av-maria",
  displayName: "Maria (SEMAD)",
  modelPath: "/uploads/avatars/av-maria.glb",
  voiceSlot: "default",
  customVoiceId: "voice-clara-1",
  hasEmbeddedAnimations: false,
  hasMixamoRig: true,
  source: "glb_upload",
  createdAt: "2026-12-16T20:00:00.000Z",
};

const CUSTOM_AI: CustomAvatar = {
  id: "av-joao",
  displayName: "João DSTI",
  modelPath: "/uploads/avatars/av-joao.glb",
  voiceSlot: "renato",
  hasEmbeddedAnimations: true,
  hasMixamoRig: true,
  source: "ai_pipeline",
  createdAt: "2026-12-16T20:05:00.000Z",
};

const STAGE_MARIA: StageAvatarConfig = {
  id: CUSTOM_MARIA.id,
  modelPath: CUSTOM_MARIA.modelPath,
  voice: CUSTOM_MARIA.voiceSlot,
  customVoiceId: CUSTOM_MARIA.customVoiceId,
  displayName: CUSTOM_MARIA.displayName,
  messageTooltip: "Ouvir",
  isCustom: true,
};

const VOICES: ElevenLabsVoiceSummary[] = [
  {
    voiceId: "voice-clara-1",
    name: "Apresentadora Clara",
    category: "cloned",
    previewUrl: null,
    labels: {},
    languages: ["pt"],
    isCustom: true,
  },
  {
    voiceId: "voice-botelinho-1",
    name: "Botelinho Oficial",
    category: "premade",
    previewUrl: null,
    labels: {},
    languages: ["pt"],
    isCustom: false,
  },
];

const MOCK_ELEVENLABS: ElevenLabsStatus = {
  apiKeyConfigured: true,
  apiKeySource: "saved",
  voiceId: "voice-botelinho-1",
  voiceIdSource: "saved",
  secretVoiceId: "",
  secretVoiceIdSource: "default",
  renatoVoiceId: "",
  renatoVoiceIdSource: "default",
  beatrizVoiceId: "",
  beatrizVoiceIdSource: "default",
  modelId: "eleven_v4",
  modelIdSource: "default",
  voiceSettings: { enabled: false, stability: 0.5, similarityBoost: 0.75 },
  ready: true,
  accounts: [],
};

describe("avatarStudioHelpers", () => {
  it("computes deterministic avatar initials and tone gradients", () => {
    assert.equal(getAvatarInitials("Botelinho", "default"), "BT");
    assert.equal(getAvatarInitials("Avatar Secreto", "secret"), "SC");
    assert.equal(getAvatarInitials("Beatriz", "beatriz"), "BE");
    assert.equal(getAvatarInitials("RenatinhoJr", "renatinho"), "RJ");
    assert.equal(getAvatarInitials("Maria (SEMAD)", "av-maria"), "MS");
    assert.equal(getAvatarInitials("RenatoJr", "av-renato"), "RJ");
    assert.equal(getAvatarInitials("   ", "av-empty"), "AV");

    assert.equal(getAvatarToneGradient("default"), "linear-gradient(135deg,#1e7880,#0f4c52)");
    assert.equal(getAvatarToneGradient("secret"), "linear-gradient(135deg,#e11d48,#9f1239)");
    assert.equal(getAvatarToneGradient("beatriz"), "linear-gradient(135deg,#7c3aed,#4c1d95)");
    assert.equal(getAvatarToneGradient("renatinho"), "linear-gradient(135deg,#d97706,#92400e)");
    assert.ok(getAvatarToneGradient("av-maria").startsWith("linear-gradient("));
    assert.equal(getAvatarToneGradient("av-maria"), getAvatarToneGradient("av-maria"));
  });

  it("summarizes rig and model origin metadata accurately", () => {
    assert.equal(getAvatarRigSummary(BUILTIN_DEFAULT), "Nativo · Botelhinho");
    assert.equal(getAvatarRigSummary(BUILTIN_SECRET), "Nativo · Mascote Secreto");
    assert.equal(getAvatarRigSummary(STAGE_MARIA, CUSTOM_MARIA), "Rig Mixamo (Donor)");
    assert.equal(getAvatarRigSummary(STAGE_MARIA, CUSTOM_AI), "Animações próprias");
    assert.equal(
      getAvatarRigSummary(STAGE_MARIA, { ...CUSTOM_MARIA, hasMixamoRig: false }),
      "Modelo 3D (.glb)"
    );

    assert.deepEqual(getAvatarOriginSummary(BUILTIN_DEFAULT), {
      origin: "Nativo do sistema (.glb)",
      compatibility: "Clipes nativos com aplauso, fala e expressões faciais.",
    });
    assert.deepEqual(getAvatarOriginSummary(STAGE_MARIA, CUSTOM_MARIA), {
      origin: "Customizado (.glb)",
      compatibility: "Compatível com aplauso e fala em tempo real (Rig Mixamo).",
    });
    assert.deepEqual(getAvatarOriginSummary(STAGE_MARIA, CUSTOM_AI), {
      origin: "Foto + IA (.glb)",
      compatibility: "Possui animações próprias embutidas no modelo.",
    });
  });

  it("resolves voice summaries for built-in and custom avatars", () => {
    assert.equal(resolveVoiceSlotLabel("default"), "Padrão (Botelhinho)");
    assert.equal(resolveVoiceSlotLabel("secret"), "Secreta (Segunda Voz)");
    assert.equal(resolveVoiceSlotLabel("renato"), "RenatoJr");
    assert.equal(resolveVoiceSlotLabel("beatriz"), "Beatriz");

    assert.deepEqual(
      resolveAvatarVoiceSummary({
        avatar: BUILTIN_DEFAULT,
        voices: VOICES,
        elevenLabs: MOCK_ELEVENLABS,
      }),
      {
        currentVoiceLabel: "ElevenLabs · Botelinho Oficial",
        fallbackLabel: "Padrão (Botelhinho)",
        configuredVoiceId: "voice-botelinho-1",
        isBuiltin: true,
      }
    );

    assert.deepEqual(
      resolveAvatarVoiceSummary({
        avatar: BUILTIN_SECRET,
        voices: VOICES,
        elevenLabs: MOCK_ELEVENLABS,
      }),
      {
        currentVoiceLabel: "Secreta (Segunda Voz)",
        fallbackLabel: "Secreta (Segunda Voz)",
        configuredVoiceId: "",
        isBuiltin: true,
      }
    );

    assert.deepEqual(
      resolveAvatarVoiceSummary({
        avatar: STAGE_MARIA,
        custom: CUSTOM_MARIA,
        voices: VOICES,
        elevenLabs: MOCK_ELEVENLABS,
      }),
      {
        currentVoiceLabel: "ElevenLabs · Apresentadora Clara",
        fallbackLabel: "Padrão (Botelhinho)",
        configuredVoiceId: "voice-clara-1",
        isBuiltin: false,
      }
    );
  });

  it("resolves event schedule status and role transitions", () => {
    const all = [BUILTIN_DEFAULT, BUILTIN_SECRET, STAGE_MARIA];

    assert.deepEqual(
      resolveAvatarEventSchedule({
        avatarId: "av-maria",
        lineupIds: ["default", "av-maria"],
        drawsPerAvatar: 3,
        enabled: true,
        allAvatars: all,
      }),
      {
        role: "in_rotation",
        positionIndex: 1,
        totalInLineup: 2,
        statusLabel: "Escalado (#2)",
        detailLabel: "Troca a cada 3 sorteios",
      }
    );

    assert.deepEqual(
      resolveAvatarEventSchedule({
        avatarId: "default",
        lineupIds: ["default"],
        drawsPerAvatar: 3,
        enabled: true,
        allAvatars: all,
      }),
      {
        role: "solo",
        positionIndex: 0,
        totalInLineup: 1,
        statusLabel: "Somente este (Solo)",
        detailLabel: "Fixo durante todo o evento",
      }
    );

    assert.equal(
      resolveAvatarEventSchedule({
        avatarId: "secret",
        lineupIds: ["default", "av-maria"],
        drawsPerAvatar: 3,
        enabled: true,
        allAvatars: all,
      }).role,
      "outside"
    );

    assert.equal(
      resolveAvatarEventSchedule({
        avatarId: "default",
        lineupIds: [],
        drawsPerAvatar: 3,
        enabled: false,
        allAvatars: all,
      }).role,
      "disabled"
    );

    assert.deepEqual(
      applyAvatarEventRoleChange({
        avatarId: "av-maria",
        nextRole: "solo",
        currentIds: ["default", "secret"],
        drawsPerAvatar: 4,
      }),
      { enabled: true, selectedIds: ["av-maria"], drawsPerAvatar: 4 }
    );

    assert.deepEqual(
      applyAvatarEventRoleChange({
        avatarId: "av-maria",
        nextRole: "in_rotation",
        currentIds: ["default"],
        drawsPerAvatar: 3,
      }),
      { enabled: true, selectedIds: ["default", "av-maria"], drawsPerAvatar: 3 }
    );

    assert.deepEqual(
      applyAvatarEventRoleChange({
        avatarId: "av-maria",
        nextRole: "outside",
        currentIds: ["default", "av-maria"],
        drawsPerAvatar: 3,
      }),
      { enabled: true, selectedIds: ["default"], drawsPerAvatar: 3 }
    );

    assert.deepEqual(
      applyAvatarEventRoleChange({
        avatarId: "default",
        nextRole: "outside",
        currentIds: ["default"],
        drawsPerAvatar: 3,
      }),
      { enabled: false, selectedIds: [], drawsPerAvatar: 3 }
    );

    assert.deepEqual(
      applyAvatarEventRoleChange({
        avatarId: "default",
        nextRole: "disabled",
        currentIds: ["default", "av-maria"],
        drawsPerAvatar: 3,
      }),
      { enabled: false, selectedIds: [], drawsPerAvatar: 3 }
    );
  });

  it("moves avatars cleanly inside lineup and formats stage status badge", () => {
    assert.deepEqual(moveAvatarInLineup(["default", "av-maria", "secret"], "av-maria", -1), [
      "av-maria",
      "default",
      "secret",
    ]);
    assert.deepEqual(moveAvatarInLineup(["default", "av-maria"], "default", -1), [
      "default",
      "av-maria",
    ]);

    assert.deepEqual(resolveStageStatusBadge({ isClapping: true, isSpeaking: false, modelState: "ready" }), {
      label: "Aplaudindo",
      tone: "clap",
    });
    assert.deepEqual(resolveStageStatusBadge({ isClapping: false, isSpeaking: true, modelState: "ready" }), {
      label: "Falando",
      tone: "speak",
    });
    assert.deepEqual(resolveStageStatusBadge({ isClapping: false, isSpeaking: false, modelState: "loading" }), {
      label: "Carregando 3D",
      tone: "loading",
    });
    assert.deepEqual(resolveStageStatusBadge({ isClapping: false, isSpeaking: false, modelState: "error" }), {
      label: "Erro ao carregar",
      tone: "error",
    });
    assert.deepEqual(resolveStageStatusBadge({ isClapping: false, isSpeaking: false, modelState: "ready" }), {
      label: "Idle",
      tone: "idle",
    });
  });
});
