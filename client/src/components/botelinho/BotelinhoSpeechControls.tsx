import { Heart, Loader2, Megaphone, Sparkles, Square } from "lucide-react";
import type { SpeechPlaybackState } from "@/lib/speechService";
import { SECRET_MESSAGES, type SecretMessageId } from "@/lib/secretMessages";
import type { ActiveAvatarMessageId } from "@/hooks/use-speech-announcement";

export function CollapsedMascotBadge({
  avatarId,
  isClapping,
  messageSpeechState,
  onExpand,
}: {
  avatarId: string;
  isClapping: boolean;
  messageSpeechState: SpeechPlaybackState;
  onExpand: () => void;
}) {
  const isMessageBusy = messageSpeechState !== "idle";
  return (
    <div
      data-testid="botelinho-3d-widget"
      data-avatar={avatarId}
      data-clapping={isClapping ? "true" : "false"}
      data-speaking-message={messageSpeechState}
      className="fixed bottom-3 right-3 z-30 safe-bottom flex items-center gap-1.5"
    >
      <button
        type="button"
        onClick={onExpand}
        data-testid="button-expand-botelinho"
        aria-label="Mostrar mascote 3D"
        className={`clay-btn ${isMessageBusy || isClapping ? "clay-btn-coral" : "clay-btn-cream"} inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 min-h-[40px] text-xs font-black shadow-lg`}
      >
        {messageSpeechState === "loading" ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1e7880]" />
        ) : (
          <Sparkles className="w-3.5 h-3.5 text-[#d98c16]" />
        )}
        <span>{isMessageBusy ? "Falando..." : "Mascote 3D"}</span>
      </button>
    </div>
  );
}

export function ChristmasMessageButton({
  messageSpeechState,
  messageButtonTitle,
  onToggle,
}: {
  messageSpeechState: SpeechPlaybackState;
  messageButtonTitle: string;
  onToggle: () => void;
}) {
  const isMessageBusy = messageSpeechState !== "idle";
  const title =
    messageSpeechState === "speaking"
      ? "Parar mensagem de Natal"
      : messageSpeechState === "loading"
        ? "Preparando áudio da mensagem de Natal..."
        : messageButtonTitle;

  return (
    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={onToggle}
        data-testid="button-botelinho-christmas-message"
        aria-pressed={isMessageBusy}
        title={title}
        className={`clay-btn ${messageSpeechState === "speaking" ? "clay-btn-coral" : "clay-btn-cream"} inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-black tracking-tight shadow-md`}
      >
        {messageSpeechState === "loading" ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1e7880]" />
            <span>Preparando...</span>
          </>
        ) : messageSpeechState === "speaking" ? (
          <>
            <Square className="w-3 h-3 fill-current" />
            <span>Parar mensagem</span>
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5 text-[#d98c16]" />
            <span>Mensagem de Natal</span>
          </>
        )}
      </button>
    </div>
  );
}

export function SecretMessageButtons({
  activeMessageId,
  messageSpeechState,
  onToggleSecretMessage,
}: {
  activeMessageId: ActiveAvatarMessageId | null;
  messageSpeechState: SpeechPlaybackState;
  onToggleSecretMessage: (messageId: SecretMessageId) => void;
}) {
  const isMessageBusy = messageSpeechState !== "idle";
  return (
    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
      {SECRET_MESSAGES.map((msg) => {
        const isThisActive = activeMessageId === msg.id && isMessageBusy;
        const isThisLoading = isThisActive && messageSpeechState === "loading";
        const isThisSpeaking = isThisActive && messageSpeechState === "speaking";
        const btnStyle = isThisSpeaking || msg.tone === "mocking" ? "clay-btn-coral" : "clay-btn-cream";

        return (
          <button
            key={msg.id}
            type="button"
            onClick={() => onToggleSecretMessage(msg.id)}
            data-testid={`button-secret-message-${msg.id}`}
            aria-pressed={isThisActive}
            title={isThisSpeaking ? "Parar fala" : msg.tooltip}
            className={`clay-btn ${btnStyle} inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-black tracking-tight shadow-md`}
          >
            {isThisLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isThisSpeaking ? (
              <Square className="w-3 h-3 fill-current" />
            ) : msg.tone === "mocking" ? (
              <Megaphone className="w-3.5 h-3.5" />
            ) : (
              <Heart className="w-3.5 h-3.5 text-[#e45a67] fill-[#e45a67]" />
            )}
            <span>{isThisSpeaking ? "Parar" : msg.label}</span>
          </button>
        );
      })}
    </div>
  );
}
