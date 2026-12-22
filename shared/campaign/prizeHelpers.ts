import { z } from "zod";
import { HexColorSchema } from "./themeSchema";

export const PrizeTierSchema = z.enum(["standard", "special", "master"]);
export type PrizeTier = z.infer<typeof PrizeTierSchema>;

export const PRIZE_GROUP_DEFAULT_COLORS = [
  "#1e7880",
  "#f6a429",
  "#e45a67",
  "#7c3aed",
  "#2563eb",
  "#059669",
  "#db2777",
  "#ea580c",
] as const;

export const PrizeGroupSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  order: z.number().int().min(0),
  color: HexColorSchema.optional(),
  defaultTier: PrizeTierSchema.default("standard"),
});
export type PrizeGroup = z.infer<typeof PrizeGroupSchema>;

export const PrizeEligibilityFilterSchema = z.object({
  sector: z.string().trim().max(80).optional(),
  requireCheckin: z.boolean().optional(),
});
export type PrizeEligibilityFilter = z.infer<typeof PrizeEligibilityFilterSchema>;

export const PrizeSchema = z.object({
  id: z.string().trim().min(1).max(64),
  order: z.number().int().min(0),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(260).optional(),
  tier: PrizeTierSchema.default("standard"),
  groupId: z.string().trim().max(64).optional(),
  quantity: z.number().int().min(1).max(500).default(1),
  sponsorName: z.string().trim().max(100).optional(),
  sponsorLogoUrl: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().max(500).optional(),
  eligibilityFilter: PrizeEligibilityFilterSchema.optional(),
});
export type Prize = z.infer<typeof PrizeSchema>;

export interface ParsedPrizeDraft {
  title: string;
  quantity: number;
  groupName?: string;
  tier?: PrizeTier;
  sponsorName?: string;
  sector?: string;
}

export const PRIZE_IMPORT_EXAMPLE = [
  "Kit Café Especial; 3; Brindes; Padaria Central",
  "Garrafa Térmica; 2; Brindes",
  "3x Caneca Personalizada",
  "Airfryer 5L; 1; Eletrodomésticos; Loja Parceira",
  "Vale Jantar; 2; Especiais; Restaurante Sol; SEMAD",
  "Smart TV 55\"; 1; Grande Prêmio",
].join("\n");

/**
 * Returns how many confirmed draws have already been allocated to a prize.
 */
export function getPrizeAwardedCount(
  prizeId: string,
  draws: ReadonlyArray<{ prizeId?: string; status: string }>
): number {
  return draws.filter((d) => d.prizeId === prizeId && d.status === "confirmed").length;
}

export function normalizePrizeGroupName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Sorts prizes by their group's order (ungrouped last), preserving relative order
 * within each group, clearing orphan groupIds, and normalizing `order` sequentially.
 */
export function sortPrizesByGroups(prizes: Prize[], groups: PrizeGroup[]): Prize[] {
  const orderedGroups = [...groups].sort((a, b) => a.order - b.order);
  const groupRank = new Map<string, number>();
  orderedGroups.forEach((g, idx) => groupRank.set(g.id, idx));

  return prizes
    .map((p, idx) => ({
      prize: {
        ...p,
        groupId: p.groupId && groupRank.has(p.groupId) ? p.groupId : undefined,
      },
      idx,
      rank:
        p.groupId && groupRank.has(p.groupId)
          ? groupRank.get(p.groupId)!
          : Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.prize.order !== b.prize.order) return a.prize.order - b.prize.order;
      return a.idx - b.idx;
    })
    .map((entry, idx) => ({
      ...entry.prize,
      order: idx,
    }));
}

function clampPrizeQty(value: number): number {
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(500, Math.floor(value));
}

function extractLeadingOrTrailingQty(rawTitle: string): { title: string; quantity?: number } {
  const trimmed = rawTitle.trim();
  const leading = trimmed.match(/^(\d+)\s*[x×]\s+(.+)$/i);
  if (leading) {
    return {
      quantity: clampPrizeQty(parseInt(leading[1], 10)),
      title: leading[2].trim(),
    };
  }
  const trailing = trimmed.match(/^(.+?)\s*(?:\((\d+)\s*[x×]\)|[x×]\s*(\d+))$/i);
  if (trailing) {
    const qtyStr = trailing[2] || trailing[3];
    return {
      quantity: clampPrizeQty(parseInt(qtyStr, 10)),
      title: trailing[1].trim(),
    };
  }
  return { title: trimmed };
}

function parseDelimitedPrizeLine(
  line: string,
  options?: { defaultGroupName?: string; defaultTier?: PrizeTier }
): ParsedPrizeDraft | null {
  const parts = line.split(/[;\t,|]/).map((p) => p.trim());
  const first = extractLeadingOrTrailingQty(parts[0] ?? "");
  const cleanTitle = first.title.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!cleanTitle) return null;

  let quantity = first.quantity ?? 1;
  let colOffset = 1;
  const col1 = parts[1] ?? "";
  const qtyMatch = col1.match(/^(\d+)\s*[x×]?$/i);
  if (qtyMatch) {
    quantity = clampPrizeQty(parseInt(qtyMatch[1], 10));
    colOffset = 2;
  } else if (col1 === "" && parts.length > 2) {
    colOffset = 2;
  }

  const rawGroup = (parts[colOffset] ?? "").trim();
  const rawSponsor = (parts[colOffset + 1] ?? "").trim();
  const rawSector = (parts[colOffset + 2] ?? "").trim();

  return {
    title: cleanTitle,
    quantity,
    groupName: (rawGroup || options?.defaultGroupName?.trim() || "").slice(0, 80) || undefined,
    tier: options?.defaultTier,
    sponsorName: rawSponsor ? rawSponsor.slice(0, 100) : undefined,
    sector: rawSector ? rawSector.slice(0, 80) : undefined,
  };
}

function parseSinglePrizeLine(
  rawLine: string,
  index: number,
  options?: { defaultGroupName?: string; defaultTier?: PrizeTier }
): ParsedPrizeDraft | null {
  let line = rawLine.replace(/^[-•*]\s+/, "").trim();
  if (!line) return null;
  if (
    index === 0 &&
    /^(t[ií]tulo|pr[eê]mio|item|nome|descri[cç][aã]o)(\s*[;\t,|]|$)/i.test(line)
  ) {
    return null;
  }

  line = line.replace(/^\d+[.)]\s+/, "").trim();
  if (!line) return null;

  if (/[;\t,|]/.test(line)) {
    return parseDelimitedPrizeLine(line, options);
  }

  const { title, quantity } = extractLeadingOrTrailingQty(line);
  const cleanTitle = title.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!cleanTitle) return null;
  return {
    title: cleanTitle,
    quantity: quantity ?? 1,
    groupName: options?.defaultGroupName?.trim() || undefined,
    tier: options?.defaultTier,
  };
}

/**
 * Parses a pasted or CSV prize list with flexible formats:
 * - "Kit Café"
 * - "3x Kit Café"
 * - "Título; Qtd; Grupo; Patrocinador; Setor" (delimiters: ; , \t |)
 * - "Título; Grupo; Patrocinador; Setor" (when 2nd column is text)
 */
export function parsePastedPrizes(
  rawText: string,
  options?: { defaultGroupName?: string; defaultTier?: PrizeTier }
): ParsedPrizeDraft[] {
  const lines = rawText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const result: ParsedPrizeDraft[] = [];
  for (let i = 0; i < lines.length; i++) {
    const parsed = parseSinglePrizeLine(lines[i], i, options);
    if (parsed) result.push(parsed);
  }
  return result;
}
