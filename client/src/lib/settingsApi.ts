import type { ElevenLabsVoiceSettingsOverride } from "./elevenlabsApi";
export type PhotoboothStyleId = "clay" | "pixar" | "anime" | "sticker" | "hero";
import { withBase } from "./basePath";

export type SecretSource = "saved" | "env" | "none";

export interface PublicTripoAccount {
  id: string;
  label: string;
  maskedKey: string;
  active: boolean;
  createdAt: string;
}

export interface PublicElevenLabsAccount {
  id: string;
  label: string;
  maskedKey: string;
  voiceId?: string;
  secretVoiceId?: string;
  renatoVoiceId?: string;
  beatrizVoiceId?: string;
  modelId?: string;
  active: boolean;
  createdAt: string;
}

export interface TripoStatus {
  configured: boolean;
  maskedKey?: string;
  source: SecretSource;
  activeAccountId?: string;
  activeAccountLabel?: string;
  accounts: PublicTripoAccount[];
}

export interface ElevenLabsOAuthStatus {
  cliAvailable: boolean;
  authenticated: boolean;
  hasPendingSession: boolean;
  pendingSessionId?: string;
  pendingAuthUrl?: string;
  bridgeActive?: boolean;
  lastError?: string;
}

export interface ElevenLabsStatus {
  apiKeyConfigured: boolean;
  maskedApiKey?: string;
  apiKeySource: SecretSource | "oauth";
  voiceId: string;
  voiceIdSource: "saved" | "env" | "default";
  secretVoiceId: string;
  secretVoiceIdSource: "saved" | "env" | "default";
  renatoVoiceId: string;
  renatoVoiceIdSource: "saved" | "env" | "default";
  beatrizVoiceId: string;
  beatrizVoiceIdSource: "saved" | "env" | "default";
  modelId: string;
  modelIdSource: "saved" | "env" | "default";
  voiceSettings: ElevenLabsVoiceSettingsOverride;
  ready: boolean;
  activeAccountId?: string;
  activeAccountLabel?: string;
  accounts: PublicElevenLabsAccount[];
  oauth?: ElevenLabsOAuthStatus;
}

export interface ElevenLabsModelOption {
  id: string;
  label: string;
  description: string;
}

export interface GeminiImageModelOption {
  id: string;
  label: string;
  description: string;
  recommended?: boolean;
}

export interface PhotoboothSettingsStatus {
  geminiApiKeyConfigured: boolean;
  maskedGeminiApiKey?: string;
  geminiApiKeySource: SecretSource;
  model: string;
  modelSource: "saved" | "env" | "default";
  publicBaseUrl?: string;
  publicBaseUrlSource: SecretSource;
  styleExamples?: Record<PhotoboothStyleId, string>;
  customStyleExamples?: Partial<Record<PhotoboothStyleId, string>>;
}

export interface IntegrationsSettingsResponse {
  tripo: TripoStatus;
  elevenlabs: ElevenLabsStatus;
  elevenlabsModels: ElevenLabsModelOption[];
  photobooth: PhotoboothSettingsStatus;
  geminiImageModels: GeminiImageModelOption[];
  updatedAt?: string;
}

export interface UpdateIntegrationsPatch {
  tripoApiKey?: string | null;
  elevenlabsApiKey?: string | null;
  elevenlabsVoiceId?: string | null;
  elevenlabsSecretVoiceId?: string | null;
  elevenlabsRenatoVoiceId?: string | null;
  elevenlabsBeatrizVoiceId?: string | null;
  elevenlabsModelId?: string | null;
  elevenlabsVoiceSettings?: ElevenLabsVoiceSettingsOverride | null;
  geminiApiKey?: string | null;
  photoboothModel?: string | null;
  publicBaseUrl?: string | null;
}

export interface TripoTestResponse {
  ok: boolean;
  balance?: number;
  message: string;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const payload = (await res.json().catch(() => null)) as {
    error?: { message?: string };
    message?: string;
  } | null;
  return payload?.error?.message ?? payload?.message ?? fallback;
}

export async function getIntegrationsSettings(): Promise<IntegrationsSettingsResponse> {
  const res = await fetch(withBase("/api/settings/integrations"), {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Erro HTTP ${res.status} ao carregar configurações.`)
    );
  }
  return (await res.json()) as IntegrationsSettingsResponse;
}

export async function updateIntegrationsSettings(
  patch: UpdateIntegrationsPatch
): Promise<{
  ok: boolean;
  tripo: TripoStatus;
  elevenlabs: ElevenLabsStatus;
  photobooth: PhotoboothSettingsStatus;
  updatedAt?: string;
}> {
  const res = await fetch(withBase("/api/settings/integrations"), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Erro HTTP ${res.status} ao salvar configurações.`)
    );
  }
  return (await res.json()) as {
    ok: boolean;
    tripo: TripoStatus;
    elevenlabs: ElevenLabsStatus;
    photobooth: PhotoboothSettingsStatus;
    updatedAt?: string;
  };
}

export async function testTripoConnection(): Promise<TripoTestResponse> {
  const res = await fetch(withBase("/api/settings/integrations/test-tripo"), {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao testar Tripo (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as TripoTestResponse;
}

export async function testElevenLabsVoice(
  voiceSlot: "default" | "secret" | "renato" | "beatriz" = "default",
  customVoiceId?: string
): Promise<Blob> {
  const cleanCustomId = customVoiceId?.trim();
  const res = await fetch(withBase("/api/settings/integrations/test-elevenlabs"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "audio/mpeg, application/json",
    },
    body: JSON.stringify({
      voiceSlot,
      ...(cleanCustomId ? { customVoiceId: cleanCustomId } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao testar ElevenLabs (HTTP ${res.status}).`)
    );
  }
  return await res.blob();
}

export async function createTripoAccount(input: {
  label: string;
  apiKey: string;
  activate?: boolean;
}): Promise<{ ok: true; account: PublicTripoAccount; tripo: TripoStatus }> {
  const res = await fetch(withBase("/api/settings/accounts/tripo"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao salvar conta Tripo (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as { ok: true; account: PublicTripoAccount; tripo: TripoStatus };
}

export async function activateTripoAccount(
  accountId: string | "env"
): Promise<{ ok: true; tripo: TripoStatus }> {
  const res = await fetch(
    withBase(`/api/settings/accounts/tripo/${encodeURIComponent(accountId)}/activate`),
    {
      method: "POST",
      headers: { Accept: "application/json" },
    }
  );
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao ativar conta Tripo (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as { ok: true; tripo: TripoStatus };
}

export async function deleteTripoAccount(
  accountId: string
): Promise<{ ok: true; tripo: TripoStatus }> {
  const res = await fetch(withBase(`/api/settings/accounts/tripo/${encodeURIComponent(accountId)}`), {
    method: "DELETE",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao excluir conta Tripo (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as { ok: true; tripo: TripoStatus };
}

export async function createElevenLabsAccount(input: {
  label: string;
  apiKey: string;
  voiceId?: string;
  secretVoiceId?: string;
  renatoVoiceId?: string;
  beatrizVoiceId?: string;
  modelId?: string;
  activate?: boolean;
}): Promise<{ ok: true; account: PublicElevenLabsAccount; elevenlabs: ElevenLabsStatus }> {
  const res = await fetch(withBase("/api/settings/accounts/elevenlabs"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao salvar conta ElevenLabs (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as {
    ok: true;
    account: PublicElevenLabsAccount;
    elevenlabs: ElevenLabsStatus;
  };
}

export async function activateElevenLabsAccount(
  accountId: string | "env"
): Promise<{ ok: true; elevenlabs: ElevenLabsStatus }> {
  const res = await fetch(
    withBase(`/api/settings/accounts/elevenlabs/${encodeURIComponent(accountId)}/activate`),
    {
      method: "POST",
      headers: { Accept: "application/json" },
    }
  );
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao ativar conta ElevenLabs (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as { ok: true; elevenlabs: ElevenLabsStatus };
}

export async function deleteElevenLabsAccount(
  accountId: string
): Promise<{ ok: true; elevenlabs: ElevenLabsStatus }> {
  const res = await fetch(
    withBase(`/api/settings/accounts/elevenlabs/${encodeURIComponent(accountId)}`),
    {
      method: "DELETE",
      headers: { Accept: "application/json" },
    }
  );
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao excluir conta ElevenLabs (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as { ok: true; elevenlabs: ElevenLabsStatus };
}

export async function getElevenLabsAuthStatus(): Promise<ElevenLabsOAuthStatus> {
  const res = await fetch(withBase("/api/settings/elevenlabs/auth/status"), {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao verificar sessão ElevenLabs (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as ElevenLabsOAuthStatus;
}

export async function startElevenLabsAuth(): Promise<{
  ok: true;
  sessionId: string;
  authUrl: string;
  bridgeActive: boolean;
  instructions: string;
}> {
  const res = await fetch(withBase("/api/settings/elevenlabs/auth/start"), {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao iniciar login ElevenLabs (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as {
    ok: true;
    sessionId: string;
    authUrl: string;
    bridgeActive: boolean;
    instructions: string;
  };
}

export async function submitElevenLabsAuthCallback(
  sessionId: string,
  callbackUrl: string
): Promise<{ ok: true; authenticated: boolean; elevenlabs: ElevenLabsStatus }> {
  const res = await fetch(withBase("/api/settings/elevenlabs/auth/submit"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sessionId, callbackUrl }),
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao confirmar login ElevenLabs (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as {
    ok: true;
    authenticated: boolean;
    elevenlabs: ElevenLabsStatus;
  };
}

export async function cancelElevenLabsAuth(): Promise<void> {
  await fetch(withBase("/api/settings/elevenlabs/auth/cancel"), {
    method: "POST",
    headers: { Accept: "application/json" },
  }).catch(() => undefined);
}

export async function uploadPhotoboothStyleExample(
  styleId: PhotoboothStyleId,
  base64Data: string,
  mimeType: "image/png" | "image/jpeg" | "image/webp"
): Promise<{ ok: true; styleId: PhotoboothStyleId; previewImageUrl: string; photobooth: PhotoboothSettingsStatus }> {
  const res = await fetch(
    withBase(`/api/settings/photobooth/examples/${encodeURIComponent(styleId)}`),
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ base64Data, mimeType }),
    }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Erro ao enviar foto de exemplo."));
  }
  return (await res.json()) as {
    ok: true;
    styleId: PhotoboothStyleId;
    previewImageUrl: string;
    photobooth: PhotoboothSettingsStatus;
  };
}

export async function resetPhotoboothStyleExample(
  styleId: PhotoboothStyleId
): Promise<{ ok: true; styleId: PhotoboothStyleId; previewImageUrl: string; photobooth: PhotoboothSettingsStatus }> {
  const res = await fetch(
    withBase(`/api/settings/photobooth/examples/${encodeURIComponent(styleId)}`),
    { method: "DELETE", headers: { Accept: "application/json" } }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Erro ao restaurar foto padrão."));
  }
  return (await res.json()) as {
    ok: true;
    styleId: PhotoboothStyleId;
    previewImageUrl: string;
    photobooth: PhotoboothSettingsStatus;
  };
}

export async function logoutElevenLabsAuth(): Promise<{
  ok: true;
  elevenlabs: ElevenLabsStatus;
}> {
  const res = await fetch(withBase("/api/settings/elevenlabs/auth/logout"), {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, `Falha ao desconectar ElevenLabs (HTTP ${res.status}).`)
    );
  }
  return (await res.json()) as { ok: true; elevenlabs: ElevenLabsStatus };
}
