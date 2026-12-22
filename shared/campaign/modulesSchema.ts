import { z } from "zod";

export const MODULE_IDS = [
  "inscricao",
  "checkin",
  "cracha",
  "convidados",
  "acessibilidade",
  "buffet",
  "kits",
  "programacao",
  "sorteio",
  "cerimonial",
  "enquetes",
  "album",
  "certificados",
  "nps",
] as const;

export const ModuleIdSchema = z.enum(MODULE_IDS);
export type ModuleId = z.infer<typeof ModuleIdSchema>;

export const ModuleGroupSchema = z.enum([
  "essenciais",
  "pessoas",
  "experiencia",
  "palco",
  "pos_evento",
]);
export type ModuleGroup = z.infer<typeof ModuleGroupSchema>;

export const MODULE_GROUP_LABELS: Record<ModuleGroup, string> = {
  essenciais: "Essenciais",
  pessoas: "Pessoas & Acesso",
  experiencia: "Experiência & Logística",
  palco: "Palco & Engajamento",
  pos_evento: "Pós-Evento",
};

export interface ModuleCatalogItem {
  id: ModuleId;
  group: ModuleGroup;
  name: string;
  shortLabel: string;
  description: string;
  defaultEnabled: boolean;
}

export const MODULE_CATALOG: ModuleCatalogItem[] = [
  { id: "inscricao", group: "essenciais", name: "Inscrição Dinâmica", shortLabel: "Inscrição", description: "Formulário online adaptativo com termo LGPD.", defaultEnabled: true },
  { id: "checkin", group: "essenciais", name: "Check-in & QR", shortLabel: "Check-in QR", description: "Leitura rápida na entrada, busca CPF/nome e contingência.", defaultEnabled: true },
  { id: "cracha", group: "pessoas", name: "Crachá Digital / Impresso", shortLabel: "Crachá", description: "Credencial QR e fila de impressão térmica 100×150mm ou A4.", defaultEnabled: false },
  { id: "convidados", group: "pessoas", name: "Convidados & Acompanhantes", shortLabel: "Acompanhantes", description: "Limite configurável, VIP/Autoridade e check-in individual.", defaultEnabled: false },
  { id: "acessibilidade", group: "pessoas", name: "Acessibilidade (LBI)", shortLabel: "LBI", description: "Libras, mobilidade reduzida, assento reservado e vaga PCD.", defaultEnabled: false },
  { id: "buffet", group: "experiencia", name: "Buffet & Alimentação", shortLabel: "Buffet", description: "Turnos, alergias, mapa da cozinha e vouchers por QR.", defaultEnabled: false },
  { id: "kits", group: "experiencia", name: "Kits & Blusas", shortLabel: "Kits / Blusas", description: "Tamanho, modelagem e controle de retirada no balcão.", defaultEnabled: false },
  { id: "programacao", group: "experiencia", name: "Programação & Salas", shortLabel: "Programação", description: "Trilhas, horários, lotação e check-in por sessão.", defaultEnabled: false },
  { id: "sorteio", group: "palco", name: "Sorteio 3D + Nº da Sorte", shortLabel: "Sorteio 3D", description: "Palco 3D, número da sorte, ticket/pulseira Bluetooth e voz.", defaultEnabled: false },
  { id: "cerimonial", group: "palco", name: "Cerimonial & Protocolo", shortLabel: "Cerimonial", description: "Precedência de mesa diretora e roteiro minuto a minuto.", defaultEnabled: false },
  { id: "enquetes", group: "palco", name: "Enquetes ao Vivo", shortLabel: "Enquetes", description: "Perguntas do público com ou sem moderação.", defaultEnabled: false },
  { id: "album", group: "palco", name: "Álbum de Fotos", shortLabel: "Álbum", description: "Mural de fotos com marca d'água oficial.", defaultEnabled: false },
  { id: "certificados", group: "pos_evento", name: "Certificados Digitais", shortLabel: "Certificados", description: "PDF com carga horária, frequência mínima e QR de validação.", defaultEnabled: false },
  { id: "nps", group: "pos_evento", name: "Pesquisa NPS", shortLabel: "NPS", description: "Avaliação rápida pós-evento (nota 1–5 e comentário).", defaultEnabled: false },
];

export const InscricaoModuleSchema = z.object({
  enabled: z.boolean().default(true),
  mode: z.enum(["aberta", "pre_lista", "aprovacao"]).default("aberta"),
  requireLgpd: z.boolean().default(true),
  maxRegistrations: z.number().int().min(1).max(50000).optional(),
});

export const CheckinModuleSchema = z.object({
  enabled: z.boolean().default(true),
  method: z.enum(["qr_and_cpf", "qr_only"]).default("qr_and_cpf"),
});

export const CrachaModuleSchema = z.object({
  enabled: z.boolean().default(false),
  printFormat: z.enum(["digital", "termica_100x150", "a4_8"]).default("digital"),
  categories: z.array(z.string().trim().min(1).max(32)).max(10).default(["SERVIDOR", "VIP", "PALESTRANTE", "IMPRENSA", "STAFF"]),
});

export const ConvidadosModuleSchema = z.object({
  enabled: z.boolean().default(false),
  maxCompanions: z.number().int().min(0).max(5).default(1),
  mode: z.enum(["acompanhante", "vip_only", "ambos"]).default("acompanhante"),
  individualCheckin: z.boolean().default(true),
});

export const AcessibilidadeModuleSchema = z.object({
  enabled: z.boolean().default(false),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1).max(40)).max(10).default(["Libras", "Mobilidade reduzida", "Assento reservado", "Vaga PCD"]),
});

export const BuffetModuleSchema = z.object({
  enabled: z.boolean().default(false),
  menuPreset: z.enum(["coffee_almoco", "coquetel", "coffee", "jantar", "personalizado"]).default("coquetel"),
  vouchersEnabled: z.boolean().default(true),
});

export const KitsModuleSchema = z.object({
  enabled: z.boolean().default(false),
  itemType: z.enum(["blusa", "kit", "ambos"]).default("blusa"),
});

export const ProgramacaoModuleSchema = z.object({
  enabled: z.boolean().default(false),
  scheduleType: z.enum(["unica", "multi_sala"]).default("unica"),
  waitlistEnabled: z.boolean().default(true),
});

export const SorteioModuleSchema = z.object({
  enabled: z.boolean().default(false),
  luckyNumberEnabled: z.boolean().default(true),
  luckyPrefix: z.string().trim().min(0).max(10).default("S-"),
  luckyMode: z.enum(["sequencial", "aleatorio"]).default("sequencial"),
  autoGenerateOnCheckin: z.boolean().default(true),
  printMedia: z.enum(["digital", "ticket_58mm", "pulseira_tyvek"]).default("ticket_58mm"),
});

export const CerimonialModuleSchema = z.object({
  enabled: z.boolean().default(false),
  protocolType: z.enum(["oficial", "simples"]).default("oficial"),
});

export const EnquetesModuleSchema = z.object({
  enabled: z.boolean().default(false),
  moderation: z.enum(["moderada", "direta"]).default("moderada"),
});

export const AlbumModuleSchema = z.object({
  enabled: z.boolean().default(false),
  visibility: z.enum(["publico", "equipe"]).default("publico"),
});

export const CertificadosModuleSchema = z.object({
  enabled: z.boolean().default(false),
  minAttendancePercent: z.number().int().min(0).max(100).default(75),
  workloadHours: z.number().int().min(1).max(400).default(4),
  autoIssue: z.boolean().default(false),
});

export const NpsModuleSchema = z.object({
  enabled: z.boolean().default(false),
  sendMode: z.enum(["automatico", "manual"]).default("automatico"),
});

export const CampaignModulesSchema = z.object({
  inscricao: InscricaoModuleSchema.default({}),
  checkin: CheckinModuleSchema.default({}),
  cracha: CrachaModuleSchema.default({}),
  convidados: ConvidadosModuleSchema.default({}),
  acessibilidade: AcessibilidadeModuleSchema.default({}),
  buffet: BuffetModuleSchema.default({}),
  kits: KitsModuleSchema.default({}),
  programacao: ProgramacaoModuleSchema.default({}),
  sorteio: SorteioModuleSchema.default({}),
  cerimonial: CerimonialModuleSchema.default({}),
  enquetes: EnquetesModuleSchema.default({}),
  album: AlbumModuleSchema.default({}),
  certificados: CertificadosModuleSchema.default({}),
  nps: NpsModuleSchema.default({}),
});
export type CampaignModules = z.infer<typeof CampaignModulesSchema>;

export const PartialCampaignModulesSchema = z.object({
  inscricao: InscricaoModuleSchema.partial().optional(),
  checkin: CheckinModuleSchema.partial().optional(),
  cracha: CrachaModuleSchema.partial().optional(),
  convidados: ConvidadosModuleSchema.partial().optional(),
  acessibilidade: AcessibilidadeModuleSchema.partial().optional(),
  buffet: BuffetModuleSchema.partial().optional(),
  kits: KitsModuleSchema.partial().optional(),
  programacao: ProgramacaoModuleSchema.partial().optional(),
  sorteio: SorteioModuleSchema.partial().optional(),
  cerimonial: CerimonialModuleSchema.partial().optional(),
  enquetes: EnquetesModuleSchema.partial().optional(),
  album: AlbumModuleSchema.partial().optional(),
  certificados: CertificadosModuleSchema.partial().optional(),
  nps: NpsModuleSchema.partial().optional(),
});
export type PartialCampaignModules = z.infer<typeof PartialCampaignModulesSchema>;

export const EventPresetIdSchema = z.enum([
  "confra",
  "seminario",
  "cerimonia",
  "oficina",
  "livre",
]);
export type EventPresetId = z.infer<typeof EventPresetIdSchema>;

export interface EventPresetDefinition {
  id: EventPresetId;
  label: string;
  description: string;
  accentColor: string;
  enabledModules: ModuleId[];
}

export const EVENT_PRESETS: Record<EventPresetId, EventPresetDefinition> = {
  confra: {
    id: "confra",
    label: "Confraternização",
    description: "Buffet, sorteio 3D, acompanhante e blusas",
    accentColor: "#0D6E6E",
    enabledModules: ["inscricao", "checkin", "cracha", "convidados", "buffet", "kits", "sorteio", "album"],
  },
  seminario: {
    id: "seminario",
    label: "Seminário",
    description: "Agenda, crachá, LBI, enquetes e certificado",
    accentColor: "#5B53B8",
    enabledModules: ["inscricao", "checkin", "cracha", "acessibilidade", "programacao", "enquetes", "certificados", "nps"],
  },
  cerimonia: {
    id: "cerimonia",
    label: "Cerimônia",
    description: "Protocolo, mesa diretora, VIPs e coquetel",
    accentColor: "#B96D1F",
    enabledModules: ["checkin", "convidados", "acessibilidade", "buffet", "cerimonial", "album"],
  },
  oficina: {
    id: "oficina",
    label: "Oficina Enxuta",
    description: "Check-in QR, certificado e pesquisa NPS",
    accentColor: "#177E5B",
    enabledModules: ["inscricao", "checkin", "certificados", "nps"],
  },
  livre: {
    id: "livre",
    label: "Do Zero",
    description: "Apenas base essencial (inscrição + check-in)",
    accentColor: "#0F2933",
    enabledModules: ["inscricao", "checkin"],
  },
};

export const LEGACY_DEFAULT_MODULES: ModuleId[] = [
  "inscricao",
  "checkin",
  "sorteio",
  "kits",
  "buffet",
  "convidados",
];

function buildModuleMap(enabledSet: Set<ModuleId>): CampaignModules {
  const base = CampaignModulesSchema.parse({});
  for (const id of MODULE_IDS) {
    base[id].enabled = enabledSet.has(id);
  }
  return base;
}

/**
 * Merges a partial module patch over an existing full module configuration.
 */
export function mergeCampaignModules(
  current: CampaignModules,
  patch?: PartialCampaignModules | null
): CampaignModules {
  if (!patch) return CampaignModulesSchema.parse(current);
  const merged: Record<string, unknown> = {};
  for (const id of MODULE_IDS) {
    const patchItem = patch[id];
    merged[id] = patchItem ? { ...current[id], ...patchItem } : current[id];
  }
  return CampaignModulesSchema.parse(merged);
}

/**
 * Builds a complete CampaignModules object from a preset and optional overrides.
 */
export function createModulesFromPreset(
  presetId: EventPresetId,
  overrides?: PartialCampaignModules | null
): CampaignModules {
  const preset = EVENT_PRESETS[presetId] ?? EVENT_PRESETS.livre;
  const base = buildModuleMap(new Set(preset.enabledModules));
  return mergeCampaignModules(base, overrides);
}

/**
 * Resolves effective modules for a campaign, preserving legacy defaults when absent.
 */
export function resolveCampaignModules(
  campaign?: { modules?: CampaignModules | PartialCampaignModules | null } | null
): CampaignModules {
  if (!campaign?.modules) {
    return buildModuleMap(new Set(LEGACY_DEFAULT_MODULES));
  }
  const parsedFull = CampaignModulesSchema.safeParse(campaign.modules);
  if (parsedFull.success) {
    return parsedFull.data;
  }
  const legacyBase = buildModuleMap(new Set(LEGACY_DEFAULT_MODULES));
  return mergeCampaignModules(legacyBase, campaign.modules as PartialCampaignModules);
}

export function listEnabledModuleIds(modules: CampaignModules): ModuleId[] {
  return MODULE_IDS.filter((id) => modules[id].enabled);
}

export function isModuleEnabled(
  campaign: { modules?: CampaignModules | PartialCampaignModules | null } | null | undefined,
  moduleId: ModuleId
): boolean {
  return resolveCampaignModules(campaign)[moduleId].enabled;
}
