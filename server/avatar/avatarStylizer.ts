import fs from "node:fs/promises";
import path from "node:path";
import { DEFAULT_PHOTOBOOTH_MODEL } from "../storage/settingsSchema";

export const AVATAR_STYLIZER_MODEL = DEFAULT_PHOTOBOOTH_MODEL;
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const GEMINI_TIMEOUT_MS = 90_000;

export type SupportedPhotoMimeType = "image/png" | "image/jpeg" | "image/webp";

export interface StylizePhotoInput {
  photoBuffer: Buffer;
  mimeType: SupportedPhotoMimeType;
  styleHint?: string;
}

export interface StylizePhotoResult {
  imageBuffer: Buffer;
  mimeType: SupportedPhotoMimeType;
  model: string;
}

export interface StylizerHealth {
  ready: boolean;
  message?: string;
}

export interface IAvatarStylizer {
  isConfigured(): boolean;
  checkHealth?(): Promise<StylizerHealth>;
  hasStyleReference(): Promise<boolean>;
  stylizePhoto(input: StylizePhotoInput): Promise<StylizePhotoResult>;
}

interface GeminiInlinePart {
  inlineData?: { mimeType?: string; data?: string };
  inline_data?: { mime_type?: string; data?: string };
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: { parts?: GeminiInlinePart[] };
    finishReason?: string;
  }>;
  error?: { code?: number; message?: string; status?: string };
}

export function resolveDefaultStyleRefPaths(): string[] {
  return [
    path.resolve(process.cwd(), "client/public/models/style-ref-botelinho.png"),
    path.resolve(process.cwd(), "dist/public/models/style-ref-botelinho.png"),
  ];
}

function normalizeOutMime(raw?: string): SupportedPhotoMimeType {
  if (raw === "image/jpeg" || raw === "image/jpg") return "image/jpeg";
  if (raw === "image/webp") return "image/webp";
  return "image/png";
}

function extractGeminiImagePart(payload: GeminiGenerateResponse | null): {
  data: string;
  mimeType: SupportedPhotoMimeType;
} | null {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;

  for (const part of parts) {
    const camel = part.inlineData;
    if (camel?.data && camel.mimeType?.startsWith("image/")) {
      return { data: camel.data, mimeType: normalizeOutMime(camel.mimeType) };
    }
    const snake = part.inline_data;
    if (snake?.data && snake.mime_type?.startsWith("image/")) {
      return { data: snake.data, mimeType: normalizeOutMime(snake.mime_type) };
    }
  }
  return null;
}

export function buildAvatar3DStylizePrompt(
  hasStyleReference: boolean,
  styleHint?: string
): string {
  const parts: string[] = [];

  if (hasStyleReference) {
    parts.push(
      "Transform the person from the first user photo into a cute, stylized 3D clay/matte-vinyl figurine character that strictly matches the artistic style, rounded cartoon proportions, soft studio lighting, smooth clay shaders, and friendly expression of the second style reference mascot image."
    );
  } else {
    parts.push(
      "Transform the person from the user photo into a cute, stylized 3D clay/matte-vinyl figurine character with rounded cartoon proportions, soft studio lighting, smooth clay shaders, and a friendly expression."
    );
  }

  parts.push(
    [
      "Identity preservation: keep the person's recognizable facial features, hairstyle, hair color, skin tone, glasses (if any), facial hair (if any), and clothing colors/vibe from the user photo.",
      "Strict 3D-reconstruction framing requirements:",
      "- Full-body character standing straight facing directly forward (0 degrees front view), head to toe completely visible with generous white margin.",
      "- If the source photo shows only the face or upper body, naturally complete the rest of the full body with cohesive outfit and shoes while keeping the symmetrical A-pose.",
      "- Symmetrical A-pose: arms extended downward at ~45 degrees away from the torso, hands open with fingers relaxed and visible, legs slightly apart with feet flat on an invisible horizontal plane.",
      "- Pure solid white background (#FFFFFF), zero floor shadows, zero cast shadows, zero props, zero text, zero watermarks, zero borders.",
      "- Clean silhouette and crisp edges suitable for automated image-to-3D reconstruction and Mixamo humanoid auto-rigging.",
    ].join("\n")
  );

  const cleanHint = styleHint?.trim();
  if (cleanHint) {
    parts.push(`Additional user clothing/accessory preference: ${cleanHint.slice(0, 240)}`);
  }

  return parts.join("\n\n");
}

function buildGeminiAvatarError(status: number, upstreamMessage?: string): Error {
  if (status === 400) {
    return new Error(
      upstreamMessage
        ? `Requisição recusada pelo Gemini: ${upstreamMessage}`
        : "O Gemini não conseguiu processar essa foto. Tente outra foto com boa iluminação."
    );
  }
  if (status === 401 || status === 403) {
    return new Error("Chave GEMINI_API_KEY inválida ou sem permissão para geração de imagem.");
  }
  if (status === 429) {
    return new Error(
      "Limite de requisições do Gemini atingido no momento. Aguarde alguns segundos e tente novamente."
    );
  }
  return new Error(
    status >= 500
      ? "Serviço do Google Gemini temporariamente instável. Tente novamente em instantes."
      : upstreamMessage || `Erro HTTP ${status} ao estilizar avatar 2D no Gemini.`
  );
}

/**
 * Generates A-pose 2D character previews for the 3D avatar pipeline directly via
 * the Google Gemini REST API using `GEMINI_API_KEY`.
 */
export class GeminiDirectAvatarStylizer implements IAvatarStylizer {
  private readonly apiKeyOverride?: string;
  private readonly apiKeyResolver?: () => string | undefined;
  private readonly modelOverride?: string;
  private readonly modelResolver?: () => string | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly styleRefPaths: string[];
  private readonly apiBase: string;
  private readonly timeoutMs: number;

  constructor(options?: {
    apiKey?: string;
    apiKeyResolver?: () => string | undefined;
    model?: string;
    modelResolver?: () => string | undefined;
    fetchImpl?: typeof fetch;
    styleRefPath?: string;
    apiBase?: string;
    timeoutMs?: number;
  }) {
    this.apiKeyOverride = options?.apiKey;
    this.apiKeyResolver = options?.apiKeyResolver;
    this.modelOverride = options?.model;
    this.modelResolver = options?.modelResolver;
    this.fetchImpl = options?.fetchImpl ?? fetch;
    this.styleRefPaths = options?.styleRefPath
      ? [options.styleRefPath]
      : resolveDefaultStyleRefPaths();
    this.apiBase = (options?.apiBase ?? GEMINI_API_BASE).replace(/\/+$/, "");
    this.timeoutMs = options?.timeoutMs ?? GEMINI_TIMEOUT_MS;
  }

  private resolveApiKey(): string | undefined {
    const raw =
      this.apiKeyOverride ?? this.apiKeyResolver?.() ?? process.env.GEMINI_API_KEY;
    const trimmed = raw?.trim();
    return trimmed ? trimmed : undefined;
  }

  private resolveModel(): string {
    const raw =
      this.modelOverride ??
      this.modelResolver?.() ??
      process.env.PHOTOBOOTH_MODEL ??
      AVATAR_STYLIZER_MODEL;
    return raw.trim() || AVATAR_STYLIZER_MODEL;
  }

  isConfigured(): boolean {
    return Boolean(this.resolveApiKey());
  }

  async checkHealth(): Promise<StylizerHealth> {
    if (this.isConfigured()) {
      return { ready: true };
    }
    return {
      ready: false,
      message:
        "Configure a chave GEMINI_API_KEY na aba Configurações para gerar a prévia 2D estilizada.",
    };
  }

  private async loadStyleReference(): Promise<Buffer | null> {
    for (const candidate of this.styleRefPaths) {
      try {
        const buf = await fs.readFile(candidate);
        if (buf.length > 0) return buf;
      } catch {
        // Try next candidate
      }
    }
    return null;
  }

  async hasStyleReference(): Promise<boolean> {
    const buf = await this.loadStyleReference();
    return buf !== null;
  }

  async stylizePhoto(input: StylizePhotoInput): Promise<StylizePhotoResult> {
    const apiKey = this.resolveApiKey();
    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY não configurada. Configure na aba Configurações ou no .env."
      );
    }

    const model = this.resolveModel();
    const styleRefBuffer = await this.loadStyleReference();
    const prompt = buildAvatar3DStylizePrompt(Boolean(styleRefBuffer), input.styleHint);

    const parts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [
      { text: prompt },
      {
        inlineData: {
          mimeType: input.mimeType,
          data: input.photoBuffer.toString("base64"),
        },
      },
    ];

    if (styleRefBuffer) {
      parts.push({
        inlineData: {
          mimeType: "image/png",
          data: styleRefBuffer.toString("base64"),
        },
      });
    }

    const imageConfig: Record<string, string> = {
      aspectRatio: "1:1",
    };
    if (model.startsWith("gemini-3")) {
      imageConfig.imageSize = "1K";
    }

    const endpoint = `${this.apiBase}/models/${encodeURIComponent(model)}:generateContent`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let res: globalThis.Response;
    try {
      res = await this.fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig,
          },
        }),
        signal: controller.signal,
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      throw new Error(
        isAbort
          ? "Tempo limite excedido ao aguardar o Google Gemini. Tente novamente."
          : "Falha de rede ao conectar à API do Google Gemini."
      );
    } finally {
      clearTimeout(timer);
    }

    const payload = (await res.json().catch(() => null)) as GeminiGenerateResponse | null;
    if (!res.ok) {
      throw buildGeminiAvatarError(res.status, payload?.error?.message);
    }

    const imagePart = extractGeminiImagePart(payload);
    if (!imagePart) {
      const reason = payload?.candidates?.[0]?.finishReason?.toUpperCase() ?? "";
      if (reason === "SAFETY" || reason === "IMAGE_SAFETY" || reason === "PROHIBITED_CONTENT") {
        throw new Error(
          "O Gemini bloqueou a estilização por política de segurança/conteúdo. Tente outra foto."
        );
      }
      throw new Error(
        reason
          ? `O modelo Gemini não retornou imagem (motivo: ${reason}). Tente novamente.`
          : "O modelo Gemini não retornou uma imagem na resposta. Tente novamente."
      );
    }

    return {
      imageBuffer: Buffer.from(imagePart.data, "base64"),
      mimeType: imagePart.mimeType,
      model,
    };
  }
}
