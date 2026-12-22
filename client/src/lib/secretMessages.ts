import type { SpeechMode } from "./speechService";

export type SecretMessageId = "falta" | "love";

export interface SecretMessageSpec {
  id: SecretMessageId;
  label: string;
  tooltip: string;
  text: string;
  mode: SpeechMode;
  tone: "mocking" | "affectionate";
}

export const SECRET_INSIDE_JOKE_TEXT = "Érre, ó, éle, á... falta!";
export const SECRET_AFFECTIONATE_TEXT = "Amo todos vocês!";

export const SECRET_MESSAGES: readonly SecretMessageSpec[] = [
  {
    id: "falta",
    label: "Falta",
    tooltip: 'Falar: "R - O - L - A... Falta!" (com voz de deboche)',
    text: SECRET_INSIDE_JOKE_TEXT,
    mode: "mocking",
    tone: "mocking",
  },
  {
    id: "love",
    label: "Amo vocês",
    tooltip: "Falar: Amo todos vocês! (com carinho)",
    text: SECRET_AFFECTIONATE_TEXT,
    mode: "affectionate",
    tone: "affectionate",
  },
] as const;

export function getSecretMessageById(id: SecretMessageId): SecretMessageSpec {
  return SECRET_MESSAGES.find((msg) => msg.id === id) ?? SECRET_MESSAGES[0];
}
