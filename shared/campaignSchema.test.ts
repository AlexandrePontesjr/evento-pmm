import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DSTI_THEME,
  PRIZE_IMPORT_EXAMPLE,
  TEMPLATE_BRINDE_DOURADO_SEMAD_THEME,
  TEMPLATE_CONFRA_GALA_SEMAD_THEME,
  TEMPLATE_NATAL_BOLA_CRISTAL_SEMAD_THEME,
  ThemePackSchema,
  buildInstagramShareText,
  contrastRatio,
  createSeedDstiCampaign,
  createSeedTemplates,
  enforceReadablePalette,
  getEligibleParticipants,
  interpolateAnnouncementTemplate,
  isDarkUiStyle,
  parsePastedPrizes,
  resolveThemePhotoboothConfig,
  slugifyCampaignName,
  sortPrizesByGroups,
  type Prize,
  type PrizeGroup,
} from "./campaignSchema";

describe("campaignSchema helpers", () => {
  it("enforces WCAG AA contrast when AI generates low-contrast foreground", () => {
    const bad = {
      ...DEFAULT_DSTI_THEME.palette,
      background: "#ffffff",
      surface: "#ffffff",
      foreground: "#e2e8f0", // very low contrast on white
    };
    const fixed = enforceReadablePalette(bad);
    assert.ok(contrastRatio(fixed.foreground, fixed.surface) >= 4.5);
    assert.ok(contrastRatio(fixed.foreground, fixed.background) >= 4.5);
  });

  it("slugifies Portuguese event names cleanly", () => {
    assert.equal(slugifyCampaignName("Encontro Anual da SEMAD — 2026!"), "encontro-anual-da-semad-2026");
  });

  it("filters eligible participants by repeat winners, check-in, sector, and absent redraws", () => {
    const cmp = createSeedDstiCampaign();
    cmp.requireCheckinForDraw = true;
    cmp.participants = [
      { numero: 1, nome: "Alice", setor: "SEMAD", peso: 1, checkedIn: true },
      { numero: 2, nome: "Bruno", setor: "DSTI", peso: 1, checkedIn: true },
      { numero: 3, nome: "Carla", setor: "SEMAD", peso: 1, checkedIn: false },
      { numero: 4, nome: "Diego", setor: "SEMAD", peso: 1, checkedIn: true },
    ];
    cmp.draws = [
      {
        id: "d1",
        prizeId: "prize-dsti-1",
        participantNumero: 1,
        participantNome: "Alice",
        status: "confirmed",
        drawnAt: new Date().toISOString(),
        auditHash: "abc123456789",
      },
      {
        id: "d2",
        prizeId: "prize-dsti-2",
        participantNumero: 4,
        participantNome: "Diego",
        status: "absent",
        drawnAt: new Date().toISOString(),
        auditHash: "def123456789",
      },
    ];

    // Prize 2 restricted to SEMAD: Alice won already, Carla not checked in, Diego absent on prize-dsti-2
    const prize2 = {
      ...cmp.prizes[1],
      eligibilityFilter: { sector: "SEMAD", requireCheckin: true },
    };
    assert.deepEqual(getEligibleParticipants(cmp, prize2), []);

    // Prize 3 unrestricted sector: Bruno is checked-in and eligible, Diego is eligible for a different prize
    const eligibleP3 = getEligibleParticipants(cmp, cmp.prizes[2]).map((p) => p.numero);
    assert.deepEqual(eligibleP3, [2, 4]);
  });

  it("interpolates announcement placeholders safely", () => {
    const out = interpolateAnnouncementTemplate(
      "Parabéns, {{nome}}! Ganhou {{premio}} — {{evento}}.",
      { nome: "Maria", premio: "TV 50", evento: "SEMAD 2026" }
    );
    assert.equal(out, "Parabéns, Maria! Ganhou TV 50 — SEMAD 2026.");
  });

  it("parses pasted prize lists with flexible formats and example text", () => {
    const raw = [
      "Título; Qtd; Grupo; Patrocinador; Setor",
      "- Kit Café; 3; Brindes; Padaria Central; SEMAD",
      "1. 2x Caneca Personalizada",
      "Garrafa Térmica (4x)",
      "Airfryer; Eletrodomésticos; Loja Parceira",
      "Smart TV 55;;Grande Prêmio",
      "Caixa de Som",
    ].join("\n");

    const parsed = parsePastedPrizes(raw, { defaultGroupName: "Geral", defaultTier: "standard" });
    assert.equal(parsed.length, 6);
    assert.deepEqual(parsed[0], {
      title: "Kit Café",
      quantity: 3,
      groupName: "Brindes",
      tier: "standard",
      sponsorName: "Padaria Central",
      sector: "SEMAD",
    });
    assert.equal(parsed[1].title, "Caneca Personalizada");
    assert.equal(parsed[1].quantity, 2);
    assert.equal(parsed[1].groupName, "Geral");
    assert.equal(parsed[2].title, "Garrafa Térmica");
    assert.equal(parsed[2].quantity, 4);
    assert.equal(parsed[3].title, "Airfryer");
    assert.equal(parsed[3].quantity, 1);
    assert.equal(parsed[3].groupName, "Eletrodomésticos");
    assert.equal(parsed[3].sponsorName, "Loja Parceira");
    assert.equal(parsed[4].title, "Smart TV 55");
    assert.equal(parsed[4].quantity, 1);
    assert.equal(parsed[4].groupName, "Grande Prêmio");
    assert.equal(parsed[5].title, "Caixa de Som");
    assert.equal(parsed[5].quantity, 1);

    const exampleParsed = parsePastedPrizes(PRIZE_IMPORT_EXAMPLE);
    assert.equal(exampleParsed.length, 6);
    assert.equal(exampleParsed[2].quantity, 3);
    assert.equal(exampleParsed[4].sector, "SEMAD");
  });

  it("sorts prizes by group order and moves ungrouped or orphan prizes to the end", () => {
    const groups: PrizeGroup[] = [
      { id: "g-a", name: "Brindes", order: 1, defaultTier: "standard" },
      { id: "g-b", name: "Especiais", order: 0, defaultTier: "special" },
    ];
    const prizes: Prize[] = [
      { id: "p1", order: 0, title: "Solto", tier: "standard", quantity: 1 },
      { id: "p2", order: 1, title: "Brinde 1", tier: "standard", groupId: "g-a", quantity: 1 },
      { id: "p3", order: 2, title: "Especial 1", tier: "special", groupId: "g-b", quantity: 1 },
      { id: "p4", order: 3, title: "Orfao", tier: "standard", groupId: "deleted-group", quantity: 1 },
    ];

    const sorted = sortPrizesByGroups(prizes, groups);
    assert.deepEqual(
      sorted.map((p) => p.id),
      ["p3", "p2", "p1", "p4"]
    );
    assert.deepEqual(
      sorted.map((p) => p.order),
      [0, 1, 2, 3]
    );
    assert.equal(sorted[3].groupId, undefined);
  });

  it("validates all 3 SEMAD avatar themes for schema, WCAG AA contrast, and crystal ball stage", () => {
    const newThemes = [
      TEMPLATE_CONFRA_GALA_SEMAD_THEME,
      TEMPLATE_NATAL_BOLA_CRISTAL_SEMAD_THEME,
      TEMPLATE_BRINDE_DOURADO_SEMAD_THEME,
    ];

    for (const theme of newThemes) {
      const parsed = ThemePackSchema.parse(theme);
      assert.equal(parsed.stage.avatarMode, "rotating");
      assert.ok((parsed.stage.avatarPool?.length ?? 0) >= 2);
      assert.ok(contrastRatio(parsed.palette.foreground, parsed.palette.background) >= 4.5);
      assert.ok(contrastRatio(parsed.palette.foreground, parsed.palette.surface) >= 4.5);
    }

    assert.equal(TEMPLATE_NATAL_BOLA_CRISTAL_SEMAD_THEME.stage.stageType, "crystal_ball_3d");
    assert.equal(isDarkUiStyle("gala"), true);
    assert.equal(isDarkUiStyle("natal_luxo"), true);
    assert.equal(isDarkUiStyle("neon"), true);
    assert.equal(isDarkUiStyle("editorial_gold"), false);
    assert.equal(isDarkUiStyle("clay"), false);

    const seedTemplates = createSeedTemplates();
    assert.equal(seedTemplates.length, 5);
    assert.ok(seedTemplates.some((t) => t.id === "tpl-confra-gala-semad"));
    assert.ok(seedTemplates.some((t) => t.id === "tpl-natal-bola-cristal-semad"));
    assert.ok(seedTemplates.some((t) => t.id === "tpl-brinde-dourado-semad"));
  });

  it("resolves ThemePhotobooth defaults ('Confra SEMAD') and builds Instagram share text", () => {
    const resolved = resolveThemePhotoboothConfig(DEFAULT_DSTI_THEME);
    assert.equal(resolved.watermarkEnabled, true);
    assert.equal(resolved.watermarkText, "Confra SEMAD");
    assert.equal(resolved.watermarkSubtitle, "2026");
    assert.equal(resolved.albumPublic, true);
    assert.equal(resolved.albumLocked, false);

    const customShare = buildInstagramShareText({
      instagramCaption: "Minha foto na festa!",
      instagramHandle: "semad.manaus",
      instagramHashtags: "#ConfraSEMAD #SEMAD2026",
    });
    assert.equal(customShare, "Minha foto na festa!\n\n@semad.manaus\n\n#ConfraSEMAD #SEMAD2026");
  });
});
