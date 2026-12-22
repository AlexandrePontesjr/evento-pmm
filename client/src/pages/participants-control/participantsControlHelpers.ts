import type { CampaignParticipant } from "@shared/campaignSchema";
import { normalizeText, type StatusFilter } from "../checkin/checkinHelpers";

export interface ParticipantStats {
  total: number;
  checkedIn: number;
  pending: number;
  percent: number;
}

export interface ControlFilterOptions {
  query: string;
  statusFilter: StatusFilter;
  sectorFilter: string;
}

export const CONTROL_PAGE_SIZE = 60;

/** Compute total, checked-in, pending counts, and rounded check-in percentage. */
export function computeParticipantStats(participants: CampaignParticipant[]): ParticipantStats {
  const total = participants.length;
  const checkedIn = participants.reduce((acc, p) => acc + (p.checkedIn ? 1 : 0), 0);
  const pending = total - checkedIn;
  const percent = total > 0 ? Math.round((checkedIn / total) * 100) : 0;
  return { total, checkedIn, pending, percent };
}

/** Return sorted unique non-empty sector names present in the participant list. */
export function extractDistinctSectors(participants: CampaignParticipant[]): string[] {
  const seen = new Map<string, string>();
  for (const p of participants) {
    const trimmed = p.setor?.trim();
    if (!trimmed) continue;
    const key = normalizeText(trimmed);
    if (!seen.has(key)) seen.set(key, trimmed);
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function matchesSearchQuery(p: CampaignParticipant, q: string): boolean {
  if (!q) return true;
  if (String(p.numero) === q || `#${p.numero}` === q) return true;
  const haystack = normalizeText([p.nome, p.setor ?? "", p.cargo ?? ""].join(" "));
  return q.split(" ").every((token) => haystack.includes(token));
}

function compareControlOrder(
  a: CampaignParticipant,
  b: CampaignParticipant,
  statusFilter: StatusFilter
): number {
  if (statusFilter === "confirmed") {
    const timeA = a.checkedInAt ? Date.parse(a.checkedInAt) : 0;
    const timeB = b.checkedInAt ? Date.parse(b.checkedInAt) : 0;
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeB - timeA;
    }
    return a.numero - b.numero;
  }
  return a.numero - b.numero;
}

/** Filter participants by status, sector, and normalized search, then apply control ordering. */
export function filterAndSortControlParticipants(
  participants: CampaignParticipant[],
  options: ControlFilterOptions
): CampaignParticipant[] {
  const q = normalizeText(options.query);
  const sectorKey = options.sectorFilter === "all" ? "" : normalizeText(options.sectorFilter);
  const filtered = participants.filter((p) => {
    if (options.statusFilter === "pending" && p.checkedIn) return false;
    if (options.statusFilter === "confirmed" && !p.checkedIn) return false;
    if (sectorKey && normalizeText(p.setor ?? "") !== sectorKey) return false;
    return matchesSearchQuery(p, q);
  });
  return filtered.sort((a, b) => compareControlOrder(a, b, options.statusFilter));
}
