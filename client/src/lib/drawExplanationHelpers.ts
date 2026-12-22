export interface DrawChanceSummary {
  participants: number;
  prizes: number;
  firstRoundChancePct: number;
  lastRoundEligible: number;
  lastRoundChancePct: number;
  overallChancePct: number;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

/**
 * Computes exact equal-weight (peso = 1) without-replacement draw probabilities
 * for a given number of eligible participants and prizes.
 */
export function computeDrawChances(
  rawParticipants: number,
  rawPrizes: number
): DrawChanceSummary {
  const participants = clampInt(rawParticipants, 1, 100_000);
  const prizes = clampInt(rawPrizes, 1, participants);
  const firstRoundChancePct = (1 / participants) * 100;
  const lastRoundEligible = participants - prizes + 1;
  const lastRoundChancePct = (1 / lastRoundEligible) * 100;
  const overallChancePct = (prizes / participants) * 100;

  return {
    participants,
    prizes,
    firstRoundChancePct,
    lastRoundEligible,
    lastRoundChancePct,
    overallChancePct,
  };
}

export function formatChancePct(pct: number): string {
  return `${pct.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

/**
 * Builds a concise, plain-language summary ready to share with managers or
 * organizing committee members via WhatsApp, e-mail, or meeting notes.
 */
export function buildManagerExplanationText(summary: DrawChanceSummary): string {
  return [
    "COMO FUNCIONA O SORTEIO (RESUMO PARA GESTORES)",
    "",
    "1. Igualdade de chances:",
    `- No CSV padrão, todos entram com peso igual (1). A posição na lista não favorece ninguém.`,
    `- Exemplo com ${summary.participants} participantes e ${summary.prizes} prêmio(s):`,
    `  • 1º sorteio: 1 em ${summary.participants} (${formatChancePct(summary.firstRoundChancePct)})`,
    `  • Último sorteio: 1 em ${summary.lastRoundEligible} (${formatChancePct(summary.lastRoundChancePct)})`,
    `  • Chance total de cada pessoa ganhar 1 prêmio: ${formatChancePct(summary.overallChancePct)} (igual para todos).`,
    "",
    "2. Como a pessoa é escolhida ao clicar em Sortear:",
    "- A escolha acontece no servidor usando gerador criptográfico (crypto.randomInt), sem Math.random().",
    "- O resultado é salvo antes da animação abrir a caixa no telão — a animação e a locução em voz apenas apresentam o vencedor já definido.",
    "- Quem ganha sai das rodadas seguintes (quando repetição está desativada). Em caso de ausente, o registro permanece na ata como Ausente e o prêmio volta para disputa.",
    "",
    "3. Transparência e auditoria:",
    "- Acesso protegido por PIN de operador.",
    "- Cada rodada gera data/hora e código SHA-256 exibido no telão e exportado na ata oficial em CSV.",
  ].join("\n");
}
