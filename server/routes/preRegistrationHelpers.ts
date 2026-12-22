import { z } from "zod";
import {
  AccessibilityNeedsSchema,
  ShirtFitSchema,
  ShirtSizeSchema,
  type Campaign,
  type CampaignModules,
  type CampaignParticipant,
  type Companion,
} from "@shared/campaignSchema";
import { GeoPayloadSchema } from "../audit/auditLogger";

export function onlyDigits(raw?: string | null): string {
  return String(raw ?? "").replace(/\D/g, "");
}

export const BasePreRegisterSchema = z.object({
  cpf: z.string().trim().max(18).optional().or(z.literal("")),
  nome: z.string().trim().min(2, "Informe seu nome completo.").max(160),
  matricula: z.string().trim().max(30).optional(),
  setor: z.string().trim().max(160).optional(),
  cargo: z.string().trim().max(160).optional(),
  email: z.string().trim().email("E-mail inválido.").max(160).optional().or(z.literal("")),
  telefone: z.string().trim().max(30).optional(),
  tamanhoBlusa: ShirtSizeSchema.optional(),
  modelagemBlusa: ShirtFitSchema.optional(),
  possuiAlergia: z.boolean().default(false),
  alergiaIntolerancia: z.string().trim().max(500).optional(),
  restricaoAlimentar: z.string().trim().max(500).optional(),
  possuiAcompanhante: z.boolean().default(false),
  nomeAcompanhante: z.string().trim().max(160).optional(),
  acompanhantes: z
    .array(
      z.object({
        nome: z.string().trim().min(1).max(160),
        categoria: z.enum(["CONVIDADO", "VIP", "AUTORIDADE", "IMPRENSA"]).default("CONVIDADO"),
      })
    )
    .max(5)
    .optional(),
  acessibilidade: AccessibilityNeedsSchema.optional(),
  observacoes: z.string().trim().max(600).optional(),
  consentimentoLgpd: z.boolean().optional(),
  idImportacaoLog: z.number().int().positive().optional(),
  geo: GeoPayloadSchema.optional(),
});

export type PreRegisterData = z.infer<typeof BasePreRegisterSchema>;

export function validateConditionalPreRegister(
  data: PreRegisterData,
  modules: CampaignModules
): { code: string; message: string } | null {
  if (modules.inscricao.requireLgpd && data.consentimentoLgpd !== true) {
    return { code: "LGPD_REQUIRED", message: "É necessário aceitar o termo de uso dos dados (LGPD)." };
  }
  const rawCpf = data.cpf?.trim() ?? "";
  if (rawCpf && onlyDigits(rawCpf).length !== 11) {
    return { code: "INVALID_CPF", message: "CPF deve conter 11 dígitos." };
  }
  if (modules.kits.enabled && !data.tamanhoBlusa) {
    return { code: "SHIRT_SIZE_REQUIRED", message: "Informe o tamanho da blusa/kit." };
  }
  if (modules.buffet.enabled && data.possuiAlergia && !data.alergiaIntolerancia?.trim()) {
    return { code: "ALLERGY_DETAILS_REQUIRED", message: "Descreva qual é a alergia ou intolerância." };
  }
  if (modules.convidados.enabled && data.acompanhantes && data.acompanhantes.length > modules.convidados.maxCompanions) {
    return {
      code: "TOO_MANY_COMPANIONS",
      message: `Limite máximo de ${modules.convidados.maxCompanions} acompanhante(s) para este evento.`,
    };
  }
  if (modules.acessibilidade.enabled && modules.acessibilidade.required && !(data.acessibilidade?.items?.length)) {
    return { code: "ACCESSIBILITY_REQUIRED", message: "Selecione uma opção de acessibilidade (ou 'Não preciso')." };
  }
  return null;
}

function buildCompanions(data: PreRegisterData, modules: CampaignModules, prev?: CampaignParticipant): Companion[] | undefined {
  if (!modules.convidados.enabled) return prev?.acompanhantes;
  if (data.acompanhantes && data.acompanhantes.length > 0) {
    return data.acompanhantes.map((a, idx) => ({
      id: `comp-${Date.now().toString(36)}-${idx}`,
      nome: a.nome.trim(),
      categoria: a.categoria,
      checkedIn: false,
    }));
  }
  if (data.possuiAcompanhante && data.nomeAcompanhante?.trim()) {
    return [{
      id: prev?.acompanhantes?.[0]?.id ?? `comp-${Date.now().toString(36)}-0`,
      nome: data.nomeAcompanhante.trim(),
      categoria: "CONVIDADO",
      checkedIn: prev?.acompanhantes?.[0]?.checkedIn ?? false,
    }];
  }
  return undefined;
}

export function buildModularParticipant(
  data: PreRegisterData,
  modules: CampaignModules,
  resolvedCpf: string,
  numero: number,
  nowIso: string,
  prev?: CampaignParticipant
): CampaignParticipant {
  const acompanhantes = buildCompanions(data, modules, prev);
  const firstCompName = acompanhantes?.[0]?.nome ?? (data.possuiAcompanhante ? data.nomeAcompanhante?.trim() : undefined);
  return {
    ...(prev ?? { peso: 1, checkedIn: false }),
    numero,
    nome: data.nome,
    cpf: resolvedCpf || prev?.cpf || undefined,
    matricula: data.matricula || prev?.matricula,
    setor: data.setor || prev?.setor,
    cargo: data.cargo || prev?.cargo,
    email: data.email || prev?.email,
    telefone: data.telefone || prev?.telefone,
    tamanhoBlusa: modules.kits.enabled ? data.tamanhoBlusa : prev?.tamanhoBlusa,
    modelagemBlusa: modules.kits.enabled ? (data.modelagemBlusa ?? "UNISSEX") : prev?.modelagemBlusa,
    possuiAlergia: modules.buffet.enabled ? data.possuiAlergia : prev?.possuiAlergia,
    alergiaIntolerancia: modules.buffet.enabled && data.possuiAlergia ? data.alergiaIntolerancia?.trim() : prev?.alergiaIntolerancia,
    restricaoAlimentar: modules.buffet.enabled ? (data.restricaoAlimentar?.trim() || undefined) : prev?.restricaoAlimentar,
    possuiAcompanhante: modules.convidados.enabled ? Boolean(acompanhantes?.length || data.possuiAcompanhante) : prev?.possuiAcompanhante,
    nomeAcompanhante: modules.convidados.enabled ? firstCompName : prev?.nomeAcompanhante,
    acompanhantes,
    acessibilidade: modules.acessibilidade.enabled ? data.acessibilidade : prev?.acessibilidade,
    observacoes: data.observacoes?.trim() || undefined,
    origemCadastro: "pre_formulario",
    consentimentoLgpd: data.consentimentoLgpd ?? true,
    consentimentoLgpdAt: prev?.consentimentoLgpdAt ?? nowIso,
    preFormularioEm: nowIso,
  };
}

export function buildPublicCampaignConfig(campaign: Campaign, modules: CampaignModules) {
  return {
    slug: campaign.slug,
    name: campaign.name,
    description: campaign.description,
    eventDate: campaign.eventDate,
    eventLocation: campaign.eventLocation,
    maxCapacity: campaign.maxCapacity,
    branding: campaign.theme.branding,
    palette: campaign.theme.palette,
    modules,
    sessions: modules.programacao.enabled ? (campaign.sessions ?? []) : [],
    buffetShifts: modules.buffet.enabled ? (campaign.buffetShifts ?? []) : [],
  };
}
