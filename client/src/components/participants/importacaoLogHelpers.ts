import type { CampaignParticipant } from "@shared/campaignSchema";
import { ApiError, type ImportacaoLogItem } from "@/lib/campaignApi";

export function normalizeDigits(raw?: string): string {
  return String(raw ?? "").replace(/\D/g, "");
}

export function normalizeMatricula(raw?: string): string {
  return String(raw ?? "").trim().toUpperCase();
}

export interface ExistingParticipantSets {
  cpfs: Set<string>;
  matriculas: Set<string>;
}

export function buildExistingParticipantSets(
  participants: CampaignParticipant[]
): ExistingParticipantSets {
  const cpfs = new Set<string>();
  const matriculas = new Set<string>();
  for (const p of participants) {
    const cpf = normalizeDigits(p.cpf);
    if (cpf) cpfs.add(cpf);
    const mat = normalizeMatricula(p.matricula);
    if (mat) matriculas.add(mat);
  }
  return { cpfs, matriculas };
}

export function isImportLogAlreadyInList(
  item: ImportacaoLogItem,
  sets: ExistingParticipantSets
): boolean {
  const cpf = normalizeDigits(item.cpf);
  if (cpf && sets.cpfs.has(cpf)) return true;
  const mat = normalizeMatricula(item.matricula);
  return Boolean(mat && sets.matriculas.has(mat));
}

export function formatCpfDisplay(cpf: string): string {
  const digits = normalizeDigits(cpf);
  if (digits.length !== 11) return cpf || "—";
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function formatImportacaoLogError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === "ORACLE_NOT_CONFIGURED") {
      return "Banco Oracle não configurado neste ambiente (ORACLE_NOT_CONFIGURED). Defina as credenciais Oracle no .env para pesquisar servidores.";
    }
    if (err.status === 401) {
      return "Sua sessão expirou. Faça login novamente com sua conta institucional.";
    }
    if (err.status === 403) {
      return "Seu perfil não tem permissão para buscar ou importar servidores.";
    }
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return "Não foi possível consultar a base da PMM.";
}
