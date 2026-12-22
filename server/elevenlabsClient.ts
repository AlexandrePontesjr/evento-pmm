export const ELEVENLABS_API_V1 = "https://api.elevenlabs.io/v1";
export const SAFE_VOICE_ID_PATTERN = /^[A-Za-z0-9_.-]{8,64}$/;
export const DEFAULT_TIMEOUT_MS = 15_000;
export const CLONE_TIMEOUT_MS = 45_000;

export type ElevenLabsCredential =
  | string
  | { type: "apiKey"; value: string }
  | { type: "bearer"; value: string };

export function buildElevenLabsAuthHeaders(cred: ElevenLabsCredential): Record<string, string> {
  if (typeof cred === "string") {
    return { "xi-api-key": cred.trim() };
  }
  return cred.type === "bearer"
    ? { Authorization: `Bearer ${cred.value.trim()}` }
    : { "xi-api-key": cred.value.trim() };
}

export interface ElevenLabsVoiceSummary {
  voiceId: string;
  name: string;
  category: string;
  description?: string;
  previewUrl: string | null;
  labels: Record<string, string>;
  languages: string[];
  isCustom: boolean;
  settings?: {
    stability?: number;
    similarityBoost?: number;
    style?: number;
    speed?: number;
    useSpeakerBoost?: boolean;
  };
}

export interface ElevenLabsSubscriptionSummary {
  tier: string;
  status: string;
  characterCount: number;
  characterLimit: number;
  remainingCharacters: number;
  usagePercent: number;
  nextResetAt?: string;
  voiceLimit: number;
  canUseInstantVoiceCloning: boolean;
  canUseProfessionalVoiceCloning: boolean;
  isFreeTier: boolean;
  canUseVoiceLibraryApi: boolean;
}

export interface ElevenLabsClientError {
  ok: false;
  status: number;
  code: string;
  message: string;
  upstreamStatus?: number;
  upstreamDetailCode?: string;
}

export type ElevenLabsResult<T> = { ok: true; data: T } | ElevenLabsClientError;

export interface ElevenLabsClientOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export interface CloneAudioFile {
  name: string;
  type: string;
  buffer: Buffer;
}

export interface CreateInstantVoiceCloneInput {
  name: string;
  description?: string;
  removeBackgroundNoise?: boolean;
  labels?: Record<string, string>;
  files: CloneAudioFile[];
}

export interface CreateInstantVoiceCloneOutput {
  voiceId: string;
  requiresVerification: boolean;
}

interface RawElevenLabsVoice {
  voice_id?: unknown;
  name?: unknown;
  category?: unknown;
  description?: unknown;
  preview_url?: unknown;
  labels?: unknown;
  verified_languages?: unknown;
  settings?: {
    stability?: unknown;
    similarity_boost?: unknown;
    style?: unknown;
    speed?: unknown;
    use_speaker_boost?: unknown;
  };
}

interface RawElevenLabsSubscription {
  tier?: unknown;
  status?: unknown;
  character_count?: unknown;
  character_limit?: unknown;
  next_character_count_reset_unix?: unknown;
  voice_limit?: unknown;
  can_use_instant_voice_cloning?: unknown;
  can_use_professional_voice_cloning?: unknown;
}

export function isValidVoiceId(voiceId: string): boolean {
  return SAFE_VOICE_ID_PATTERN.test(voiceId.trim());
}

function extractDetailStatus(bodyJson: unknown): string | undefined {
  if (!bodyJson || typeof bodyJson !== "object") return undefined;
  const detail = (bodyJson as { detail?: unknown }).detail;
  if (detail && typeof detail === "object") {
    const status = (detail as { status?: unknown }).status;
    if (typeof status === "string") return status;
  }
  return undefined;
}

function sanitizeDetailMessage(raw: string): string | undefined {
  const cleaned = raw
    .replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/\bsk_[A-Za-z0-9_-]+/g, "[REDACTED]")
    .trim();
  if (!cleaned) return undefined;
  return cleaned.length > 220 ? `${cleaned.slice(0, 217)}...` : cleaned;
}

function extractDetailMessage(bodyJson: unknown): string | undefined {
  if (!bodyJson || typeof bodyJson !== "object") return undefined;
  const detail = (bodyJson as { detail?: unknown }).detail;
  if (typeof detail === "string") {
    return sanitizeDetailMessage(detail);
  }
  if (detail && typeof detail === "object") {
    const message = (detail as { message?: unknown }).message;
    if (typeof message === "string") {
      return sanitizeDetailMessage(message);
    }
  }
  return undefined;
}

export function mapElevenLabsError(status: number, bodyJson?: unknown): ElevenLabsClientError {
  const upstreamDetailCode = extractDetailStatus(bodyJson);
  const detailMessage = extractDetailMessage(bodyJson);

  switch (status) {
    case 400:
      return {
        ok: false,
        status: 400,
        code: "ELEVENLABS_BAD_REQUEST",
        message: detailMessage ?? "Requisição rejeitada pela API da ElevenLabs.",
        upstreamStatus: status,
        upstreamDetailCode,
      };
    case 401:
      if (upstreamDetailCode === "missing_permissions") {
        return {
          ok: false,
          status: 403,
          code: "ELEVENLABS_FORBIDDEN",
          message: detailMessage
            ? `Permissão insuficiente na chave API ElevenLabs: ${detailMessage}`
            : "Permissão insuficiente na chave API ElevenLabs (verifique os escopos da API Key).",
          upstreamStatus: status,
          upstreamDetailCode,
        };
      }
      return {
        ok: false,
        status: 401,
        code: "ELEVENLABS_UNAUTHORIZED",
        message: "Chave API ElevenLabs inválida ou expirada.",
        upstreamStatus: status,
        upstreamDetailCode,
      };
    case 402:
      return {
        ok: false,
        status: 402,
        code: "ELEVENLABS_PLAN_REQUIRED",
        message:
          upstreamDetailCode === "quota_exceeded"
            ? "Os créditos de caracteres do plano atual da ElevenLabs foram esgotados."
            : "Seu plano atual da ElevenLabs não inclui este recurso ou os créditos foram esgotados.",
        upstreamStatus: status,
        upstreamDetailCode,
      };
    case 403:
      return {
        ok: false,
        status: 403,
        code: "ELEVENLABS_FORBIDDEN",
        message: detailMessage
          ? `Permissão insuficiente na chave API: ${detailMessage}`
          : "Permissão insuficiente na chave API (verifique os escopos da API Key na ElevenLabs).",
        upstreamStatus: status,
        upstreamDetailCode,
      };
    case 404:
      return {
        ok: false,
        status: 404,
        code: "ELEVENLABS_NOT_FOUND",
        message: "Voz não encontrada na conta ElevenLabs.",
        upstreamStatus: status,
        upstreamDetailCode,
      };
    case 422:
      return {
        ok: false,
        status: 422,
        code: "ELEVENLABS_INVALID_PARAMS",
        message: "Parâmetros ou arquivo de áudio rejeitados pela ElevenLabs.",
        upstreamStatus: status,
        upstreamDetailCode,
      };
    case 429:
      return {
        ok: false,
        status: 429,
        code: "ELEVENLABS_RATE_LIMIT",
        message: "Limite de requisições da ElevenLabs atingido. Aguarde alguns segundos.",
        upstreamStatus: status,
        upstreamDetailCode,
      };
    default:
      return {
        ok: false,
        status: 502,
        code: "ELEVENLABS_UPSTREAM_ERROR",
        message: detailMessage
          ? `Falha ao comunicar com a API da ElevenLabs (HTTP ${status}): ${detailMessage}`
          : "Falha ao comunicar com a API da ElevenLabs.",
        upstreamStatus: status,
        upstreamDetailCode,
      };
  }
}

function createCombinedSignal(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return externalSignal ? AbortSignal.any([externalSignal, timeoutSignal]) : timeoutSignal;
}

async function safeParseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function normalizeStringRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === "string" && val.trim()) {
      result[key] = val.trim();
    }
  }
  return result;
}

function extractLanguages(raw: RawElevenLabsVoice, labels: Record<string, string>): string[] {
  const langs = new Set<string>();
  if (Array.isArray(raw.verified_languages)) {
    for (const item of raw.verified_languages) {
      if (item && typeof item === "object" && typeof (item as { language?: unknown }).language === "string") {
        const lang = (item as { language: string }).language.trim();
        if (lang) langs.add(lang);
      }
    }
  }
  if (labels.language) {
    langs.add(labels.language);
  }
  return Array.from(langs);
}

function normalizeVoiceSettings(
  raw: RawElevenLabsVoice["settings"]
): ElevenLabsVoiceSummary["settings"] {
  if (!raw || typeof raw !== "object") return undefined;
  const settings: NonNullable<ElevenLabsVoiceSummary["settings"]> = {};
  if (typeof raw.stability === "number") settings.stability = raw.stability;
  if (typeof raw.similarity_boost === "number") settings.similarityBoost = raw.similarity_boost;
  if (typeof raw.style === "number") settings.style = raw.style;
  if (typeof raw.speed === "number") settings.speed = raw.speed;
  if (typeof raw.use_speaker_boost === "boolean") settings.useSpeakerBoost = raw.use_speaker_boost;
  return Object.keys(settings).length > 0 ? settings : undefined;
}

function normalizeVoice(raw: RawElevenLabsVoice): ElevenLabsVoiceSummary | null {
  if (typeof raw.voice_id !== "string" || typeof raw.name !== "string") return null;
  const category = typeof raw.category === "string" ? raw.category.trim().toLowerCase() : "other";
  const labels = normalizeStringRecord(raw.labels);
  const previewUrl =
    typeof raw.preview_url === "string" && raw.preview_url.trim().length > 0
      ? raw.preview_url.trim()
      : null;

  return {
    voiceId: raw.voice_id.trim(),
    name: raw.name.trim(),
    category,
    ...(typeof raw.description === "string" && raw.description.trim()
      ? { description: raw.description.trim() }
      : {}),
    previewUrl,
    labels,
    languages: extractLanguages(raw, labels),
    isCustom: category === "cloned" || category === "generated" || category === "professional",
    settings: normalizeVoiceSettings(raw.settings),
  };
}

export async function listElevenLabsVoices(
  credential: ElevenLabsCredential,
  options: ElevenLabsClientOptions = {}
): Promise<ElevenLabsResult<ElevenLabsVoiceSummary[]>> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(`${ELEVENLABS_API_V1}/voices`, {
      method: "GET",
      headers: {
        ...buildElevenLabsAuthHeaders(credential),
        Accept: "application/json",
      },
      signal: createCombinedSignal(DEFAULT_TIMEOUT_MS, options.signal),
    });

    const body = await safeParseJson(response);
    if (!response.ok) return mapElevenLabsError(response.status, body);

    const rawVoices = Array.isArray((body as { voices?: unknown })?.voices)
      ? ((body as { voices: RawElevenLabsVoice[] }).voices)
      : [];

    const normalized = rawVoices
      .map(normalizeVoice)
      .filter((v): v is ElevenLabsVoiceSummary => v !== null)
      .sort((a, b) => {
        if (a.isCustom !== b.isCustom) return a.isCustom ? -1 : 1;
        if (a.category !== b.category) {
          if (a.category === "premade") return -1;
          if (b.category === "premade") return 1;
        }
        return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
      });

    return { ok: true, data: normalized };
  } catch {
    return {
      ok: false,
      status: 502,
      code: "ELEVENLABS_UPSTREAM_ERROR",
      message: "Não foi possível conectar à API da ElevenLabs para listar vozes.",
    };
  }
}

export async function getElevenLabsSubscription(
  credential: ElevenLabsCredential,
  options: ElevenLabsClientOptions = {}
): Promise<ElevenLabsResult<ElevenLabsSubscriptionSummary>> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(`${ELEVENLABS_API_V1}/user/subscription`, {
      method: "GET",
      headers: {
        ...buildElevenLabsAuthHeaders(credential),
        Accept: "application/json",
      },
      signal: createCombinedSignal(DEFAULT_TIMEOUT_MS, options.signal),
    });

    const body = (await safeParseJson(response)) as RawElevenLabsSubscription | null;
    if (!response.ok) return mapElevenLabsError(response.status, body);

    const tier = typeof body?.tier === "string" && body.tier.trim() ? body.tier.trim() : "free";
    const status = typeof body?.status === "string" ? body.status.trim() : "active";
    const characterCount = typeof body?.character_count === "number" ? body.character_count : 0;
    const characterLimit = typeof body?.character_limit === "number" ? body.character_limit : 0;
    const remainingCharacters = Math.max(0, characterLimit - characterCount);
    const usagePercent =
      characterLimit > 0 ? Math.min(100, Math.round((characterCount / characterLimit) * 100)) : 0;
    const nextResetUnix =
      typeof body?.next_character_count_reset_unix === "number"
        ? body.next_character_count_reset_unix
        : undefined;
    const isFreeTier = tier.toLowerCase() === "free";

    return {
      ok: true,
      data: {
        tier,
        status,
        characterCount,
        characterLimit,
        remainingCharacters,
        usagePercent,
        ...(nextResetUnix ? { nextResetAt: new Date(nextResetUnix * 1000).toISOString() } : {}),
        voiceLimit: typeof body?.voice_limit === "number" ? body.voice_limit : 0,
        canUseInstantVoiceCloning: Boolean(body?.can_use_instant_voice_cloning),
        canUseProfessionalVoiceCloning: Boolean(body?.can_use_professional_voice_cloning),
        isFreeTier,
        canUseVoiceLibraryApi: !isFreeTier,
      },
    };
  } catch {
    return {
      ok: false,
      status: 502,
      code: "ELEVENLABS_UPSTREAM_ERROR",
      message: "Não foi possível consultar a assinatura ElevenLabs.",
    };
  }
}

export async function createInstantVoiceClone(
  credential: ElevenLabsCredential,
  input: CreateInstantVoiceCloneInput,
  options: ElevenLabsClientOptions = {}
): Promise<ElevenLabsResult<CreateInstantVoiceCloneOutput>> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const form = new FormData();
  form.append("name", input.name.trim());
  if (input.description?.trim()) {
    form.append("description", input.description.trim());
  }
  if (typeof input.removeBackgroundNoise === "boolean") {
    form.append("remove_background_noise", String(input.removeBackgroundNoise));
  }
  if (input.labels && Object.keys(input.labels).length > 0) {
    form.append("labels", JSON.stringify(input.labels));
  }
  for (const file of input.files) {
    const blob = new Blob([new Uint8Array(file.buffer)], {
      type: file.type || "application/octet-stream",
    });
    form.append("files", blob, file.name);
  }

  try {
    const response = await fetchImpl(`${ELEVENLABS_API_V1}/voices/add`, {
      method: "POST",
      headers: {
        ...buildElevenLabsAuthHeaders(credential),
        Accept: "application/json",
      },
      body: form,
      signal: createCombinedSignal(CLONE_TIMEOUT_MS, options.signal),
    });

    const body = (await safeParseJson(response)) as {
      voice_id?: unknown;
      requires_verification?: unknown;
    } | null;
    if (!response.ok) return mapElevenLabsError(response.status, body);

    if (typeof body?.voice_id !== "string" || !body.voice_id.trim()) {
      return {
        ok: false,
        status: 502,
        code: "ELEVENLABS_UPSTREAM_ERROR",
        message: "A ElevenLabs não retornou o ID da voz clonada.",
      };
    }

    return {
      ok: true,
      data: {
        voiceId: body.voice_id.trim(),
        requiresVerification: Boolean(body.requires_verification),
      },
    };
  } catch {
    return {
      ok: false,
      status: 502,
      code: "ELEVENLABS_UPSTREAM_ERROR",
      message: "Falha ao enviar áudio para clonagem na ElevenLabs.",
    };
  }
}

export async function deleteElevenLabsVoice(
  credential: ElevenLabsCredential,
  voiceId: string,
  options: ElevenLabsClientOptions = {}
): Promise<ElevenLabsResult<{ deleted: true; voiceId: string }>> {
  const trimmedId = voiceId.trim();
  if (!isValidVoiceId(trimmedId)) {
    return {
      ok: false,
      status: 400,
      code: "ELEVENLABS_INVALID_VOICE_ID",
      message: "Voice ID inválido para exclusão.",
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(
      `${ELEVENLABS_API_V1}/voices/${encodeURIComponent(trimmedId)}`,
      {
        method: "DELETE",
        headers: {
          ...buildElevenLabsAuthHeaders(credential),
          Accept: "application/json",
        },
        signal: createCombinedSignal(DEFAULT_TIMEOUT_MS, options.signal),
      }
    );

    const body = await safeParseJson(response);
    if (!response.ok) return mapElevenLabsError(response.status, body);

    return { ok: true, data: { deleted: true, voiceId: trimmedId } };
  } catch {
    return {
      ok: false,
      status: 502,
      code: "ELEVENLABS_UPSTREAM_ERROR",
      message: "Falha ao excluir a voz na ElevenLabs.",
    };
  }
}
