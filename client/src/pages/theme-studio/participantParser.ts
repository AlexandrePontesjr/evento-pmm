import type { CampaignParticipant } from "@shared/campaignSchema";

function parseParticipantLine(line: string): {
  numero?: number;
  nome: string;
  setor?: string;
  cargo?: string;
} {
  const parts = line.split(/[;\t,|]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2 && /^\d+$/.test(parts[0])) {
    return { numero: parseInt(parts[0], 10), nome: parts[1], setor: parts[2], cargo: parts[3] };
  }
  if (parts.length >= 2) {
    return { nome: parts[0], setor: parts[1], cargo: parts[2] };
  }
  const dashMatch = line.match(/^(\d+)\s*[-.)]\s*(.+)$/);
  if (dashMatch) {
    return { numero: parseInt(dashMatch[1], 10), nome: dashMatch[2].trim() };
  }
  return { nome: line };
}

/** Parse pasted multi-format participant rows into normalized CampaignParticipant objects. */
export function parsePastedParticipants(rawText: string, startingNumber: number): CampaignParticipant[] {
  const lines = rawText.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const used = new Set<number>();
  let nextNum = startingNumber;
  const result: CampaignParticipant[] = [];

  for (let i = 0; i < lines.length; i++) {
    const cleaned = lines[i].replace(/^[-•*]\s*/, "");
    if (i === 0 && /^(numero|num|id|nome|participante)/i.test(cleaned)) continue;

    const parsed = parseParticipantLine(cleaned);
    const nome = parsed.nome.replace(/\s+/g, " ").trim();
    if (!nome) continue;

    let numero = parsed.numero;
    if (!numero || numero <= 0 || used.has(numero)) {
      while (used.has(nextNum)) nextNum += 1;
      numero = nextNum;
      nextNum += 1;
    }
    used.add(numero);

    result.push({
      numero,
      nome,
      setor: parsed.setor || undefined,
      cargo: parsed.cargo || undefined,
      peso: 1,
      checkedIn: false,
    });
  }

  return result;
}
