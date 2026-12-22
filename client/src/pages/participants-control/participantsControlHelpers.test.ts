import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { CampaignParticipant } from "@shared/campaignSchema";
import {
  computeParticipantStats,
  extractDistinctSectors,
  filterAndSortControlParticipants,
} from "./participantsControlHelpers";

const SAMPLE: CampaignParticipant[] = [
  { numero: 1, nome: "Ana Paula", setor: "DSTI", peso: 1, checkedIn: false },
  { numero: 2, nome: "Bruno Silva", setor: "SEMAD", cargo: "Analista", peso: 1, checkedIn: true, checkedInAt: "2026-12-21T10:00:00.000Z" },
  { numero: 3, nome: "João da Conceição", setor: "dsti", peso: 2, checkedIn: true, checkedInAt: "2026-12-21T10:30:00.000Z" },
  { numero: 4, nome: "Maria Souza", peso: 1, checkedIn: false },
];

describe("participantsControlHelpers", () => {
  it("computes counts and rounded percentage including empty list", () => {
    assert.deepEqual(computeParticipantStats([]), { total: 0, checkedIn: 0, pending: 0, percent: 0 });
    assert.deepEqual(computeParticipantStats(SAMPLE), { total: 4, checkedIn: 2, pending: 2, percent: 50 });
  });

  it("extracts distinct sectors case-insensitively sorted in pt-BR", () => {
    assert.deepEqual(extractDistinctSectors(SAMPLE), ["DSTI", "SEMAD"]);
  });

  it("filters by status, sector, and accent-insensitive query or number", () => {
    const all = filterAndSortControlParticipants(SAMPLE, { query: "", statusFilter: "all", sectorFilter: "all" });
    assert.deepEqual(all.map((p) => p.numero), [1, 2, 3, 4]);

    const pending = filterAndSortControlParticipants(SAMPLE, { query: "", statusFilter: "pending", sectorFilter: "all" });
    assert.deepEqual(pending.map((p) => p.numero), [1, 4]);

    const dsti = filterAndSortControlParticipants(SAMPLE, { query: "", statusFilter: "all", sectorFilter: "DSTI" });
    assert.deepEqual(dsti.map((p) => p.numero), [1, 3]);

    const byAccent = filterAndSortControlParticipants(SAMPLE, { query: "joao conceicao", statusFilter: "all", sectorFilter: "all" });
    assert.deepEqual(byAccent.map((p) => p.numero), [3]);

    const byNum = filterAndSortControlParticipants(SAMPLE, { query: "#2", statusFilter: "all", sectorFilter: "all" });
    assert.deepEqual(byNum.map((p) => p.numero), [2]);
  });

  it("orders confirmed participants by most recent check-in first", () => {
    const confirmed = filterAndSortControlParticipants(SAMPLE, {
      query: "",
      statusFilter: "confirmed",
      sectorFilter: "all",
    });
    assert.deepEqual(confirmed.map((p) => p.numero), [3, 2]);
  });
});
