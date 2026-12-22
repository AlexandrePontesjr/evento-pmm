import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildEscPosTicket58mm,
  buildEscPosWristbandTyvek,
  buildFallbackPrintHtml,
  chunkBluetoothPayload,
  isWebBluetoothSupported,
  normalizeThermalText,
} from "./thermalPrinter";

describe("thermalPrinter ESC/POS & fallback helpers", () => {
  it("normalizes Portuguese diacritics for generic thermal printers", () => {
    assert.equal(normalizeThermalText("Confraternização SEMAD — João"), "Confraternizacao SEMAD Joao");
  });

  it("builds valid 58mm ticket ESC/POS bytes with init, lucky code and QR command", () => {
    const bytes = buildEscPosTicket58mm({
      eventTitle: "Confraternização SEMAD 2026",
      luckyCode: "S-0412",
      participantName: "Mariana Costa",
      sector: "DSTI / SEMAD",
    });
    assert.equal(bytes[0], 0x1b);
    assert.equal(bytes[1], 0x40);
    const text = new TextDecoder("latin1").decode(bytes);
    assert.ok(text.includes("S-0412"));
    assert.ok(text.includes("Mariana Costa"));
    assert.ok(bytes.includes(0x51)); // QR print command 0x1d 0x28 0x6b 0x03 0x00 0x31 0x51
  });

  it("builds compact Tyvek wristband ESC/POS payload", () => {
    const bytes = buildEscPosWristbandTyvek({
      eventTitle: "SEMAD 2026",
      luckyCode: "S-0099",
      participantName: "Carlos Eduardo",
      sector: "DSTI",
    });
    assert.equal(bytes[0], 0x1b);
    assert.equal(bytes[1], 0x40);
    const text = new TextDecoder("latin1").decode(bytes);
    assert.ok(text.includes("S-0099"));
    assert.ok(text.includes("Carlos Eduardo"));
  });

  it("chunks BLE payloads safely and escapes fallback HTML", () => {
    const data = new Uint8Array(250).fill(0x41);
    const chunks = chunkBluetoothPayload(data, 100);
    assert.equal(chunks.length, 3);
    assert.equal(chunks[2].length, 50);

    const html = buildFallbackPrintHtml(
      { eventTitle: "Evento <X>", luckyCode: "S-0001", participantName: "Ana & Bob" },
      "ticket_58mm"
    );
    assert.ok(html.includes("&lt;X&gt;"));
    assert.ok(html.includes("Ana &amp; Bob"));
    assert.equal(typeof isWebBluetoothSupported(), "boolean");
  });
});
