import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parsePastedParticipants } from "./participantParser";

describe("parsePastedParticipants", () => {
  it("parses pipe, semicolon, tab, CSV, numbered dash, and plain-name lines while skipping headers and blanks", () => {
    const raw = [
      "numero;nome;setor;cargo",
      "10 | Maria Silva | SEMAD | Analista",
      "",
      "   ",
      "20; João Souza; DSTI",
      "Ana Paula\tRH\tCoordenadora",
      "Carlos Eduardo, Financeiro",
      "55 - Fernanda Lima",
      "-   Bruno Alves  ",
      "20 | Número Repetido | TI",
    ].join("\n");

    const parsed = parsePastedParticipants(raw, 100);

    assert.equal(parsed.length, 7);
    assert.deepEqual(parsed[0], {
      numero: 10,
      nome: "Maria Silva",
      setor: "SEMAD",
      cargo: "Analista",
      peso: 1,
      checkedIn: false,
    });
    assert.deepEqual(parsed[1], {
      numero: 20,
      nome: "João Souza",
      setor: "DSTI",
      cargo: undefined,
      peso: 1,
      checkedIn: false,
    });
    assert.deepEqual(parsed[2], {
      numero: 100,
      nome: "Ana Paula",
      setor: "RH",
      cargo: "Coordenadora",
      peso: 1,
      checkedIn: false,
    });
    assert.deepEqual(parsed[3], {
      numero: 101,
      nome: "Carlos Eduardo",
      setor: "Financeiro",
      cargo: undefined,
      peso: 1,
      checkedIn: false,
    });
    assert.deepEqual(parsed[4], {
      numero: 55,
      nome: "Fernanda Lima",
      setor: undefined,
      cargo: undefined,
      peso: 1,
      checkedIn: false,
    });
    assert.deepEqual(parsed[5], {
      numero: 102,
      nome: "Bruno Alves",
      setor: undefined,
      cargo: undefined,
      peso: 1,
      checkedIn: false,
    });
    assert.deepEqual(parsed[6], {
      numero: 103,
      nome: "Número Repetido",
      setor: "TI",
      cargo: undefined,
      peso: 1,
      checkedIn: false,
    });
  });

  it("increments sequential numbers cleanly when startingNumber overlaps explicit numbers", () => {
    const raw = ["5, Primeiro", "Segundo", "6, Terceiro", "Quarto"].join("\n");
    const parsed = parsePastedParticipants(raw, 5);
    assert.deepEqual(
      parsed.map((p) => [p.numero, p.nome]),
      [
        [5, "Primeiro"],
        [6, "Segundo"],
        [7, "Terceiro"],
        [8, "Quarto"],
      ]
    );
  });

  it("strips UTF-8 BOM so Excel-exported CSV headers and numbers parse cleanly", () => {
    const raw = "\uFEFFnumero;nome;setor\n1;Maria Silva;SEMAD\n2;João Souza;DSTI";
    const parsed = parsePastedParticipants(raw, 1);
    assert.equal(parsed.length, 2);
    assert.deepEqual(
      parsed.map((p) => [p.numero, p.nome, p.setor]),
      [
        [1, "Maria Silva", "SEMAD"],
        [2, "João Souza", "DSTI"],
      ]
    );
  });
});
