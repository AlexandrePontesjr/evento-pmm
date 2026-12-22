import type { CheckinParticipantItem, ConfirmedTicketState } from "./checkinHelpers";

export interface SavedDeviceCheckin {
  numero: number;
  nome: string;
  setor?: string;
  cargo?: string;
  possuiAcompanhante?: boolean;
  nomeAcompanhante?: string;
  checkedInAt: string;
  savedAt: string;
}

const DEVICE_CHECKIN_PREFIX = "sorteio-checkin-device:";

function getDefaultStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function getStorageKey(slug: string): string {
  return `${DEVICE_CHECKIN_PREFIX}${slug}`;
}

export function getSavedDeviceCheckin(
  slug: string,
  storage: Storage | null = getDefaultStorage()
): SavedDeviceCheckin | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(getStorageKey(slug));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDeviceCheckin>;
    if (
      typeof parsed?.numero !== "number" ||
      !Number.isInteger(parsed.numero) ||
      parsed.numero <= 0 ||
      typeof parsed.nome !== "string" ||
      parsed.nome.trim().length === 0
    ) {
      return null;
    }
    return {
      numero: parsed.numero,
      nome: parsed.nome,
      setor: typeof parsed.setor === "string" ? parsed.setor : undefined,
      cargo: typeof parsed.cargo === "string" ? parsed.cargo : undefined,
      possuiAcompanhante: typeof parsed.possuiAcompanhante === "boolean" ? parsed.possuiAcompanhante : undefined,
      nomeAcompanhante: typeof parsed.nomeAcompanhante === "string" ? parsed.nomeAcompanhante : undefined,
      checkedInAt: typeof parsed.checkedInAt === "string" ? parsed.checkedInAt : new Date().toISOString(),
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveDeviceCheckin(
  slug: string,
  ticket: {
    numero: number;
    nome: string;
    setor?: string;
    cargo?: string;
    possuiAcompanhante?: boolean;
    nomeAcompanhante?: string;
    checkedInAt?: string;
  },
  storage: Storage | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    const payload: SavedDeviceCheckin = {
      numero: ticket.numero,
      nome: ticket.nome,
      ...(ticket.setor ? { setor: ticket.setor } : {}),
      ...(ticket.cargo ? { cargo: ticket.cargo } : {}),
      ...(ticket.possuiAcompanhante ? { possuiAcompanhante: true } : {}),
      ...(ticket.nomeAcompanhante ? { nomeAcompanhante: ticket.nomeAcompanhante } : {}),
      checkedInAt: ticket.checkedInAt ?? new Date().toISOString(),
      savedAt: new Date().toISOString(),
    };
    storage.setItem(getStorageKey(slug), JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearSavedDeviceCheckin(
  slug: string,
  storage: Storage | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(getStorageKey(slug));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Resolves a saved device check-in against the live campaign participant list.
 * Clears stale records if the participant was removed or had check-in reset.
 */
export function resolveSavedDeviceTicket(
  slug: string,
  participants: CheckinParticipantItem[],
  storage: Storage | null = getDefaultStorage()
): ConfirmedTicketState | null {
  const saved = getSavedDeviceCheckin(slug, storage);
  if (!saved) return null;

  const match = participants.find((p) => p.numero === saved.numero);
  if (!match || !match.checkedIn) {
    clearSavedDeviceCheckin(slug, storage);
    return null;
  }

  return {
    numero: match.numero,
    nome: match.nome,
    possuiAcompanhante: match.possuiAcompanhante,
    nomeAcompanhante: match.nomeAcompanhante,
    alreadyCheckedIn: true,
    checkedInAt: match.checkedInAt ?? saved.checkedInAt,
    fromSavedDevice: true,
  };
}
