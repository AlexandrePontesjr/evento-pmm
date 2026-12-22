export interface ThermalPrintPayload {
  eventTitle: string;
  luckyCode: string;
  participantName: string;
  sector?: string;
  metaLabel?: string;
  validationUrl?: string;
}

export type ThermalMediaType = "ticket_58mm" | "pulseira_tyvek";

/**
 * Strips diacritics and non-printable characters so generic ESC/POS printers render cleanly.
 */
export function normalizeThermalText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function encodeAscii(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    bytes.push(code >= 0x20 && code <= 0x7e ? code : 0x20);
  }
  return bytes;
}

function buildQrEscPosBytes(data: string): number[] {
  const payload = encodeAscii(normalizeThermalText(data) || "PMM");
  const len = payload.length + 3;
  const pL = len & 0xff;
  const pH = (len >> 8) & 0xff;
  return [
    0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00, // Model 2
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06, // Size 6
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x30, // ECC L
    0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...payload, // Store
    0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30, // Print
  ];
}

/**
 * Generates raw ESC/POS bytes for a 58mm thermal lucky-number ticket.
 */
export function buildEscPosTicket58mm(payload: ThermalPrintPayload): Uint8Array {
  const eventLine = normalizeThermalText(payload.eventTitle).slice(0, 32);
  const code = normalizeThermalText(payload.luckyCode).slice(0, 20);
  const name = normalizeThermalText(payload.participantName).slice(0, 32);
  const sector = normalizeThermalText(payload.sector || "SEMAD / PMM").slice(0, 32);
  const qrData = payload.validationUrl || code;
  const bytes: number[] = [
    0x1b, 0x40, // Initialize
    0x1b, 0x61, 0x01, // Center
    0x1b, 0x45, 0x01, // Bold on
    ...encodeAscii("PREFEITURA DE MANAUS\n"),
    ...encodeAscii(`${eventLine}\n`),
    0x1b, 0x45, 0x00,
    ...encodeAscii("--------------------------------\n"),
    ...encodeAscii("SEU NUMERO DA SORTE\n"),
    0x1d, 0x21, 0x11, // Double width & height
    ...encodeAscii(`${code}\n`),
    0x1d, 0x21, 0x00,
    ...encodeAscii(`${name}\n`),
    ...encodeAscii(`${sector}\n`),
    ...buildQrEscPosBytes(qrData),
    ...encodeAscii("\nGuarde para validacao no palco\n"),
    ...encodeAscii("\n\n\n"),
    0x1d, 0x56, 0x41, 0x03, // Partial cut
  ];
  return new Uint8Array(bytes);
}

/**
 * Generates compact ESC/POS bytes optimized for Tyvek thermal wristbands / adhesive strips.
 */
export function buildEscPosWristbandTyvek(payload: ThermalPrintPayload): Uint8Array {
  const code = normalizeThermalText(payload.luckyCode).slice(0, 16);
  const name = normalizeThermalText(payload.participantName).slice(0, 26);
  const sector = normalizeThermalText(payload.sector || "PMM").slice(0, 18);
  const bytes: number[] = [
    0x1b, 0x40,
    0x1b, 0x61, 0x00, // Left align
    0x1b, 0x45, 0x01,
    ...encodeAscii(`PMM | ${name}\n`),
    0x1b, 0x45, 0x00,
    ...encodeAscii(`${sector}  `),
    0x1d, 0x21, 0x11,
    ...encodeAscii(`${code}\n`),
    0x1d, 0x21, 0x00,
    ...encodeAscii("\n\n"),
  ];
  return new Uint8Array(bytes);
}

export function chunkBluetoothPayload(bytes: Uint8Array, chunkSize = 100): Uint8Array[] {
  const safeSize = Math.max(20, Math.min(chunkSize, 512));
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += safeSize) {
    chunks.push(bytes.slice(i, i + safeSize));
  }
  return chunks;
}

const KNOWN_PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
];

interface MinimalBluetoothCharacteristic {
  properties?: { write?: boolean; writeWithoutResponse?: boolean };
  writeValue(data: BufferSource): Promise<void>;
}

interface MinimalBluetoothDevice {
  name?: string;
  gatt?: {
    connected?: boolean;
    connect(): Promise<{
      getPrimaryServices(): Promise<Array<{ getCharacteristics(): Promise<MinimalBluetoothCharacteristic[]> }>>;
    }>;
    disconnect(): void;
  };
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && Boolean((navigator as { bluetooth?: unknown }).bluetooth);
}

export class BluetoothThermalPrinter {
  private device: MinimalBluetoothDevice | null = null;
  private characteristic: MinimalBluetoothCharacteristic | null = null;

  getDeviceName(): string | null {
    return this.device?.name ?? null;
  }

  isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.characteristic);
  }

  async connect(): Promise<string> {
    const bt = (navigator as unknown as { bluetooth?: { requestDevice: (opts: unknown) => Promise<MinimalBluetoothDevice> } }).bluetooth;
    if (!bt) throw new Error("Web Bluetooth não suportado neste navegador.");
    const device = await bt.requestDevice({ acceptAllDevices: true, optionalServices: KNOWN_PRINTER_SERVICES });
    const server = await device.gatt?.connect();
    if (!server) throw new Error("Falha ao conectar GATT.");
    const services = await server.getPrimaryServices();
    for (const service of services) {
      const chars = await service.getCharacteristics();
      const writable = chars.find((c) => c.properties?.write || c.properties?.writeWithoutResponse);
      if (writable) {
        this.device = device;
        this.characteristic = writable;
        return device.name || "Impressora Bluetooth";
      }
    }
    throw new Error("Característica de escrita ESC/POS não encontrada.");
  }

  async printBytes(bytes: Uint8Array): Promise<void> {
    if (!this.characteristic) throw new Error("Impressora desconectada.");
    for (const chunk of chunkBluetoothPayload(bytes)) {
      await this.characteristic.writeValue(chunk as unknown as BufferSource);
    }
  }

  disconnect(): void {
    this.device?.gatt?.disconnect();
    this.device = null;
    this.characteristic = null;
  }
}

export function buildFallbackPrintHtml(payload: ThermalPrintPayload, media: ThermalMediaType): string {
  const esc = (s: string) => s.replace(/[<>&"']/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[ch] ?? ch));
  const width = media === "pulseira_tyvek" ? "200mm" : "58mm";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(payload.luckyCode)}</title>
<style>@page{size:${width} auto;margin:2mm}body{font-family:monospace;text-align:center;margin:0;padding:8px}.num{font-size:26px;font-weight:700;margin:6px 0}.name{font-family:sans-serif;font-weight:700;font-size:13px}.meta{font-size:10px;color:#444}</style></head>
<body><div class="meta">${esc(payload.eventTitle)}</div><div class="num">${esc(payload.luckyCode)}</div><div class="name">${esc(payload.participantName)}</div><div class="meta">${esc(payload.sector || "SEMAD / PMM")}</div></body></html>`;
}

/**
 * Fallback print via browser dialog / AirPrint / PDF for iOS Safari or devices without Web Bluetooth.
 */
export function printViaBrowserFallback(payload: ThermalPrintPayload, media: ThermalMediaType): boolean {
  if (typeof window === "undefined") return false;
  const win = window.open("", "_blank", "width=380,height=480");
  if (!win) {
    window.print();
    return false;
  }
  win.document.write(buildFallbackPrintHtml(payload, media));
  win.document.close();
  win.focus();
  win.print();
  return true;
}
