import { useCallback, useEffect, useState } from "react";
import { CHRISTMAS_MESSAGE_TEXT } from "@/lib/christmasMessage";
import { getSecretMessageById, type SecretMessageId } from "@/lib/secretMessages";
import {
  announceWinner as speakWinner,
  cancelSpeech,
  initSpeechEngine,
  isSpeechSupported,
  loadVoicePreference,
  prepareWinnerAnnouncement,
  saveVoicePreference,
  speakCustomMessage,
  type SpeechMode,
  type SpeechPlaybackState,
  type SpeechVoiceSlot,
} from "@/lib/speechService";

export interface UseSpeechAnnouncementOptions {
  voice?: SpeechVoiceSlot;
  customVoiceId?: string;
  pronunciationGlossary?: Record<string, string>;
  openingMessage?: string;
}

export type ActiveAvatarMessageId = "christmas" | SecretMessageId | "campaign_custom";

export function useSpeechAnnouncement(options: UseSpeechAnnouncementOptions = {}) {
  const voice: SpeechVoiceSlot = options.voice ?? "default";
  const customVoiceId = options.customVoiceId;
  const pronunciationGlossary = options.pronunciationGlossary;
  const openingMessage = options.openingMessage;

  const [isVoiceEnabled, setIsVoiceEnabled] = useState<boolean>(() => loadVoicePreference());
  const [messageSpeechState, setMessageSpeechState] = useState<SpeechPlaybackState>("idle");
  const [activeMessageId, setActiveMessageId] = useState<ActiveAvatarMessageId | null>(null);
  const [winnerSpeechState, setWinnerSpeechState] = useState<SpeechPlaybackState>("idle");
  const speechSupported = isSpeechSupported();

  useEffect(() => {
    saveVoicePreference(isVoiceEnabled);
  }, [isVoiceEnabled]);

  useEffect(() => {
    if (isVoiceEnabled) {
      initSpeechEngine();
    }
  }, [isVoiceEnabled]);

  useEffect(() => {
    return () => {
      cancelSpeech();
    };
  }, []);

  const toggleVoice = useCallback(() => {
    setIsVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        cancelSpeech();
      }
      return next;
    });
  }, []);

  const setVoiceEnabled = useCallback((enabled: boolean) => {
    setIsVoiceEnabled(enabled);
    if (!enabled) {
      cancelSpeech();
    }
  }, []);

  const prepareAnnouncement = useCallback(
    (
      winnerName: string,
      voiceOverride?: SpeechVoiceSlot,
      extra?: {
        customVoiceIdOverride?: string;
        scriptOverride?: string;
        modeOverride?: SpeechMode;
        scriptPromise?: Promise<{ script: string; suggestedSpeechMode?: SpeechMode } | null>;
      }
    ): Promise<boolean> => {
      if (!isVoiceEnabled || !speechSupported) return Promise.resolve(true);
      return prepareWinnerAnnouncement(winnerName, {
        voice: voiceOverride ?? voice,
        customVoiceId: extra?.customVoiceIdOverride ?? customVoiceId,
        pronunciationGlossary,
        scriptOverride: extra?.scriptOverride,
        modeOverride: extra?.modeOverride,
        scriptPromise: extra?.scriptPromise,
      });
    },
    [isVoiceEnabled, speechSupported, voice, customVoiceId, pronunciationGlossary]
  );

  const announceWinner = useCallback(
    (
      winnerName: string,
      extra?: { scriptOverride?: string; modeOverride?: SpeechMode }
    ): void => {
      if (!isVoiceEnabled) return;
      void speakWinner(winnerName, {
        voice,
        customVoiceId,
        pronunciationGlossary,
        scriptOverride: extra?.scriptOverride,
        modeOverride: extra?.modeOverride,
        onStateChange: setWinnerSpeechState,
      });
    },
    [isVoiceEnabled, voice, customVoiceId, pronunciationGlossary]
  );

  const handleMessageStateChange = useCallback(
    (id: ActiveAvatarMessageId) => (state: SpeechPlaybackState) => {
      setMessageSpeechState(state);
      setActiveMessageId(state === "idle" ? null : id);
    },
    []
  );

  const toggleChristmasMessage = useCallback(() => {
    if (!speechSupported) return;
    if (activeMessageId === "christmas" && messageSpeechState !== "idle") {
      cancelSpeech();
      return;
    }
    void speakCustomMessage(openingMessage?.trim() || CHRISTMAS_MESSAGE_TEXT, {
      mode: "message",
      voice,
      customVoiceId,
      pronunciationGlossary,
      onStateChange: handleMessageStateChange("christmas"),
    });
  }, [
    activeMessageId,
    handleMessageStateChange,
    messageSpeechState,
    speechSupported,
    voice,
    customVoiceId,
    pronunciationGlossary,
    openingMessage,
  ]);

  const speakText = useCallback(
    (text: string, mode: SpeechMode = "message") => {
      if (!speechSupported || !text.trim()) return;
      void speakCustomMessage(text, {
        mode,
        voice,
        customVoiceId,
        pronunciationGlossary,
        onStateChange: handleMessageStateChange("campaign_custom"),
      });
    },
    [speechSupported, voice, customVoiceId, pronunciationGlossary, handleMessageStateChange]
  );

  const toggleSecretMessage = useCallback(
    (messageId: SecretMessageId) => {
      if (!speechSupported) return;
      if (activeMessageId === messageId && messageSpeechState !== "idle") {
        cancelSpeech();
        return;
      }
      const spec = getSecretMessageById(messageId);
      void speakCustomMessage(spec.text, {
        mode: spec.mode,
        voice: "secret",
        pronunciationGlossary,
        onStateChange: handleMessageStateChange(messageId),
      });
    },
    [
      activeMessageId,
      handleMessageStateChange,
      messageSpeechState,
      speechSupported,
      pronunciationGlossary,
    ]
  );

  const cancelAnnouncement = useCallback(() => {
    cancelSpeech();
  }, []);

  const isSpeaking = messageSpeechState === "speaking" || winnerSpeechState === "speaking";
  const isAudioBusy = messageSpeechState !== "idle" || winnerSpeechState !== "idle";

  return {
    isVoiceEnabled,
    isSpeechSupported: speechSupported,
    messageSpeechState,
    activeMessageId,
    isSpeaking,
    isAudioBusy,
    toggleVoice,
    setVoiceEnabled,
    toggleChristmasMessage,
    toggleSecretMessage,
    speakText,
    prepareAnnouncement,
    announceWinner,
    cancelAnnouncement,
  };
}
