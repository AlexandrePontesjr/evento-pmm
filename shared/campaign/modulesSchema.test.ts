import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CampaignModulesSchema,
  CampaignSchema,
  EVENT_PRESETS,
  LEGACY_DEFAULT_MODULES,
  MODULE_CATALOG,
  MODULE_IDS,
  buildCampaignSummary,
  createModulesFromPreset,
  createSeedDstiCampaign,
  isModuleEnabled,
  listEnabledModuleIds,
  mergeCampaignModules,
  resolveCampaignModules,
} from "../campaignSchema";

describe("modulesSchema & presets", () => {
  it("exposes all 14 catalog modules and 5 event presets", () => {
    assert.equal(MODULE_IDS.length, 14);
    assert.equal(MODULE_CATALOG.length, 14);
    assert.deepEqual(Object.keys(EVENT_PRESETS).sort(), [
      "cerimonia",
      "confra",
      "livre",
      "oficina",
      "seminario",
    ]);
  });

  it("creates exact module maps for each preset", () => {
    for (const [presetId, preset] of Object.entries(EVENT_PRESETS)) {
      const modules = createModulesFromPreset(presetId as keyof typeof EVENT_PRESETS);
      const enabled = listEnabledModuleIds(modules);
      assert.deepEqual([...enabled].sort(), [...preset.enabledModules].sort());
    }
  });

  it("resolves legacy campaigns without modules using backward-compatible defaults", () => {
    const legacy = createSeedDstiCampaign();
    delete (legacy as { modules?: unknown }).modules;
    const parsed = CampaignSchema.parse(legacy);
    const resolved = resolveCampaignModules(parsed);
    const enabled = listEnabledModuleIds(resolved);
    assert.deepEqual([...enabled].sort(), [...LEGACY_DEFAULT_MODULES].sort());
    assert.equal(isModuleEnabled(parsed, "sorteio"), true);
    assert.equal(isModuleEnabled(parsed, "kits"), true);
    assert.equal(isModuleEnabled(parsed, "buffet"), true);
    assert.equal(isModuleEnabled(parsed, "convidados"), true);
    assert.equal(isModuleEnabled(parsed, "cerimonial"), false);
    assert.equal(isModuleEnabled(parsed, "certificados"), false);
  });

  it("merges partial module patches without clobbering sibling configs", () => {
    const base = createModulesFromPreset("oficina");
    const updated = mergeCampaignModules(base, {
      certificados: { workloadHours: 12, minAttendancePercent: 80 },
      sorteio: { enabled: true, luckyPrefix: "EVT-", printMedia: "pulseira_tyvek" },
    });
    assert.equal(updated.certificados.enabled, true);
    assert.equal(updated.certificados.workloadHours, 12);
    assert.equal(updated.certificados.minAttendancePercent, 80);
    assert.equal(updated.sorteio.enabled, true);
    assert.equal(updated.sorteio.luckyPrefix, "EVT-");
    assert.equal(updated.sorteio.printMedia, "pulseira_tyvek");
    assert.equal(updated.buffet.enabled, false);
  });

  it("enforces boundary validation on typed module configs", () => {
    assert.throws(() =>
      CampaignModulesSchema.parse({ convidados: { enabled: true, maxCompanions: 9 } })
    );
    assert.throws(() =>
      CampaignModulesSchema.parse({ certificados: { enabled: true, minAttendancePercent: 120 } })
    );
    assert.throws(() =>
      CampaignModulesSchema.parse({ sorteio: { enabled: true, luckyPrefix: "PREFIXO-MUITO-LONGO" } })
    );
  });

  it("includes activeModules and enabledModuleCount in campaign summary", () => {
    const seed = createSeedDstiCampaign();
    const summary = buildCampaignSummary(seed);
    assert.deepEqual([...(summary.activeModules ?? [])].sort(), [...LEGACY_DEFAULT_MODULES].sort());
    assert.equal(summary.enabledModuleCount, LEGACY_DEFAULT_MODULES.length);
  });
});
