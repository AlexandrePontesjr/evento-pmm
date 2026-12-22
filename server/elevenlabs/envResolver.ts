import type { ElevenLabsCredential } from "../elevenlabsClient";
import type { ElevenLabsPublicStatus, ISettingsStore } from "../storage/settingsStore";
import type { ElevenLabsOAuthStatus, IElevenLabsAuthManager } from "./cliHelpers";

export interface ResolvedElevenLabsAuth {
  env: Record<string, string | undefined>;
  credential: ElevenLabsCredential | null;
  source: "saved" | "oauth" | "env" | "none";
}

/**
 * Resolves effective ElevenLabs credentials with precedence: saved key -> browser OAuth -> .env key.
 */
export function resolveEffectiveElevenLabsEnv(
  settingsStore: ISettingsStore,
  baseEnv: Record<string, string | undefined>,
  oauthAuth?: IElevenLabsAuthManager
): ResolvedElevenLabsAuth {
  const effectiveEnv = settingsStore.getEffectiveEnv(baseEnv);
  const publicStatus = settingsStore.getPublicStatus(baseEnv);

  if (publicStatus.elevenlabs.apiKeySource === "saved" && effectiveEnv.ELEVENLABS_API_KEY?.trim()) {
    const key = effectiveEnv.ELEVENLABS_API_KEY.trim();
    return { env: effectiveEnv, credential: { type: "apiKey", value: key }, source: "saved" };
  }

  const oauthToken = oauthAuth?.getOAuthToken();
  if (oauthToken) {
    const nextEnv: Record<string, string | undefined> = {
      ...effectiveEnv,
      ELEVENLABS_OAUTH_TOKEN: oauthToken,
    };
    delete nextEnv.ELEVENLABS_API_KEY;
    return { env: nextEnv, credential: { type: "bearer", value: oauthToken }, source: "oauth" };
  }

  const envKey = effectiveEnv.ELEVENLABS_API_KEY?.trim();
  if (envKey) {
    return { env: effectiveEnv, credential: { type: "apiKey", value: envKey }, source: "env" };
  }

  return { env: effectiveEnv, credential: null, source: "none" };
}

/**
 * Augments public ElevenLabs integration status with active browser OAuth session state.
 */
export function decorateElevenLabsPublicStatus(
  publicStatus: ElevenLabsPublicStatus,
  oauthAuth?: IElevenLabsAuthManager
): ElevenLabsPublicStatus & { oauth?: ElevenLabsOAuthStatus } {
  if (!oauthAuth) return publicStatus;
  const oauth = oauthAuth.getStatus();

  if (publicStatus.apiKeySource !== "saved" && oauth.authenticated) {
    return {
      ...publicStatus,
      apiKeyConfigured: true,
      apiKeySource: "oauth",
      maskedApiKey: "OAuth (Navegador)",
      ready: Boolean(publicStatus.voiceId),
      oauth,
    };
  }

  return {
    ...publicStatus,
    oauth,
  };
}
