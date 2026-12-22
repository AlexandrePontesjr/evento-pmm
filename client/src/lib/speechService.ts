import { withBase } from "./basePath";

export type SpeechMode = "festive" | "message" | "angry" | "affectionate" | "mocking";
export type SpeechVoiceSlot = "default" | "secret" | "renato" | "beatriz";
export type SpeechPlaybackState = "idle" | "loading" | "speaking";

export interface SpeechAnnouncementOptions {
  volume?: number;
  voice?: SpeechVoiceSlot;
  customVoiceId?: string;
  pronunciationGlossary?: Record<string, string>;
  scriptOverride?: string;
  modeOverride?: SpeechMode;
  onStateChange?: (state: SpeechPlaybackState) => void;
}

export interface SpeakMessageOptions {
  mode?: SpeechMode;
  voice?: SpeechVoiceSlot;
  customVoiceId?: string;
  pronunciationGlossary?: Record<string, string>;
  volume?: number;
  onStateChange?: (state: SpeechPlaybackState) => void;
}

export interface SynthesizedAudio {
  buffer: ArrayBuffer;
  mimeType: "audio/mpeg" | "audio/wav";
  source: "elevenlabs" | "piper";
}

export interface RequestAnnouncementDeps {
  mode?: SpeechMode;
  voice?: SpeechVoiceSlot;
  customVoiceId?: string;
  pronunciationGlossary?: Record<string, string>;
  fetchImpl?: typeof fetch;
  fallbackSynthesize?: (text: string) => Promise<ArrayBuffer | null>;
  signal?: AbortSignal;
}

type WorkerOutboundMessage =
  | { type: "ready" }
  | { type: "audio"; id: number; wavBuffer: ArrayBuffer }
  | { type: "error"; id?: number; message: string };

interface PreparedAnnouncement {
  winnerName: string;
  voice: SpeechVoiceSlot;
  generation: number;
  promise: Promise<SynthesizedAudio | null>;
}

interface ExtendedAudioElement extends HTMLAudioElement {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
}

const VOICE_STORAGE_KEY = "sorteio-pmm-voice-enabled";
const TTS_ANNOUNCE_ENDPOINT = withBase("/api/tts/announce");
// Used only for the local Piper fallback to keep its deeper male announcer tone.
const PIPER_PLAYBACK_RATE = 1.24;

const FESTIVE_PHRASES: ReadonlyArray<(name: string) => string> = [
  (name) => `Ebaaa! Parabéns, ${name}! Você ganhou!`,
  (name) => `Uhuuu! Que alegria! O grande sorteado foi ${name}! Parabéns!`,
  (name) => `Aêêê! Muitos parabéns, ${name}! Que momento incrível!`,
  (name) => `Que maravilha! A sorte brilhou para você, ${name}! Parabéns!`,
  (name) => `Olha só que felicidade! Parabéns, ${name}, você foi o sorteado!`,
];

const ANGRY_FESTIVE_PHRASES: ReadonlyArray<(name: string) => string> = [
  (name) => `FINALMENTE!! PARABÉNS, ${name}!! GANHOU!! BORA COMEMORAR LOGO!!`,
  (name) => `OLHA AÍ!! ${name} GANHOU!! PARABÉNS, TÁ BOM?! PALMAS AÍ GENTE!!`,
  (name) => `ATÉ QUE ENFIM!! O GRANDE SORTEADO FOI ${name}!! PARABÉNS!!`,
  (name) => `ACORDA PESSOAL!! A SORTE BRILHOU PRA VOCÊ, ${name}!! PARABÉNS!!`,
  (name) => `QUE DEMORA!! PARABÉNS, ${name}, VOCÊ FOI O SORTEADO!! AGORA VAI!!`,
];

let lastPhraseIndex = -1;
let lastAngryPhraseIndex = -1;
let activeGeneration = 0;
let nextRequestId = 1;
let worker: Worker | null = null;
const pendingRequests = new Map<number, (wavBuffer: ArrayBuffer | null) => void>();
const messageAudioCache = new Map<string, SynthesizedAudio>();
let preparedAnnouncement: PreparedAnnouncement | null = null;
let activeAbortController: AbortController | null = null;
let activeMessageStateListener: ((state: SpeechPlaybackState) => void) | null = null;
let activeAnnouncementStateListener: ((state: SpeechPlaybackState) => void) | null = null;

let directAudio: ExtendedAudioElement | null = null;
let piperAudio: ExtendedAudioElement | null = null;
let piperAudioContext: AudioContext | null = null;
let piperGraphConnected = false;
let activeObjectUrl: string | null = null;

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

function revokeActiveUrl(): void {
  if (!activeObjectUrl) return;
  try {
    URL.revokeObjectURL(activeObjectUrl);
  } catch {
    // Ignore URL cleanup errors
  }
  activeObjectUrl = null;
}

function resetAudioElement(el: ExtendedAudioElement | null): void {
  if (!el) return;
  el.onended = null;
  el.onerror = null;
  try {
    el.pause();
    el.currentTime = 0;
    el.removeAttribute("src");
    el.load();
  } catch {
    // Ignore media cleanup errors
  }
}

function stopAudioPlayback(): void {
  resetAudioElement(directAudio);
  resetAudioElement(piperAudio);
  revokeActiveUrl();
}

function ensureDirectAudioPlayer(): ExtendedAudioElement | null {
  if (!isSpeechSupported()) return null;
  if (!directAudio) {
    directAudio = new Audio() as ExtendedAudioElement;
    directAudio.preload = "auto";
  }
  return directAudio;
}

function ensurePiperAudioPlayer(): ExtendedAudioElement | null {
  if (!isSpeechSupported()) return null;

  if (!piperAudio) {
    piperAudio = new Audio() as ExtendedAudioElement;
    piperAudio.preload = "auto";
  }

  if (!piperGraphConnected && typeof window !== "undefined") {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(piperAudio);

        const lowShelf = ctx.createBiquadFilter();
        lowShelf.type = "lowshelf";
        lowShelf.frequency.value = 150;
        lowShelf.gain.value = 5;

        const presence = ctx.createBiquadFilter();
        presence.type = "peaking";
        presence.frequency.value = 2800;
        presence.Q.value = 1.0;
        presence.gain.value = 2.5;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.knee.value = 12;
        compressor.ratio.value = 3;
        compressor.attack.value = 0.005;
        compressor.release.value = 0.15;

        source.connect(lowShelf);
        lowShelf.connect(presence);
        presence.connect(compressor);
        compressor.connect(ctx.destination);

        piperAudioContext = ctx;
        piperGraphConnected = true;
      }
    } catch {
      // Fall back to direct HTMLAudioElement output if Web Audio is unavailable
    }
  }

  if (piperAudioContext && piperAudioContext.state === "suspended") {
    void piperAudioContext.resume().catch(() => {});
  }

  return piperAudio;
}

function isWorkerSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.Worker === "function" &&
    typeof WebAssembly === "object"
  );
}

function resetWorker(): void {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  pendingRequests.forEach((resolve) => resolve(null));
  pendingRequests.clear();
}

function getSpeechWorker(): Worker | null {
  if (!isWorkerSupported()) return null;

  if (!worker) {
    try {
      const instance = new Worker(new URL("./speechWorker.ts", import.meta.url), {
        type: "module",
      });

      instance.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
        const message = event.data;

        if (message.type === "audio") {
          const resolve = pendingRequests.get(message.id);
          if (resolve) {
            pendingRequests.delete(message.id);
            resolve(message.wavBuffer);
          }
          return;
        }

        if (message.type === "error" && message.id !== undefined) {
          const resolve = pendingRequests.get(message.id);
          if (resolve) {
            pendingRequests.delete(message.id);
            resolve(null);
          }
        }
      };

      instance.onerror = () => {
        resetWorker();
      };

      worker = instance;
    } catch {
      return null;
    }
  }

  return worker;
}

function synthesizeInWorker(text: string): Promise<ArrayBuffer | null> {
  const speechWorker = getSpeechWorker();
  if (!speechWorker) {
    return Promise.resolve(null);
  }

  const id = nextRequestId++;
  return new Promise<ArrayBuffer | null>((resolve) => {
    pendingRequests.set(id, resolve);
    speechWorker.postMessage({ type: "synthesize", id, text });
  });
}

function enablePitchPreservation(audio: ExtendedAudioElement): void {
  if ("preservesPitch" in audio) audio.preservesPitch = true;
  if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = true;
  if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
}

/**
 * Requests Portuguese TTS audio from the server's ElevenLabs proxy, falling back
 * to the local Piper Web Worker if ElevenLabs is unconfigured or unavailable.
 */
export async function requestAnnouncementAudio(
  text: string,
  deps: RequestAnnouncementDeps = {}
): Promise<SynthesizedAudio | null> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const fallbackSynthesize = deps.fallbackSynthesize ?? synthesizeInWorker;
  const {
    signal,
    mode = "festive",
    voice = "default",
    customVoiceId,
    pronunciationGlossary,
  } = deps;

  try {
    const body: Record<string, unknown> = { text, mode, voice };
    if (customVoiceId) body.customVoiceId = customVoiceId;
    if (pronunciationGlossary && Object.keys(pronunciationGlossary).length > 0) {
      body.pronunciationGlossary = pronunciationGlossary;
    }
    const response = await fetchImpl(TTS_ANNOUNCE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });

    if (response.ok) {
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > 0) {
        return { buffer, mimeType: "audio/mpeg", source: "elevenlabs" };
      }
    }
  } catch {
    if (signal?.aborted) return null;
  }

  if (signal?.aborted) return null;

  const wavBuffer = await fallbackSynthesize(text);
  if (!wavBuffer || wavBuffer.byteLength === 0 || signal?.aborted) {
    return null;
  }

  return { buffer: wavBuffer, mimeType: "audio/wav", source: "piper" };
}

/**
 * Returns whether the browser supports audio playback for announcements.
 */
export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && typeof window.Audio === "function";
}

/**
 * Pre-warms the local Piper fallback worker in the background so failover is instant.
 */
export function initSpeechEngine(): void {
  const speechWorker = getSpeechWorker();
  if (!speechWorker) return;
  speechWorker.postMessage({ type: "init" });
}

/**
 * Returns the ElevenLabs speech mode used when announcing a winner for each voice.
 */
export function getWinnerAnnouncementMode(voice: SpeechVoiceSlot = "default"): SpeechMode {
  return voice === "secret" ? "angry" : "festive";
}

/**
 * Picks a short, lively Portuguese announcement phrase without repeating the previous one.
 * Uses fiery/angry celebratory lines for the secret avatar.
 */
export function pickFestiveAnnouncement(
  winnerName: string,
  voice: SpeechVoiceSlot = "default"
): string {
  const cleanName = normalizeName(winnerName);
  const phrases = voice === "secret" ? ANGRY_FESTIVE_PHRASES : FESTIVE_PHRASES;
  const previousIndex = voice === "secret" ? lastAngryPhraseIndex : lastPhraseIndex;
  let index = Math.floor(Math.random() * phrases.length);

  if (phrases.length > 1 && index === previousIndex) {
    index = (index + 1) % phrases.length;
  }

  if (voice === "secret") {
    lastAngryPhraseIndex = index;
  } else {
    lastPhraseIndex = index;
  }
  return phrases[index](cleanName);
}

function clearMessageStateListener(): void {
  if (!activeMessageStateListener) return;
  const listener = activeMessageStateListener;
  activeMessageStateListener = null;
  listener("idle");
}

function clearAnnouncementStateListener(): void {
  if (!activeAnnouncementStateListener) return;
  const listener = activeAnnouncementStateListener;
  activeAnnouncementStateListener = null;
  listener("idle");
}

/**
 * Immediately stops active audio and aborts any pending or prepared synthesis.
 */
export function cancelSpeech(): void {
  activeGeneration += 1;
  preparedAnnouncement = null;
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  stopAudioPlayback();
  clearMessageStateListener();
  clearAnnouncementStateListener();
}

async function playSynthesizedAudio(
  synthesized: SynthesizedAudio,
  generation: number,
  volume: number,
  onFinished?: () => void
): Promise<boolean> {
  const audio =
    synthesized.source === "elevenlabs"
      ? ensureDirectAudioPlayer()
      : ensurePiperAudioPlayer();
  if (!audio || generation !== activeGeneration) {
    return false;
  }

  stopAudioPlayback();

  const objectUrl = URL.createObjectURL(
    new Blob([synthesized.buffer], { type: synthesized.mimeType })
  );
  activeObjectUrl = objectUrl;

  audio.src = objectUrl;
  audio.volume = volume;
  enablePitchPreservation(audio);
  audio.playbackRate = synthesized.source === "piper" ? PIPER_PLAYBACK_RATE : 1.0;

  const handleDone = () => {
    if (activeObjectUrl === objectUrl) revokeActiveUrl();
    onFinished?.();
  };
  audio.onended = handleDone;
  audio.onerror = handleDone;

  if (
    synthesized.source === "piper" &&
    piperAudioContext &&
    piperAudioContext.state === "suspended"
  ) {
    await piperAudioContext.resume().catch(() => {});
  }

  await audio.play();
  return true;
}

export function clearMessageAudioCache(): void {
  messageAudioCache.clear();
}

/**
 * Speaks a full custom message (such as the Christmas greeting) with in-memory caching
 * so replays are instant and avoid duplicate ElevenLabs API requests.
 */
export async function speakCustomMessage(
  text: string,
  options: SpeakMessageOptions = {}
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed || !isSpeechSupported()) return false;

  const mode: SpeechMode = options.mode ?? "message";
  const voice: SpeechVoiceSlot = options.voice ?? "default";
  const cacheKey = `${voice}:${options.customVoiceId ?? ""}:${mode}:${trimmed}`;

  cancelSpeech();
  const generation = activeGeneration;
  activeMessageStateListener = options.onStateChange ?? null;

  try {
    let synthesized = messageAudioCache.get(cacheKey) ?? null;

    if (!synthesized) {
      activeMessageStateListener?.("loading");
      const controller = new AbortController();
      activeAbortController = controller;
      synthesized = await requestAnnouncementAudio(trimmed, {
        mode,
        voice,
        customVoiceId: options.customVoiceId,
        pronunciationGlossary: options.pronunciationGlossary,
        signal: controller.signal,
      });

      if (synthesized && synthesized.buffer.byteLength > 0) {
        messageAudioCache.set(cacheKey, synthesized);
      }
    }

    if (!synthesized || synthesized.buffer.byteLength === 0 || generation !== activeGeneration) {
      if (generation === activeGeneration) clearMessageStateListener();
      return false;
    }

    activeMessageStateListener?.("speaking");
    const started = await playSynthesizedAudio(
      synthesized,
      generation,
      options.volume ?? 1,
      () => {
        if (generation === activeGeneration) clearMessageStateListener();
      }
    );

    if (!started && generation === activeGeneration) {
      clearMessageStateListener();
    }
    return started;
  } catch {
    if (generation === activeGeneration) {
      stopAudioPlayback();
      clearMessageStateListener();
    }
    return false;
  }
}

/**
 * Pre-fetches the winner's ElevenLabs announcement as soon as the draw begins,
 * ensuring zero perceived latency when the winner is revealed.
 */
export function prepareWinnerAnnouncement(
  winnerName: string,
  options: {
    voice?: SpeechVoiceSlot;
    customVoiceId?: string;
    pronunciationGlossary?: Record<string, string>;
    scriptOverride?: string;
    modeOverride?: SpeechMode;
    scriptPromise?: Promise<{ script: string; suggestedSpeechMode?: SpeechMode } | null>;
  } = {}
): Promise<boolean> {
  const cleanName = normalizeName(winnerName);
  if (!cleanName || !isSpeechSupported()) return Promise.resolve(false);

  const voice: SpeechVoiceSlot = options.voice ?? "default";

  cancelSpeech();
  ensureDirectAudioPlayer();

  const generation = activeGeneration;
  const controller = new AbortController();
  activeAbortController = controller;
  const fallbackPhrase = options.scriptOverride?.trim() || pickFestiveAnnouncement(cleanName, voice);
  const fallbackMode = options.modeOverride ?? getWinnerAnnouncementMode(voice);

  const audioPromise = (async () => {
    let phrase = fallbackPhrase;
    let mode = fallbackMode;
    if (options.scriptPromise) {
      try {
        const dynamic = await options.scriptPromise;
        if (dynamic?.script?.trim()) {
          phrase = dynamic.script.trim();
          if (dynamic.suggestedSpeechMode) {
            mode = dynamic.suggestedSpeechMode;
          }
        }
      } catch {
        // Fallback to local phrase
      }
    }
    if (controller.signal.aborted) return null;
    return requestAnnouncementAudio(phrase, {
      mode,
      voice,
      customVoiceId: options.customVoiceId,
      pronunciationGlossary: options.pronunciationGlossary,
      signal: controller.signal,
    });
  })();

  preparedAnnouncement = {
    winnerName: cleanName,
    voice,
    generation,
    promise: audioPromise,
  };

  return audioPromise
    .then((res) => Boolean(res && res.buffer.byteLength > 0))
    .catch(() => false);
}

/**
 * Plays the winner's announcement using pre-fetched ElevenLabs pt-BR audio
 * (or falls back automatically to the local Piper neural voice).
 */
export async function announceWinner(
  winnerName: string,
  options: SpeechAnnouncementOptions = {}
): Promise<boolean> {
  const cleanName = normalizeName(winnerName);
  if (!cleanName || !isSpeechSupported()) return false;

  const voice: SpeechVoiceSlot = options.voice ?? "default";

  let generation: number;
  let audioPromise: Promise<SynthesizedAudio | null>;

  if (
    preparedAnnouncement &&
    preparedAnnouncement.winnerName === cleanName &&
    preparedAnnouncement.voice === voice &&
    preparedAnnouncement.generation === activeGeneration
  ) {
    generation = preparedAnnouncement.generation;
    audioPromise = preparedAnnouncement.promise;
    preparedAnnouncement = null;
  } else {
    cancelSpeech();
    generation = activeGeneration;
    const controller = new AbortController();
    activeAbortController = controller;
    audioPromise = requestAnnouncementAudio(
      options.scriptOverride?.trim() || pickFestiveAnnouncement(cleanName, voice),
      {
        mode: options.modeOverride ?? getWinnerAnnouncementMode(voice),
        voice,
        customVoiceId: options.customVoiceId,
        pronunciationGlossary: options.pronunciationGlossary,
        signal: controller.signal,
      }
    );
  }

  clearAnnouncementStateListener();
  activeAnnouncementStateListener = options.onStateChange ?? null;

  try {
    const synthesized = await audioPromise;
    if (!synthesized || synthesized.buffer.byteLength === 0 || generation !== activeGeneration) {
      if (generation === activeGeneration) clearAnnouncementStateListener();
      return false;
    }

    activeAnnouncementStateListener?.("speaking");
    const started = await playSynthesizedAudio(
      synthesized,
      generation,
      options.volume ?? 1,
      () => {
        if (generation === activeGeneration) clearAnnouncementStateListener();
      }
    );
    if (!started && generation === activeGeneration) {
      clearAnnouncementStateListener();
    }
    return started;
  } catch {
    if (generation === activeGeneration) {
      stopAudioPlayback();
      clearAnnouncementStateListener();
    }
    return false;
  }
}

/**
 * Reads the persisted voice announcement preference from localStorage.
 */
export function loadVoicePreference(): boolean {
  try {
    const stored = window.localStorage.getItem(VOICE_STORAGE_KEY);
    return stored === null ? true : stored !== "false";
  } catch {
    return true;
  }
}

/**
 * Saves the voice announcement preference to localStorage.
 */
export function saveVoicePreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(VOICE_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}
