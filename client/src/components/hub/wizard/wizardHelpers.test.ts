import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EVENT_PRESETS, DEFAULT_DSTI_THEME } from "@shared/campaignSchema";
import {
  applyPresetToDraft,
  buildCreateCampaignPayload,
  countDraftActiveModules,
  createInitialWizardDraft,
  toggleDraftModule,
  updateDraftModuleConfig,
} from "./wizardHelpers";

describe("wizardHelpers", () => {
  it("initializes draft from preset with expected active count and color", () => {
    const draft = createInitialWizardDraft("oficina");
    assert.equal(draft.accentColor, EVENT_PRESETS.oficina.accentColor);
    assert.equal(countDraftActiveModules(draft), EVENT_PRESETS.oficina.enabledModules.length);
  });

  it("switches presets cleanly and supports module toggles + sub-config updates", () => {
    let draft = createInitialWizardDraft("livre");
    assert.equal(countDraftActiveModules(draft), 2);
    draft = applyPresetToDraft(draft, "seminario");
    assert.equal(draft.modules.programacao.enabled, true);
    draft = toggleDraftModule(draft, "sorteio");
    assert.equal(draft.modules.sorteio.enabled, true);
    draft = updateDraftModuleConfig(draft, "sorteio", { luckyPrefix: "SEM-", printMedia: "pulseira_tyvek" });
    assert.equal(draft.modules.sorteio.luckyPrefix, "SEM-");
    assert.equal(draft.modules.sorteio.printMedia, "pulseira_tyvek");
  });

  it("builds valid POST /api/campaigns payload with capacity and custom primary color", () => {
    const draft = {
      ...createInitialWizardDraft("confra"),
      name: "Confra Teste 2026",
      eventDate: "20 Dez · 19h",
      eventLocation: "Clube Municipal",
      maxCapacity: "450",
      accentColor: "#5B53B8",
    };
    const payload = buildCreateCampaignPayload(draft, DEFAULT_DSTI_THEME);
    assert.equal(payload.name, "Confra Teste 2026");
    assert.equal(payload.presetId, "confra");
    assert.equal(payload.maxCapacity, 450);
    assert.equal(payload.theme?.palette.primary, "#5B53B8");
    assert.equal(payload.modules.sorteio.enabled, true);
  });
});
