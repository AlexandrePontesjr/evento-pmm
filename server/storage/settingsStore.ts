import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { atomicWriteJson } from "./atomicWrite";
import {
  DEFAULT_ELEVENLABS_MODEL_ID,
  DEFAULT_ELEVENLABS_VOICE_IDS,
  DEFAULT_ELEVENLABS_VOICE_SETTINGS,
  type ElevenLabsVoiceSettingsOverride,
} from "../elevenlabsTts";
import {
  DEFAULT_PHOTOBOOTH_MODEL,
  MAX_ACCOUNTS_PER_SERVICE,
  PersistedIntegrationSettingsSchema,
  maskSecret,
  resolvePhotoboothStyleExamples,
  type AddElevenLabsAccountInput,
  type AddTripoAccountInput,
  type IntegrationPublicStatus,
  type IntegrationSettingsPatch,
  type PersistedIntegrationSettings,
  type PhotoboothStyleExamplesMap,
  type PhotoboothStyleId,
  type PublicElevenLabsAccount,
  type PublicTripoAccount,
  type SavedElevenLabsAccount,
  type SavedTripoAccount,
  type SecretSource,
} from "./settingsSchema";

export * from "./settingsSchema";

export interface ISettingsStore {
  ensureLoaded(): Promise<void>;
  getEffectiveEnv(
    baseEnv?: Record<string, string | undefined>
  ): Record<string, string | undefined>;
  getPublicStatus(
    baseEnv?: Record<string, string | undefined>
  ): IntegrationPublicStatus;
  getVoiceSettings(): ElevenLabsVoiceSettingsOverride | undefined;
  getPhotoboothStyleExamples(): Record<PhotoboothStyleId, string>;
  setPhotoboothStyleExample(
    styleId: PhotoboothStyleId,
    url: string | null
  ): Promise<string | undefined>;
  updateSettings(patch: IntegrationSettingsPatch): Promise<PersistedIntegrationSettings>;
  addTripoAccount(input: AddTripoAccountInput): Promise<PublicTripoAccount>;
  activateTripoAccount(accountId: string | null): Promise<void>;
  deleteTripoAccount(accountId: string): Promise<boolean>;
  addElevenLabsAccount(input: AddElevenLabsAccountInput): Promise<PublicElevenLabsAccount>;
  activateElevenLabsAccount(accountId: string | null): Promise<void>;
  deleteElevenLabsAccount(accountId: string): Promise<boolean>;
}

function applyPatchField(
  current: string | undefined,
  incoming: string | null | undefined
): string | undefined {
  if (incoming === undefined) return current;
  if (incoming === null) return undefined;
  const trimmed = incoming.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveWithSource(
  saved: string | undefined,
  envValue: string | undefined
): { value: string; source: SecretSource } {
  const cleanSaved = saved?.trim();
  if (cleanSaved) return { value: cleanSaved, source: "saved" };
  const cleanEnv = envValue?.trim();
  if (cleanEnv) return { value: cleanEnv, source: "env" };
  return { value: "", source: "none" };
}

function toPublicTripoAccount(
  acc: SavedTripoAccount,
  activeId?: string
): PublicTripoAccount {
  return {
    id: acc.id,
    label: acc.label,
    maskedKey: maskSecret(acc.apiKey) ?? "••••",
    active: acc.id === activeId,
    createdAt: acc.createdAt,
  };
}

function toPublicElevenLabsAccount(
  acc: SavedElevenLabsAccount,
  activeId?: string
): PublicElevenLabsAccount {
  return {
    id: acc.id,
    label: acc.label,
    maskedKey: maskSecret(acc.apiKey) ?? "••••",
    ...(acc.voiceId ? { voiceId: acc.voiceId } : {}),
    ...(acc.secretVoiceId ? { secretVoiceId: acc.secretVoiceId } : {}),
    ...(acc.renatoVoiceId ? { renatoVoiceId: acc.renatoVoiceId } : {}),
    ...(acc.beatrizVoiceId ? { beatrizVoiceId: acc.beatrizVoiceId } : {}),
    ...(acc.modelId ? { modelId: acc.modelId } : {}),
    active: acc.id === activeId,
    createdAt: acc.createdAt,
  };
}

/**
 * Persists user-configured integration overrides and named accounts in
 * `<baseDir>/integration-settings.json` (outside Git) and exposes masked status.
 */
export class FileSettingsStore implements ISettingsStore {
  private readonly filePath: string;
  private loaded = false;
  private cached: PersistedIntegrationSettings = {};
  private writeQueue: Promise<unknown> = Promise.resolve();
  private readonly writeJsonImpl: typeof atomicWriteJson;

  constructor(baseDir: string, options?: { writeJsonImpl?: typeof atomicWriteJson }) {
    this.filePath = path.join(baseDir, "integration-settings.json");
    this.writeJsonImpl = options?.writeJsonImpl ?? atomicWriteJson;
  }

  private withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(fn, fn);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const parsed = PersistedIntegrationSettingsSchema.safeParse(JSON.parse(raw));
      this.cached = parsed.success ? parsed.data : {};
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
        this.cached = {};
      }
    } finally {
      this.loaded = true;
    }
  }

  private getActiveTripoAccount(): SavedTripoAccount | undefined {
    const id = this.cached.activeTripoAccountId;
    if (!id) return undefined;
    return this.cached.tripoAccounts?.find((a) => a.id === id);
  }

  private getActiveElevenLabsAccount(): SavedElevenLabsAccount | undefined {
    const id = this.cached.activeElevenLabsAccountId;
    if (!id) return undefined;
    return this.cached.elevenlabsAccounts?.find((a) => a.id === id);
  }

  private async saveValidated(candidate: unknown): Promise<PersistedIntegrationSettings> {
    const validated = PersistedIntegrationSettingsSchema.parse({
      ...(candidate as Record<string, unknown>),
      updatedAt: new Date().toISOString(),
    });
    await this.writeJsonImpl(this.filePath, validated, { mode: 0o600 });
    this.cached = validated;
    this.loaded = true;
    return validated;
  }

  getEffectiveEnv(
    baseEnv: Record<string, string | undefined> = process.env
  ): Record<string, string | undefined> {
    const next: Record<string, string | undefined> = { ...baseEnv };
    const activeTripo = this.getActiveTripoAccount();
    const activeEleven = this.getActiveElevenLabsAccount();

    const overrides: Array<[string, string | undefined]> = [
      ["TRIPO_API_KEY", activeTripo?.apiKey ?? this.cached.tripoApiKey],
      ["ELEVENLABS_API_KEY", activeEleven?.apiKey ?? this.cached.elevenlabsApiKey],
      [
        "ELEVENLABS_BOTELHINHO_ID",
        activeEleven ? activeEleven.voiceId : this.cached.elevenlabsVoiceId,
      ],
      [
        "ELEVENLABS_SECRET_VOICE_ID",
        activeEleven ? activeEleven.secretVoiceId : this.cached.elevenlabsSecretVoiceId,
      ],
      [
        "ELEVENLABS_RENATO_ID",
        activeEleven ? activeEleven.renatoVoiceId : this.cached.elevenlabsRenatoVoiceId,
      ],
      [
        "ELEVENLABS_BEATRIZ_ID",
        activeEleven ? activeEleven.beatrizVoiceId : this.cached.elevenlabsBeatrizVoiceId,
      ],
      [
        "ELEVENLABS_MODEL_ID",
        activeEleven ? activeEleven.modelId : this.cached.elevenlabsModelId,
      ],
      ["GEMINI_API_KEY", this.cached.geminiApiKey],
      ["PHOTOBOOTH_MODEL", this.cached.photoboothModel],
      ["PUBLIC_BASE_URL", this.cached.publicBaseUrl],
    ];
    for (const [envKey, val] of overrides) {
      const clean = val?.trim();
      if (clean) next[envKey] = clean;
    }
    return next;
  }

  getPublicStatus(
    baseEnv: Record<string, string | undefined> = process.env
  ): IntegrationPublicStatus {
    const activeTripo = this.getActiveTripoAccount();
    const activeEleven = this.getActiveElevenLabsAccount();

    const tripo = resolveWithSource(
      activeTripo?.apiKey ?? this.cached.tripoApiKey,
      baseEnv.TRIPO_API_KEY
    );
    const elevenKey = resolveWithSource(
      activeEleven?.apiKey ?? this.cached.elevenlabsApiKey,
      baseEnv.ELEVENLABS_API_KEY
    );
    const voice = resolveWithSource(
      activeEleven ? activeEleven.voiceId : this.cached.elevenlabsVoiceId,
      baseEnv.ELEVENLABS_BOTELHINHO_ID?.trim() || baseEnv.ELEVENLABS_VOICE_ID
    );
    const secretVoice = resolveWithSource(
      activeEleven ? activeEleven.secretVoiceId : this.cached.elevenlabsSecretVoiceId,
      baseEnv.ELEVENLABS_SECRET_VOICE_ID
    );
    const renatoVoice = resolveWithSource(
      activeEleven ? activeEleven.renatoVoiceId : this.cached.elevenlabsRenatoVoiceId,
      baseEnv.ELEVENLABS_RENATO_ID
    );
    const beatrizVoice = resolveWithSource(
      activeEleven ? activeEleven.beatrizVoiceId : this.cached.elevenlabsBeatrizVoiceId,
      baseEnv.ELEVENLABS_BEATRIZ_ID
    );
    const model = resolveWithSource(
      activeEleven ? activeEleven.modelId : this.cached.elevenlabsModelId,
      baseEnv.ELEVENLABS_MODEL_ID
    );
    const geminiKey = resolveWithSource(this.cached.geminiApiKey, baseEnv.GEMINI_API_KEY);
    const pbModel = resolveWithSource(this.cached.photoboothModel, baseEnv.PHOTOBOOTH_MODEL);
    const publicBaseUrl = resolveWithSource(this.cached.publicBaseUrl, baseEnv.PUBLIC_BASE_URL);

    const effectiveVoiceSettings = activeEleven
      ? activeEleven.voiceSettings
      : this.cached.elevenlabsVoiceSettings;

    return {
      tripo: {
        configured: Boolean(tripo.value),
        maskedKey: maskSecret(tripo.value),
        source: tripo.source,
        ...(activeTripo
          ? { activeAccountId: activeTripo.id, activeAccountLabel: activeTripo.label }
          : {}),
        accounts: (this.cached.tripoAccounts ?? []).map((a) =>
          toPublicTripoAccount(a, activeTripo?.id)
        ),
      },
      elevenlabs: {
        apiKeyConfigured: Boolean(elevenKey.value),
        maskedApiKey: maskSecret(elevenKey.value),
        apiKeySource: elevenKey.source,
        voiceId: voice.value || DEFAULT_ELEVENLABS_VOICE_IDS.default,
        voiceIdSource: voice.source === "none" ? "default" : voice.source,
        secretVoiceId: secretVoice.value || DEFAULT_ELEVENLABS_VOICE_IDS.secret,
        secretVoiceIdSource: secretVoice.source === "none" ? "default" : secretVoice.source,
        renatoVoiceId: renatoVoice.value || DEFAULT_ELEVENLABS_VOICE_IDS.renato,
        renatoVoiceIdSource: renatoVoice.source === "none" ? "default" : renatoVoice.source,
        beatrizVoiceId: beatrizVoice.value || DEFAULT_ELEVENLABS_VOICE_IDS.beatriz,
        beatrizVoiceIdSource: beatrizVoice.source === "none" ? "default" : beatrizVoice.source,
        modelId: model.value || DEFAULT_ELEVENLABS_MODEL_ID,
        modelIdSource: model.source === "none" ? "default" : model.source,
        voiceSettings: {
          ...DEFAULT_ELEVENLABS_VOICE_SETTINGS,
          ...(effectiveVoiceSettings ?? {}),
        },
        ready: Boolean(elevenKey.value && (voice.value || DEFAULT_ELEVENLABS_VOICE_IDS.default)),
        ...(activeEleven
          ? { activeAccountId: activeEleven.id, activeAccountLabel: activeEleven.label }
          : {}),
        accounts: (this.cached.elevenlabsAccounts ?? []).map((a) =>
          toPublicElevenLabsAccount(a, activeEleven?.id)
        ),
      },
      photobooth: {
        geminiApiKeyConfigured: Boolean(geminiKey.value),
        maskedGeminiApiKey: maskSecret(geminiKey.value),
        geminiApiKeySource: geminiKey.source,
        model: pbModel.value || DEFAULT_PHOTOBOOTH_MODEL,
        modelSource: pbModel.source === "none" ? "default" : pbModel.source,
        ...(publicBaseUrl.value ? { publicBaseUrl: publicBaseUrl.value } : {}),
        publicBaseUrlSource: publicBaseUrl.source,
        styleExamples: this.getPhotoboothStyleExamples(),
        customStyleExamples: { ...(this.cached.photoboothStyleExamples ?? {}) },
      },
      ...(this.cached.updatedAt ? { updatedAt: this.cached.updatedAt } : {}),
    };
  }

  getPhotoboothStyleExamples(): Record<PhotoboothStyleId, string> {
    return resolvePhotoboothStyleExamples(this.cached.photoboothStyleExamples);
  }

  async setPhotoboothStyleExample(
    styleId: PhotoboothStyleId,
    url: string | null
  ): Promise<string | undefined> {
    return this.withWriteLock(async () => {
      await this.ensureLoaded();
      const prevMap: PhotoboothStyleExamplesMap = {
        ...(this.cached.photoboothStyleExamples ?? {}),
      };
      const previousUrl = prevMap[styleId];
      if (url === null) {
        delete prevMap[styleId];
      } else {
        prevMap[styleId] = url;
      }
      const hasAny = Object.keys(prevMap).length > 0;
      const next: PersistedIntegrationSettings = { ...this.cached };
      if (hasAny) {
        next.photoboothStyleExamples = prevMap;
      } else {
        delete next.photoboothStyleExamples;
      }
      await this.saveValidated(next);
      return previousUrl;
    });
  }

  getVoiceSettings(): ElevenLabsVoiceSettingsOverride | undefined {
    const activeEleven = this.getActiveElevenLabsAccount();
    return activeEleven ? activeEleven.voiceSettings : this.cached.elevenlabsVoiceSettings;
  }

  async updateSettings(
    patch: IntegrationSettingsPatch
  ): Promise<PersistedIntegrationSettings> {
    return this.withWriteLock(async () => {
      await this.ensureLoaded();

    let nextActiveTripoId = this.cached.activeTripoAccountId;
    let nextTripoAccounts = this.cached.tripoAccounts ? [...this.cached.tripoAccounts] : undefined;
    let nextLegacyTripoKey = this.cached.tripoApiKey;

    if (patch.tripoApiKey === null) {
      nextActiveTripoId = undefined;
      nextLegacyTripoKey = undefined;
    } else if (patch.tripoApiKey !== undefined && patch.tripoApiKey.trim()) {
      const cleanKey = patch.tripoApiKey.trim();
      const activeIdx = nextTripoAccounts?.findIndex((a) => a.id === nextActiveTripoId) ?? -1;
      if (activeIdx >= 0 && nextTripoAccounts) {
        nextTripoAccounts[activeIdx] = { ...nextTripoAccounts[activeIdx], apiKey: cleanKey };
      } else {
        nextLegacyTripoKey = cleanKey;
      }
    }

    let nextActiveElId = this.cached.activeElevenLabsAccountId;
    let nextElAccounts = this.cached.elevenlabsAccounts
      ? [...this.cached.elevenlabsAccounts]
      : undefined;
    let nextElApiKey = this.cached.elevenlabsApiKey;
    let nextElVoiceId = this.cached.elevenlabsVoiceId;
    let nextElSecretId = this.cached.elevenlabsSecretVoiceId;
    let nextElRenatoId = this.cached.elevenlabsRenatoVoiceId;
    let nextElBeatrizId = this.cached.elevenlabsBeatrizVoiceId;
    let nextElModelId = this.cached.elevenlabsModelId;
    let nextElVoiceSettings = this.cached.elevenlabsVoiceSettings;

    const activeElIdx = nextElAccounts?.findIndex((a) => a.id === nextActiveElId) ?? -1;
    if (patch.elevenlabsApiKey === null) {
      nextActiveElId = undefined;
      nextElApiKey = undefined;
      nextElVoiceId = undefined;
      nextElSecretId = undefined;
      nextElRenatoId = undefined;
      nextElBeatrizId = undefined;
      nextElModelId = undefined;
      nextElVoiceSettings = undefined;
    } else if (activeElIdx >= 0 && nextElAccounts) {
      const current = nextElAccounts[activeElIdx];
      const updatedVoiceSettings =
        patch.elevenlabsVoiceSettings === undefined
          ? current.voiceSettings
          : patch.elevenlabsVoiceSettings === null
            ? undefined
            : patch.elevenlabsVoiceSettings;
      nextElAccounts[activeElIdx] = {
        ...current,
        apiKey: patch.elevenlabsApiKey?.trim() ? patch.elevenlabsApiKey.trim() : current.apiKey,
        voiceId: applyPatchField(current.voiceId, patch.elevenlabsVoiceId),
        secretVoiceId: applyPatchField(current.secretVoiceId, patch.elevenlabsSecretVoiceId),
        renatoVoiceId: applyPatchField(current.renatoVoiceId, patch.elevenlabsRenatoVoiceId),
        beatrizVoiceId: applyPatchField(current.beatrizVoiceId, patch.elevenlabsBeatrizVoiceId),
        modelId: applyPatchField(current.modelId, patch.elevenlabsModelId),
        ...(updatedVoiceSettings ? { voiceSettings: updatedVoiceSettings } : {}),
      };
      if (patch.elevenlabsVoiceSettings === null) {
        delete nextElAccounts[activeElIdx].voiceSettings;
      }
    } else {
      nextElApiKey = applyPatchField(nextElApiKey, patch.elevenlabsApiKey);
      nextElVoiceId = applyPatchField(nextElVoiceId, patch.elevenlabsVoiceId);
      nextElSecretId = applyPatchField(nextElSecretId, patch.elevenlabsSecretVoiceId);
      nextElRenatoId = applyPatchField(nextElRenatoId, patch.elevenlabsRenatoVoiceId);
      nextElBeatrizId = applyPatchField(nextElBeatrizId, patch.elevenlabsBeatrizVoiceId);
      nextElModelId = applyPatchField(nextElModelId, patch.elevenlabsModelId);
      nextElVoiceSettings =
        patch.elevenlabsVoiceSettings === undefined
          ? nextElVoiceSettings
          : patch.elevenlabsVoiceSettings === null
            ? undefined
            : patch.elevenlabsVoiceSettings;
    }

    const nextGeminiApiKey = applyPatchField(this.cached.geminiApiKey, patch.geminiApiKey);
    const nextPbModel = applyPatchField(this.cached.photoboothModel, patch.photoboothModel);
    const nextPublicBaseUrl = applyPatchField(this.cached.publicBaseUrl, patch.publicBaseUrl);

    return this.saveValidated({
      ...(nextLegacyTripoKey ? { tripoApiKey: nextLegacyTripoKey } : {}),
      ...(nextActiveTripoId ? { activeTripoAccountId: nextActiveTripoId } : {}),
      ...(nextTripoAccounts && nextTripoAccounts.length > 0
        ? { tripoAccounts: nextTripoAccounts }
        : {}),
      ...(nextElApiKey ? { elevenlabsApiKey: nextElApiKey } : {}),
      ...(nextElVoiceId ? { elevenlabsVoiceId: nextElVoiceId } : {}),
      ...(nextElSecretId ? { elevenlabsSecretVoiceId: nextElSecretId } : {}),
      ...(nextElRenatoId ? { elevenlabsRenatoVoiceId: nextElRenatoId } : {}),
      ...(nextElBeatrizId ? { elevenlabsBeatrizVoiceId: nextElBeatrizId } : {}),
      ...(nextElModelId ? { elevenlabsModelId: nextElModelId } : {}),
      ...(nextElVoiceSettings ? { elevenlabsVoiceSettings: nextElVoiceSettings } : {}),
      ...(nextActiveElId ? { activeElevenLabsAccountId: nextActiveElId } : {}),
      ...(nextElAccounts && nextElAccounts.length > 0
        ? { elevenlabsAccounts: nextElAccounts }
        : {}),
      ...(nextGeminiApiKey ? { geminiApiKey: nextGeminiApiKey } : {}),
      ...(nextPbModel ? { photoboothModel: nextPbModel } : {}),
      ...(this.cached.photoboothStyleExamples
        ? { photoboothStyleExamples: this.cached.photoboothStyleExamples }
        : {}),
      ...(nextPublicBaseUrl ? { publicBaseUrl: nextPublicBaseUrl } : {}),
    });
    });
  }

  async addTripoAccount(input: AddTripoAccountInput): Promise<PublicTripoAccount> {
    return this.withWriteLock(async () => {
      await this.ensureLoaded();
      const existing = this.cached.tripoAccounts ?? [];
      if (existing.length >= MAX_ACCOUNTS_PER_SERVICE) {
        throw new Error(`Limite de ${MAX_ACCOUNTS_PER_SERVICE} contas Tripo atingido.`);
      }
      const id = `trp_${crypto.randomBytes(6).toString("hex")}`;
      const newAcc: SavedTripoAccount = {
        id,
        label: input.label.trim(),
        apiKey: input.apiKey.trim(),
        createdAt: new Date().toISOString(),
      };
      const activate = input.activate !== false;
      const nextActiveId = activate ? id : this.cached.activeTripoAccountId;
      await this.saveValidated({
        ...this.cached,
        tripoAccounts: [...existing, newAcc],
        ...(nextActiveId ? { activeTripoAccountId: nextActiveId } : {}),
      });
      return toPublicTripoAccount(newAcc, nextActiveId);
    });
  }

  async activateTripoAccount(accountId: string | null): Promise<void> {
    return this.withWriteLock(async () => {
      await this.ensureLoaded();
      if (accountId === null) {
        const next = { ...this.cached };
        delete next.activeTripoAccountId;
        await this.saveValidated(next);
        return;
      }
      const found = this.cached.tripoAccounts?.find((a) => a.id === accountId);
      if (!found) {
        throw new Error("Conta Tripo não encontrada.");
      }
      await this.saveValidated({ ...this.cached, activeTripoAccountId: found.id });
    });
  }

  async deleteTripoAccount(accountId: string): Promise<boolean> {
    return this.withWriteLock(async () => {
      await this.ensureLoaded();
      const existing = this.cached.tripoAccounts ?? [];
      const remaining = existing.filter((a) => a.id !== accountId);
      if (remaining.length === existing.length) return false;

      const next: PersistedIntegrationSettings = { ...this.cached };
      next.tripoAccounts = remaining.length > 0 ? remaining : undefined;
      if (next.activeTripoAccountId === accountId) {
        next.activeTripoAccountId = remaining[0]?.id;
      }
      await this.saveValidated(next);
      return true;
    });
  }

  async addElevenLabsAccount(
    input: AddElevenLabsAccountInput
  ): Promise<PublicElevenLabsAccount> {
    return this.withWriteLock(async () => {
      await this.ensureLoaded();
      const existing = this.cached.elevenlabsAccounts ?? [];
      if (existing.length >= MAX_ACCOUNTS_PER_SERVICE) {
        throw new Error(`Limite de ${MAX_ACCOUNTS_PER_SERVICE} contas ElevenLabs atingido.`);
      }
      const id = `el_${crypto.randomBytes(6).toString("hex")}`;
      const newAcc: SavedElevenLabsAccount = {
        id,
        label: input.label.trim(),
        apiKey: input.apiKey.trim(),
        ...(input.voiceId?.trim() ? { voiceId: input.voiceId.trim() } : {}),
        ...(input.secretVoiceId?.trim() ? { secretVoiceId: input.secretVoiceId.trim() } : {}),
        ...(input.renatoVoiceId?.trim() ? { renatoVoiceId: input.renatoVoiceId.trim() } : {}),
        ...(input.beatrizVoiceId?.trim() ? { beatrizVoiceId: input.beatrizVoiceId.trim() } : {}),
        ...(input.modelId?.trim() ? { modelId: input.modelId.trim() } : {}),
        createdAt: new Date().toISOString(),
      };
      const activate = input.activate !== false;
      const nextActiveId = activate ? id : this.cached.activeElevenLabsAccountId;
      await this.saveValidated({
        ...this.cached,
        elevenlabsAccounts: [...existing, newAcc],
        ...(nextActiveId ? { activeElevenLabsAccountId: nextActiveId } : {}),
      });
      return toPublicElevenLabsAccount(newAcc, nextActiveId);
    });
  }

  async activateElevenLabsAccount(accountId: string | null): Promise<void> {
    return this.withWriteLock(async () => {
      await this.ensureLoaded();
      if (accountId === null) {
        const next = { ...this.cached };
        delete next.activeElevenLabsAccountId;
        await this.saveValidated(next);
        return;
      }
      const found = this.cached.elevenlabsAccounts?.find((a) => a.id === accountId);
      if (!found) {
        throw new Error("Conta ElevenLabs não encontrada.");
      }
      await this.saveValidated({ ...this.cached, activeElevenLabsAccountId: found.id });
    });
  }

  async deleteElevenLabsAccount(accountId: string): Promise<boolean> {
    return this.withWriteLock(async () => {
      await this.ensureLoaded();
      const existing = this.cached.elevenlabsAccounts ?? [];
      const remaining = existing.filter((a) => a.id !== accountId);
      if (remaining.length === existing.length) return false;

      const next: PersistedIntegrationSettings = { ...this.cached };
      next.elevenlabsAccounts = remaining.length > 0 ? remaining : undefined;
      if (next.activeElevenLabsAccountId === accountId) {
        next.activeElevenLabsAccountId = remaining[0]?.id;
      }
      await this.saveValidated(next);
      return true;
    });
  }
}
