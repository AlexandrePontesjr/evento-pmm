import type { ThemePack } from "@shared/campaignSchema";

export interface CheckinParticipantItem {
  numero: number;
  nome: string;
  setor?: string;
  cargo?: string;
  possuiAcompanhante?: boolean;
  nomeAcompanhante?: string;
  checkedIn: boolean;
  checkedInAt?: string;
}

export interface CheckinInfoState {
  slug: string;
  name: string;
  checkinMode: "disabled" | "pre_registered" | "open_registration";
  uiStyle?: ThemePack["stage"]["uiStyle"];
  branding: ThemePack["branding"];
  palette: ThemePack["palette"];
  participantCount: number;
  checkedInCount: number;
  participants: CheckinParticipantItem[];
}

export interface ConfirmedTicketState {
  numero: number;
  nome: string;
  setor?: string;
  cargo?: string;
  possuiAcompanhante?: boolean;
  nomeAcompanhante?: string;
  alreadyCheckedIn: boolean;
  isNew?: boolean;
  checkedInAt?: string;
  fromSavedDevice?: boolean;
}

export type StatusFilter = "all" | "pending" | "confirmed";
export type MobileTab = "list" | "add";

export const CHECKIN_MIN_SEARCH_CHARS = 2;
export const CHECKIN_MAX_VISIBLE_RESULTS = 5;

/** Normalize text by stripping diacritics, lowercasing, and collapsing whitespace. */
export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Order pending participants first, then confirmed participants chronologically by check-in time. */
export function sortCheckinParticipants(list: CheckinParticipantItem[]): CheckinParticipantItem[] {
  return list.slice().sort((a, b) => {
    if (a.checkedIn !== b.checkedIn) return a.checkedIn ? 1 : -1;
    if (a.checkedIn && b.checkedIn) {
      const timeA = a.checkedInAt ? Date.parse(a.checkedInAt) : 0;
      const timeB = b.checkedInAt ? Date.parse(b.checkedInAt) : 0;
      if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) return timeA - timeB;
    }
    return 0;
  });
}

/** Filter participant list by check-in status and search query, then apply stable sort order. */
export function filterAndSortCheckinParticipants(
  participants: CheckinParticipantItem[],
  search: string,
  statusFilter: StatusFilter
): CheckinParticipantItem[] {
  const q = normalizeText(search);
  const filtered = participants.filter((p) => {
    if (statusFilter === "pending" && p.checkedIn) return false;
    if (statusFilter === "confirmed" && !p.checkedIn) return false;
    if (!q) return true;
    return (
      normalizeText(p.nome).includes(q) ||
      normalizeText(p.setor ?? "").includes(q) ||
      normalizeText(p.cargo ?? "").includes(q) ||
      String(p.numero) === q ||
      `#${p.numero}` === q
    );
  });
  return sortCheckinParticipants(filtered);
}

/** Find up to 3 potential duplicate participant records when typing a name with >= 3 chars. */
export function findCheckinDuplicateSuggestions(
  participants: CheckinParticipantItem[],
  openNome: string
): CheckinParticipantItem[] {
  const q = normalizeText(openNome);
  if (q.length < 3) return [];
  return participants.filter((p) => normalizeText(p.nome).includes(q)).slice(0, 3);
}

function scoreNameMatch(normalizedName: string, q: string, tokens: string[]): number {
  if (normalizedName.startsWith(q)) return 0;
  const words = normalizedName.split(" ");
  if (tokens.every((token) => words.some((word) => word.startsWith(token)))) return 1;
  return 2;
}

/** Search participants strictly by name when normalized query has at least minChars characters. */
export function searchCheckinByName(
  participants: CheckinParticipantItem[],
  search: string,
  minChars = CHECKIN_MIN_SEARCH_CHARS
): CheckinParticipantItem[] {
  const q = normalizeText(search);
  if (q.length < minChars) return [];
  const tokens = q.split(" ").filter(Boolean);
  const matches = participants.filter((p) => {
    const name = normalizeText(p.nome);
    return tokens.every((token) => name.includes(token));
  });

  return matches.sort((a, b) => {
    if (a.checkedIn !== b.checkedIn) return a.checkedIn ? 1 : -1;
    const scoreDiff =
      scoreNameMatch(normalizeText(a.nome), q, tokens) -
      scoreNameMatch(normalizeText(b.nome), q, tokens);
    if (scoreDiff !== 0) return scoreDiff;
    if (a.checkedIn && b.checkedIn) {
      const timeA = a.checkedInAt ? Date.parse(a.checkedInAt) : 0;
      const timeB = b.checkedInAt ? Date.parse(b.checkedInAt) : 0;
      if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) return timeA - timeB;
    }
    return a.nome.localeCompare(b.nome, "pt-BR");
  });
}

/** Format companion/guest label for public check-in cards, or null when absent. */
export function formatCheckinCompanionLabel(person: {
  possuiAcompanhante?: boolean;
  nomeAcompanhante?: string;
}): string | null {
  if (!person.possuiAcompanhante) return null;
  const guestName = person.nomeAcompanhante?.trim();
  return guestName ? `Convidado: ${guestName}` : "Com convidado";
}

/** Format an ISO timestamp or HH:MM string as HH:MM in local time. */
export function formatCheckinTime(value?: string): string {
  if (value && /^\d{2}:\d{2}$/.test(value.trim())) return value.trim();
  const parsed = value ? new Date(value) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
