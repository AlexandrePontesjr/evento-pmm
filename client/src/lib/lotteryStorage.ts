import type { Participant } from "@/components/FileUpload";

export type PersistedAppState = "upload" | "lottery" | "report";

export interface LotterySessionSnapshot {
  appState: PersistedAppState;
  participants: Participant[];
  winners: Participant[];
  drawnNumbers: number[];
}

const STORAGE_KEY = "sorteio-dsti-semad-session-v1";

function isValidParticipant(value: unknown): value is Participant {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.numero === "number" &&
    Number.isFinite(candidate.numero) &&
    typeof candidate.nome === "string" &&
    candidate.nome.trim().length > 0
  );
}

export function loadLotterySession(): LotterySessionSnapshot | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LotterySessionSnapshot>;
    if (!Array.isArray(parsed.participants) || !Array.isArray(parsed.winners)) {
      return null;
    }

    const participants = parsed.participants.filter(isValidParticipant);
    const winners = parsed.winners.filter(isValidParticipant);
    const drawnNumbers = Array.isArray(parsed.drawnNumbers)
      ? parsed.drawnNumbers.filter((n): n is number => typeof n === "number" && Number.isFinite(n))
      : winners.map((w) => w.numero);

    // Ensure all winners are reflected in drawnNumbers
    const mergedDrawn = Array.from(new Set([...drawnNumbers, ...winners.map((w) => w.numero)]));

    const validState: PersistedAppState =
      parsed.appState === "report" || parsed.appState === "lottery" || parsed.appState === "upload"
        ? parsed.appState
        : participants.length > 0
          ? "lottery"
          : "upload";

    // If participants exist, never drop user back to upload accidentally
    const resolvedState: PersistedAppState =
      validState === "upload" && participants.length > 0 ? "lottery" : validState;

    return {
      appState: resolvedState,
      participants,
      winners,
      drawnNumbers: mergedDrawn,
    };
  } catch {
    return null;
  }
}

export function saveLotterySession(snapshot: LotterySessionSnapshot): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function clearLotterySession(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

function escapeCsvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * Downloads a complete UTF-8 CSV backup of all current participants & winners
 * before clearing the active lottery session.
 */
export function exportLotteryBackupCSV(
  participants: Participant[],
  winners: Participant[]
): string | null {
  if (participants.length === 0 && winners.length === 0) return null;

  const winnerOrderMap = new Map<number, number>();
  winners.forEach((w, idx) => {
    winnerOrderMap.set(w.numero, idx + 1);
  });

  // Merge participants + any winner not in participants just in case
  const allByNum = new Map<number, Participant>();
  participants.forEach((p) => allByNum.set(p.numero, p));
  winners.forEach((w) => {
    if (!allByNum.has(w.numero)) allByNum.set(w.numero, w);
  });

  const rows: string[] = ["Numero,Nome,Status,Ordem_Sorteio"];
  Array.from(allByNum.values()).forEach((p) => {
    const order = winnerOrderMap.get(p.numero);
    const status = order ? "Sorteado" : "Nao Sorteado";
    rows.push(`${p.numero},${escapeCsvCell(p.nome)},${status},${order ?? ""}`);
  });

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(
    now.getHours()
  )}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const filename = `backup-sorteio-dsti-semad-${stamp}.csv`;

  // UTF-8 BOM ensures Excel opens Portuguese accents properly
  const csvContent = `\uFEFF${rows.join("\n")}\n`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}
