import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterAndSortCheckinParticipants,
  findCheckinDuplicateSuggestions,
  formatCheckinCompanionLabel,
  formatCheckinTime,
  normalizeText,
  searchCheckinByName,
  sortCheckinParticipants,
  type CheckinParticipantItem,
} from "./checkinHelpers";
import {
  clearSavedDeviceCheckin,
  getSavedDeviceCheckin,
  resolveSavedDeviceTicket,
  saveDeviceCheckin,
} from "./checkinDeviceStorage";

describe("checkinHelpers", () => {
  it("normalizes diacritics, whitespace, and casing cleanly", () => {
    assert.equal(normalizeText("  José   da Conceição  "), "jose da conceicao");
    assert.equal(normalizeText("ÁÉÍÓÚ ç"), "aeiou c");
  });

  it("sorts pending participants before confirmed, and orders confirmed by checkedInAt", () => {
    const input: CheckinParticipantItem[] = [
      { numero: 1, nome: "Carlos", checkedIn: true, checkedInAt: "2026-12-15T10:05:00.000Z" },
      { numero: 2, nome: "Ana", checkedIn: false },
      { numero: 3, nome: "Bruno", checkedIn: true, checkedInAt: "2026-12-15T10:01:00.000Z" },
      { numero: 4, nome: "Daniel", checkedIn: false },
    ];
    const sorted = sortCheckinParticipants(input);
    assert.deepEqual(
      sorted.map((p) => p.numero),
      [2, 4, 3, 1]
    );
  });

  it("filters participants by status tab and search query across name, sector, role, or number", () => {
    const list: CheckinParticipantItem[] = [
      { numero: 12, nome: "João Paulo", setor: "SEMAD", cargo: "Analista", checkedIn: false },
      { numero: 25, nome: "Maria Silva", setor: "DSTI", cargo: "Coordenadora", checkedIn: true },
    ];

    assert.equal(filterAndSortCheckinParticipants(list, "", "pending").length, 1);
    assert.equal(filterAndSortCheckinParticipants(list, "", "confirmed")[0]?.numero, 25);
    assert.equal(filterAndSortCheckinParticipants(list, "joao", "all")[0]?.numero, 12);
    assert.equal(filterAndSortCheckinParticipants(list, "dsti", "all")[0]?.numero, 25);
    assert.equal(filterAndSortCheckinParticipants(list, "#12", "all")[0]?.numero, 12);
    assert.equal(filterAndSortCheckinParticipants(list, "25", "all")[0]?.numero, 25);
  });

  it("finds up to 3 duplicate suggestions only when query has >= 3 normalized characters", () => {
    const list: CheckinParticipantItem[] = [
      { numero: 1, nome: "Maria Clara", checkedIn: false },
      { numero: 2, nome: "Maria José", checkedIn: true },
      { numero: 3, nome: "Maria Eduarda", checkedIn: false },
      { numero: 4, nome: "Mariana Lima", checkedIn: false },
    ];
    assert.deepEqual(findCheckinDuplicateSuggestions(list, "ma"), []);
    const matches = findCheckinDuplicateSuggestions(list, "Maria");
    assert.equal(matches.length, 3);
    assert.deepEqual(
      matches.map((m) => m.numero),
      [1, 2, 3]
    );
  });

  it("searches strictly by name, starts at 2 normalized characters, supports multi-token, and ranks prefix matches first", () => {
    const list: CheckinParticipantItem[] = [
      { numero: 1, nome: "Valéria Lima", setor: "GAB", checkedIn: false },
      { numero: 2, nome: "Alexandre Pontes", setor: "DSTI", checkedIn: false },
      { numero: 3, nome: "Milena Macedo", setor: "GAB", checkedIn: true },
    ];
    assert.deepEqual(searchCheckinByName(list, ""), []);
    assert.deepEqual(searchCheckinByName(list, "a"), []);
    assert.deepEqual(searchCheckinByName(list, "ds"), []);
    assert.deepEqual(searchCheckinByName(list, "1"), []);
    assert.deepEqual(
      searchCheckinByName(list, "al").map((p) => p.nome),
      ["Alexandre Pontes", "Valéria Lima"]
    );
    assert.deepEqual(
      searchCheckinByName(list, "al po").map((p) => p.nome),
      ["Alexandre Pontes"]
    );
    assert.equal(searchCheckinByName(list, "MACEDO")[0]?.nome, "Milena Macedo");
  });

  it("persists, resolves, and clears device check-in state safely", () => {
    const map = new Map<string, string>();
    const memoryStorage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
    } as unknown as Storage;

    saveDeviceCheckin(
      "dsti-2026",
      { numero: 2, nome: "Alexandre Pontes", setor: "DSTI", checkedInAt: "2026-12-15T10:00:00.000Z" },
      memoryStorage
    );
    const saved = getSavedDeviceCheckin("dsti-2026", memoryStorage);
    assert.equal(saved?.numero, 2);

    const resolved = resolveSavedDeviceTicket(
      "dsti-2026",
      [{ numero: 2, nome: "Alexandre Pontes", setor: "DSTI", checkedIn: true, checkedInAt: "2026-12-15T10:00:00.000Z" }],
      memoryStorage
    );
    assert.equal(resolved?.fromSavedDevice, true);
    assert.equal(resolved?.alreadyCheckedIn, true);
    assert.equal(resolved?.numero, 2);

    // Operator resets check-in -> stale device record is cleared
    const resetResolved = resolveSavedDeviceTicket(
      "dsti-2026",
      [{ numero: 2, nome: "Alexandre Pontes", setor: "DSTI", checkedIn: false }],
      memoryStorage
    );
    assert.equal(resetResolved, null);
    assert.equal(getSavedDeviceCheckin("dsti-2026", memoryStorage), null);

    // Corrupt JSON is ignored cleanly
    memoryStorage.setItem("sorteio-checkin-device:dsti-2026", "{bad-json");
    assert.equal(getSavedDeviceCheckin("dsti-2026", memoryStorage), null);
    clearSavedDeviceCheckin("dsti-2026", memoryStorage);
  });

  it("formats companion label only when participant has a guest", () => {
    assert.equal(formatCheckinCompanionLabel({}), null);
    assert.equal(formatCheckinCompanionLabel({ possuiAcompanhante: false, nomeAcompanhante: "Ignored" }), null);
    assert.equal(formatCheckinCompanionLabel({ possuiAcompanhante: true, nomeAcompanhante: "Maria Silva" }), "Convidado: Maria Silva");
    assert.equal(formatCheckinCompanionLabel({ possuiAcompanhante: true, nomeAcompanhante: "   " }), "Com convidado");
    assert.equal(formatCheckinCompanionLabel({ possuiAcompanhante: true }), "Com convidado");
  });

  it("formats HH:MM and ISO timestamps cleanly", () => {
    assert.equal(formatCheckinTime("08:42"), "08:42");
    assert.match(formatCheckinTime("2026-12-15T14:05:00.000Z"), /^\d{2}:\d{2}$/);
    assert.match(formatCheckinTime(undefined), /^\d{2}:\d{2}$/);
  });
});
