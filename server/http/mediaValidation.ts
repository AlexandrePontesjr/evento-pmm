export type SupportedRasterMime = "image/png" | "image/jpeg" | "image/webp";

export type ImageValidationResult =
  | { ok: true; mimeType: SupportedRasterMime | "image/svg+xml" }
  | { ok: false; message: string };

const RASTER_MIMES = new Set<string>(["image/png", "image/jpeg", "image/webp"]);
const DANGEROUS_SVG_PATTERN = /<script\b|javascript:|<\s*foreignObject\b|\bon[a-z]+\s*=/i;

/**
 * Detects PNG, JPEG, or WebP from binary magic bytes rather than trusting client-supplied MIME types.
 */
export function detectRasterImageMime(bytes: Buffer): SupportedRasterMime | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Checks that an SVG payload contains an `<svg` root element and no active script/event payloads.
 */
export function isSafeSvgBuffer(bytes: Buffer): boolean {
  if (bytes.length === 0 || bytes.includes(0)) {
    return false;
  }
  const text = bytes.toString("utf8").replace(/^\uFEFF/, "").trim();
  if (!text || !/<svg\b/i.test(text)) {
    return false;
  }
  return !DANGEROUS_SVG_PATTERN.test(text);
}

/**
 * Validates an uploaded image buffer against magic bytes (for raster images) or safe SVG rules.
 */
export function validateUploadedImageBuffer(
  bytes: Buffer,
  declaredMime: string
): ImageValidationResult {
  if (declaredMime === "image/svg+xml") {
    if (!isSafeSvgBuffer(bytes)) {
      return { ok: false, message: "Arquivo SVG inválido ou inseguro." };
    }
    return { ok: true, mimeType: "image/svg+xml" };
  }

  if (RASTER_MIMES.has(declaredMime)) {
    const detected = detectRasterImageMime(bytes);
    if (!detected) {
      return {
        ok: false,
        message: "Conteúdo do arquivo não corresponde a uma imagem PNG, JPEG ou WebP válida.",
      };
    }
    return { ok: true, mimeType: detected };
  }

  return { ok: false, message: `Tipo de arquivo não suportado: ${declaredMime}` };
}
