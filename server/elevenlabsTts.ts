import { z } from "zod";

export const DEFAULT_ELEVENLABS_MODEL_ID = "eleven_flash_v2_5";
export const EXPRESSIVE_ELEVENLABS_MODEL_ID = "eleven_multilingual_v2";
export const MAX_TTS_TEXT_LENGTH = 1500;
const ELEVENLABS_API_BASE = "https://api.elevenlabs.io/v1/text-to-speech";
const SAFE_ID_PATTERN = /^[A-Za-z0-9_.-]{8,64}$/;
const REQUEST_TIMEOUT_MS = 25_000;

export type TtsSpeechMode = "festive" | "message" | "angry" | "affectionate" | "mocking";
export type TtsVoiceSlot = "default" | "secret" | "renato" | "beatriz";

export const DEFAULT_ELEVENLABS_VOICE_IDS: Record<TtsVoiceSlot, string> = {
  default: "gSqboHdAD2Dx46dcFbVS",
  secret: "mUky0Vj9aTVkI6tfQGMe",
  renato: "i0O9quFoFDIShMR67bQe",
  beatriz: "dZhs5khsZjfmnU2UwI6N",
};

export const ElevenLabsVoiceSettingsSchema = z.object({
  enabled: z.boolean(),
  stability: z.number().min(0).max(1),
  similarityBoost: z.number().min(0).max(1),
  style: z.number().min(0).max(1).optional(),
  speed: z.number().min(0.25).max(4.0).optional(),
  useSpeakerBoost: z.boolean().optional(),
});

export interface ElevenLabsVoiceSettingsOverride {
  enabled: boolean;
  stability: number;
  similarityBoost: number;
  style?: number;
  speed?: number;
  useSpeakerBoost?: boolean;
}

export const DEFAULT_ELEVENLABS_VOICE_SETTINGS: Required<ElevenLabsVoiceSettingsOverride> = {
  enabled: false,
  stability: 0.5,
  similarityBoost: 0.75,
  style: 0.0,
  speed: 1.0,
  useSpeakerBoost: true,
};

const MOCKING_PREVIOUS_TEXT =
  "Com um sorrisinho irônico e tom de deboche, soletrando para provocar, ela diz: ";

const AFFECTIONATE_PREVIOUS_TEXT =
  "Com um sorriso sincero e voz bem doce e emocionada, ela fala para os amigos: ";

const VOICE_SETTINGS_BY_MODE: Record<
  TtsSpeechMode,
  {
    stability: number;
    similarity_boost: number;
    style: number;
    speed: number;
    use_speaker_boost: boolean;
  }
> = {
  festive: {
    stability: 0.3,
    similarity_boost: 0.78,
    style: 0.65,
    speed: 1.05,
    use_speaker_boost: true,
  },
  message: {
    stability: 0.42,
    similarity_boost: 0.8,
    style: 0.38,
    speed: 0.88,
    use_speaker_boost: true,
  },
  angry: {
    stability: 0.16,
    similarity_boost: 0.82,
    style: 0.95,
    speed: 1.0,
    use_speaker_boost: true,
  },
  affectionate: {
    stability: 0.48,
    similarity_boost: 0.92,
    style: 0.45,
    speed: 0.92,
    use_speaker_boost: true,
  },
  mocking: {
    stability: 0.38,
    similarity_boost: 0.95,
    style: 0.4,
    speed: 1.02,
    use_speaker_boost: true,
  },
};

const SUPPORTS_SSML_BREAK_PATTERN = /^(eleven_flash_v2(_5)?|eleven_multilingual_v2|eleven_turbo_v2(_5)?)$/;
const IS_V4_MODEL_PATTERN = /^eleven_v4/;

/**
 * Builds an ElevenLabs `voice_settings` payload compatible with the target model.
 * Eleven v4 models accept only `stability` and `similarity_boost`.
 */
export function buildVoiceSettingsForModel(
  modelId: string,
  mode: TtsSpeechMode,
  override?: ElevenLabsVoiceSettingsOverride
): Record<string, number | boolean> {
  const base = VOICE_SETTINGS_BY_MODE[mode];
  const stability = override?.enabled ? override.stability : base.stability;
  const similarityBoost = override?.enabled ? override.similarityBoost : base.similarity_boost;

  if (IS_V4_MODEL_PATTERN.test(modelId)) {
    return {
      stability,
      similarity_boost: similarityBoost,
    };
  }

  return {
    stability,
    similarity_boost: similarityBoost,
    style: override?.enabled ? (override.style ?? base.style) : base.style,
    speed: override?.enabled ? (override.speed ?? base.speed) : base.speed,
    use_speaker_boost: override?.enabled
      ? (override.useSpeakerBoost ?? base.use_speaker_boost)
      : base.use_speaker_boost,
  };
}

function mapUpstreamTtsErrorMessage(status: number): string {
  switch (status) {
    case 401:
      return "Chave API ElevenLabs inválida ou expirada.";
    case 402:
      return "Plano ElevenLabs atual não permite esta voz ou os créditos foram esgotados.";
    case 422:
      return "Parâmetros de voz ou modelo rejeitados pela ElevenLabs.";
    case 429:
      return "Limite de requisições da ElevenLabs atingido. Tente novamente em instantes.";
    default:
      return "Unable to synthesize speech with ElevenLabs.";
  }
}

const V4_MODE_TAGS: Record<TtsSpeechMode, string> = {
  festive: "[excited]",
  message: "[warm]",
  angry: "[shouting] [impatient]",
  affectionate: "[warm] [affectionate]",
  mocking: "[sarcastic]",
};

function applyPronunciationGlossary(
  text: string,
  glossary?: Record<string, string>
): string {
  let result = text;
  if (glossary) {
    for (const [term, spoken] of Object.entries(glossary)) {
      const cleanTerm = term.trim();
      const cleanSpoken = spoken.trim();
      if (!cleanTerm || !cleanSpoken) continue;
      const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      result = result.replace(new RegExp(`\\b${escaped}\\b`, "g"), cleanSpoken);
    }
  }
  return result;
}

function expandV4Acronyms(text: string, glossary?: Record<string, string>): string {
  const withGlossary = applyPronunciationGlossary(text, glossary);
  return withGlossary.replace(/\bDSTI\b/g, "Dê ésse tê í");
}

/**
 * Inserts natural human-like narration pauses between paragraphs for models
 * that support SSML `<break />` tags or v4 `[pause]` / `[long pause]` tags
 * without polluting raw client text.
 */
export function formatNarrationText(
  text: string,
  modelId: string,
  glossary?: Record<string, string>
): string {
  const isV4 = IS_V4_MODEL_PATTERN.test(modelId);
  const prepared = isV4 ? expandV4Acronyms(text, glossary) : applyPronunciationGlossary(text, glossary);
  const paragraphs = prepared
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (isV4) {
    if (paragraphs.length === 0) return prepared;
    const tagged = paragraphs
      .map((paragraph, index) => {
        if (index === paragraphs.length - 1) return paragraph;
        const isOpening = index === 0;
        const pauseTag = isOpening ? "[pause]" : "[long pause]";
        return `${paragraph}\n${pauseTag}`;
      })
      .join("\n");
    return `${V4_MODE_TAGS.message} ${tagged}`;
  }

  if (paragraphs.length <= 1) return prepared;
  if (!SUPPORTS_SSML_BREAK_PATTERN.test(modelId)) {
    return paragraphs.join("\n\n");
  }

  return paragraphs
    .map((paragraph, index) => {
      if (index === paragraphs.length - 1) return paragraph;
      const isOpening = index === 0;
      const isBeforeClosing = index === paragraphs.length - 2;
      const pauseSec = isOpening ? "0.8s" : isBeforeClosing ? "1.2s" : "1.1s";
      return `${paragraph}\n<break time="${pauseSec}" />`;
    })
    .join("\n");
}

/**
 * Inserts crisp rhythmic breaks on line/paragraph boundaries for angry callouts
 * (such as letter-by-letter spelling followed by a shouted punchline).
 */
export function formatAngryText(text: string, modelId: string): string {
  if (IS_V4_MODEL_PATTERN.test(modelId)) {
    const body = text.includes("\n")
      ? text
          .split(/\n{2,}/)
          .map((block) =>
            block
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean)
              .join(" [pause] ")
          )
          .filter(Boolean)
          .join(" [long pause] ")
      : text;
    return `${V4_MODE_TAGS.angry} ${body}`;
  }

  if (!text.includes("\n")) return text;
  if (!SUPPORTS_SSML_BREAK_PATTERN.test(modelId)) {
    return text.replace(/\n{2,}/g, "... ").replace(/\n/g, " ");
  }

  return text
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' <break time="0.22s" /> ')
    )
    .filter(Boolean)
    .join(' <break time="0.38s" /> ');
}

function formatMockingTextV4(text: string, glossary?: Record<string, string>): string {
  const expanded = expandV4Acronyms(text, glossary);
  const spelledMatch = expanded.match(/^Érre,\s*ó,\s*éle,\s*á\.{0,3}\s*falta!*$/i);
  if (spelledMatch) {
    return "[rushed] Érre ó éle á! [shouting] FALTA!!";
  }
  return `${V4_MODE_TAGS.mocking} ${expanded}`;
}

function formatSpeechTextForModel(
  text: string,
  mode: TtsSpeechMode,
  modelId: string,
  glossary?: Record<string, string>
): string {
  if (mode === "message") return formatNarrationText(text, modelId, glossary);
  if (mode === "angry") return formatAngryText(applyPronunciationGlossary(text, glossary), modelId);
  if (IS_V4_MODEL_PATTERN.test(modelId)) {
    if (mode === "mocking") return formatMockingTextV4(text, glossary);
    return `${V4_MODE_TAGS[mode]} ${expandV4Acronyms(text, glossary)}`;
  }
  return applyPronunciationGlossary(text, glossary);
}

function normalizeSpeechText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const ttsRequestSchema = z.object({
  text: z
    .string()
    .transform(normalizeSpeechText)
    .refine((v) => v.length >= 1, "Text must not be empty")
    .refine(
      (v) => v.length <= MAX_TTS_TEXT_LENGTH,
      `Text exceeds maximum length of ${MAX_TTS_TEXT_LENGTH} characters`
    ),
  mode: z.enum(["festive", "message", "angry", "affectionate", "mocking"]).optional().default("festive"),
  voice: z.enum(["default", "secret", "renato", "beatriz"]).optional().default("default"),
  customVoiceId: z.string().trim().regex(SAFE_ID_PATTERN).optional(),
  pronunciationGlossary: z.record(z.string().trim().min(1).max(40), z.string().trim().min(1).max(100)).optional(),
});

export type ParseTtsBodyResult =
  | {
      ok: true;
      text: string;
      mode: TtsSpeechMode;
      voice: TtsVoiceSlot;
      customVoiceId?: string;
      pronunciationGlossary?: Record<string, string>;
    }
  | { ok: false; message: string };

export type SynthesizeTtsResult =
  | { ok: true; audioBuffer: ArrayBuffer; contentType: "audio/mpeg" }
  | {
      ok: false;
      status: 500 | 502 | 503;
      code: "TTS_NOT_CONFIGURED" | "TTS_INVALID_CONFIG" | "TTS_UPSTREAM_ERROR";
      message: string;
      upstreamStatus?: number;
      reason?: string;
    };

export interface SynthesizeOptions {
  mode?: TtsSpeechMode;
  voice?: TtsVoiceSlot;
  customVoiceId?: string;
  pronunciationGlossary?: Record<string, string>;
  voiceSettings?: ElevenLabsVoiceSettingsOverride;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export function parseTtsRequestBody(body: unknown): ParseTtsBodyResult {
  const parsed = ttsRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid TTS request payload";
    return { ok: false, message: firstIssue };
  }
  return {
    ok: true,
    text: parsed.data.text,
    mode: parsed.data.mode,
    voice: parsed.data.voice,
    customVoiceId: parsed.data.customVoiceId,
    pronunciationGlossary: parsed.data.pronunciationGlossary,
  };
}

function readElevenLabsConfig(
  env: Record<string, string | undefined>,
  voice: TtsVoiceSlot,
  customVoiceId?: string
) {
  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  const oauthToken = env.ELEVENLABS_OAUTH_TOKEN?.trim();
  const slotVoiceId =
    voice === "secret"
      ? env.ELEVENLABS_SECRET_VOICE_ID?.trim() || DEFAULT_ELEVENLABS_VOICE_IDS.secret
      : voice === "renato"
        ? env.ELEVENLABS_RENATO_ID?.trim() || DEFAULT_ELEVENLABS_VOICE_IDS.renato
        : voice === "beatriz"
          ? env.ELEVENLABS_BEATRIZ_ID?.trim() || DEFAULT_ELEVENLABS_VOICE_IDS.beatriz
          : env.ELEVENLABS_BOTELHINHO_ID?.trim() ||
            env.ELEVENLABS_VOICE_ID?.trim() ||
            DEFAULT_ELEVENLABS_VOICE_IDS.default;
  const voiceId = customVoiceId?.trim() || slotVoiceId;
  const modelId = env.ELEVENLABS_MODEL_ID?.trim() || DEFAULT_ELEVENLABS_MODEL_ID;

  if ((!apiKey && !oauthToken) || !voiceId) {
    return {
      ok: false as const,
      status: 503 as const,
      code: "TTS_NOT_CONFIGURED" as const,
      message:
        voice === "secret"
          ? "ElevenLabs secret voice is not configured on the server."
          : voice === "renato"
            ? "ElevenLabs RenatoJr voice is not configured on the server."
            : voice === "beatriz"
              ? "ElevenLabs Beatriz voice is not configured on the server."
              : "ElevenLabs TTS is not configured on the server.",
    };
  }

  if (!SAFE_ID_PATTERN.test(voiceId) || !SAFE_ID_PATTERN.test(modelId)) {
    return {
      ok: false as const,
      status: 500 as const,
      code: "TTS_INVALID_CONFIG" as const,
      message: "Invalid ElevenLabs voice or model configuration.",
    };
  }

  const authHeader: Record<string, string> = apiKey
    ? { "xi-api-key": apiKey }
    : { Authorization: `Bearer ${oauthToken}` };

  return { ok: true as const, authHeader, voiceId, modelId };
}

export async function synthesizeElevenLabsSpeech(
  text: string,
  options: SynthesizeOptions = {}
): Promise<SynthesizeTtsResult> {
  const voice: TtsVoiceSlot = options.voice ?? "default";
  const config = readElevenLabsConfig(options.env ?? process.env, voice, options.customVoiceId);
  if (!config.ok) return config;

  const mode: TtsSpeechMode = options.mode ?? "festive";
  const isConfiguredV4 = IS_V4_MODEL_PATTERN.test(config.modelId);
  const usesExpressiveModel =
    !isConfiguredV4 && (mode === "mocking" || mode === "affectionate");
  const modelId = usesExpressiveModel ? EXPRESSIVE_ELEVENLABS_MODEL_ID : config.modelId;
  const isV4 = IS_V4_MODEL_PATTERN.test(modelId);
  const payloadText = formatSpeechTextForModel(
    text,
    mode,
    modelId,
    options.pronunciationGlossary
  );
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutSignal])
    : timeoutSignal;

  const requestPayload: Record<string, unknown> = {
    text: payloadText,
    model_id: modelId,
    voice_settings: buildVoiceSettingsForModel(modelId, mode, options.voiceSettings),
  };

  if (modelId !== EXPRESSIVE_ELEVENLABS_MODEL_ID) {
    requestPayload.language_code = "pt";
  }

  if (!isV4) {
    if (mode === "mocking") {
      requestPayload.previous_text = MOCKING_PREVIOUS_TEXT;
    } else if (mode === "affectionate") {
      requestPayload.previous_text = AFFECTIONATE_PREVIOUS_TEXT;
    }
  }

  try {
    const response = await fetchImpl(`${ELEVENLABS_API_BASE}/${config.voiceId}`, {
      method: "POST",
      headers: {
        ...config.authHeader,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify(requestPayload),
      signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        status: 502,
        code: "TTS_UPSTREAM_ERROR",
        message: mapUpstreamTtsErrorMessage(response.status),
        upstreamStatus: response.status,
      };
    }

    const audioBuffer = await response.arrayBuffer();
    if (audioBuffer.byteLength === 0) {
      return {
        ok: false,
        status: 502,
        code: "TTS_UPSTREAM_ERROR",
        message: "ElevenLabs returned an empty audio response.",
      };
    }

    return { ok: true, audioBuffer, contentType: "audio/mpeg" };
  } catch (err) {
    const errorObj = err as { name?: string; cause?: { code?: string } } | null;
    const reason = errorObj?.cause?.code || errorObj?.name || "UNKNOWN";
    return {
      ok: false,
      status: 502,
      code: "TTS_UPSTREAM_ERROR",
      message: "Failed to reach ElevenLabs TTS service.",
      reason,
    };
  }
}
