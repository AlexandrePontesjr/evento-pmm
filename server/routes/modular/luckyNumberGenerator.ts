import crypto from "node:crypto";
import {
  resolveCampaignModules,
  type Campaign,
  type CampaignParticipant,
  type LuckyNumberRecord,
} from "@shared/campaignSchema";

export function generateUniqueLuckyCode(
  campaign: Campaign,
  existingCodes?: Set<string>
): string {
  const cfg = resolveCampaignModules(campaign).sorteio;
  const prefix = cfg.luckyPrefix || "";
  const used =
    existingCodes ??
    new Set(
      (campaign.luckyNumbers ?? [])
        .filter((l) => l.status !== "invalidado")
        .map((l) => l.code.toUpperCase())
    );

  if (cfg.luckyMode === "aleatorio") {
    for (let i = 0; i < 200; i += 1) {
      const candidate = `${prefix}${String(crypto.randomInt(1000, 10000))}`;
      if (!used.has(candidate.toUpperCase())) return candidate;
    }
    return `${prefix}${String(crypto.randomInt(10000, 100000))}`;
  }

  let seq = (campaign.luckyNumbers?.length ?? 0) + 1;
  while (used.has(`${prefix}${String(seq).padStart(4, "0")}`.toUpperCase())) {
    seq += 1;
  }
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

export function createLuckyRecord(
  campaign: Campaign,
  p: CampaignParticipant,
  existingCodes?: Set<string>
): LuckyNumberRecord {
  const cfg = resolveCampaignModules(campaign).sorteio;
  const code = generateUniqueLuckyCode(campaign, existingCodes);
  return {
    id: `lck-${crypto.randomUUID().slice(0, 8)}`,
    code,
    participantNumero: p.numero,
    participantNome: p.nome,
    participantSetor: p.setor,
    status: "gerado",
    media: cfg.printMedia,
    printCount: 0,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Ensures an active lucky number exists for a checked-in participant when auto-generation is enabled.
 */
export function ensureAutoLuckyNumber(
  campaign: Campaign,
  participantNumero: number
): Campaign {
  const cfg = resolveCampaignModules(campaign).sorteio;
  if (!cfg.enabled || !cfg.luckyNumberEnabled || !cfg.autoGenerateOnCheckin) {
    return campaign;
  }
  const participant = campaign.participants.find((p) => p.numero === participantNumero);
  if (!participant) return campaign;
  const hasActive = (campaign.luckyNumbers ?? []).some(
    (l) => l.participantNumero === participantNumero && l.status !== "invalidado"
  );
  if (hasActive) return campaign;

  const record = createLuckyRecord(campaign, participant);
  return {
    ...campaign,
    luckyNumbers: [...(campaign.luckyNumbers ?? []), record],
    participants: campaign.participants.map((p) =>
      p.numero === participantNumero ? { ...p, numeroSorte: record.code } : p
    ),
  };
}
