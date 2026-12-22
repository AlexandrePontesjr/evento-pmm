import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createModulesFromPreset, createSeedDstiCampaign } from "@shared/campaignSchema";
import { buildOverviewKpis, getVisiblePanelTabs, isPanelTabAllowed } from "./panelNavigation";

describe("panelNavigation", () => {
  it("shows only tabs for active modules on oficina preset", () => {
    const modules = createModulesFromPreset("oficina");
    const tabIds = getVisiblePanelTabs(modules).map((t) => t.id);
    assert.deepEqual(tabIds, ["overview", "participants", "certificados", "reports"]);
    assert.equal(isPanelTabAllowed("buffet", modules), false);
    assert.equal(isPanelTabAllowed("sorteio", modules), false);
    assert.equal(isPanelTabAllowed("certificados", modules), true);
  });

  it("shows raffle, buffet and badge tabs for confra preset", () => {
    const modules = createModulesFromPreset("confra");
    const tabIds = getVisiblePanelTabs(modules).map((t) => t.id);
    assert.ok(tabIds.includes("cracha"));
    assert.ok(tabIds.includes("buffet"));
    assert.ok(tabIds.includes("sorteio"));
    assert.equal(tabIds.includes("cerimonial"), false);
    assert.equal(tabIds.includes("certificados"), false);
  });

  it("builds adaptive KPIs without leaking disabled module metrics", () => {
    const campaign = {
      ...createSeedDstiCampaign(),
      modules: createModulesFromPreset("oficina"),
      participants: [{ numero: 1, nome: "Maria", peso: 1, checkedIn: true }],
    };
    const kpis = buildOverviewKpis(campaign);
    assert.equal(kpis.length, 4);
    assert.equal(kpis.some((k) => k.label === "Dietas / Alerg."), false);
    assert.equal(kpis.some((k) => k.label === "Brindes"), false);
    assert.equal(kpis.some((k) => k.label === "Certificados"), true);
  });
});
