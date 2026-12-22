import { z } from "zod";

export const ParticipantCategorySchema = z.enum([
  "SERVIDOR",
  "VIP",
  "PALESTRANTE",
  "IMPRENSA",
  "STAFF",
  "CONVIDADO",
  "AUTORIDADE",
]);
export type ParticipantCategory = z.infer<typeof ParticipantCategorySchema>;

export const CompanionSchema = z.object({
  id: z.string().trim().min(1).max(64),
  nome: z.string().trim().min(1).max(160),
  categoria: z.enum(["CONVIDADO", "VIP", "AUTORIDADE", "IMPRENSA"]).default("CONVIDADO"),
  checkedIn: z.boolean().default(false),
  checkedInAt: z.string().optional(),
});
export type Companion = z.infer<typeof CompanionSchema>;

export const AccessibilityNeedsSchema = z.object({
  items: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  observacoes: z.string().trim().max(400).optional(),
});
export type AccessibilityNeeds = z.infer<typeof AccessibilityNeedsSchema>;

export const BuffetShiftTypeSchema = z.enum(["coffee", "almoco", "coquetel", "jantar"]);
export type BuffetShiftType = z.infer<typeof BuffetShiftTypeSchema>;

export const BuffetShiftSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  type: BuffetShiftTypeSchema.default("coquetel"),
  timeLabel: z.string().trim().max(40).default("19h00"),
  capacity: z.number().int().min(1).max(50000).optional(),
  active: z.boolean().default(true),
});
export type BuffetShift = z.infer<typeof BuffetShiftSchema>;

export const BuffetVoucherSchema = z.object({
  id: z.string().trim().min(1).max(64),
  code: z.string().trim().min(4).max(40),
  shiftId: z.string().trim().min(1).max(64),
  participantNumero: z.number().int().positive(),
  used: z.boolean().default(false),
  usedAt: z.string().optional(),
  usedBy: z.string().trim().max(60).optional(),
});
export type BuffetVoucher = z.infer<typeof BuffetVoucherSchema>;

export const LuckyNumberStatusSchema = z.enum([
  "gerado",
  "impresso",
  "reimpresso",
  "invalidado",
]);
export type LuckyNumberStatus = z.infer<typeof LuckyNumberStatusSchema>;

export const LuckyNumberMediaSchema = z.enum([
  "digital",
  "ticket_58mm",
  "pulseira_tyvek",
]);
export type LuckyNumberMedia = z.infer<typeof LuckyNumberMediaSchema>;

export const LuckyNumberRecordSchema = z.object({
  id: z.string().trim().min(1).max(64),
  code: z.string().trim().min(1).max(32),
  participantNumero: z.number().int().positive(),
  participantNome: z.string().trim().min(1).max(160),
  participantSetor: z.string().trim().max(100).optional(),
  status: LuckyNumberStatusSchema.default("gerado"),
  media: LuckyNumberMediaSchema.default("ticket_58mm"),
  printCount: z.number().int().min(0).default(0),
  createdAt: z.string(),
  lastPrintedAt: z.string().optional(),
  invalidatedReason: z.string().trim().max(200).optional(),
});
export type LuckyNumberRecord = z.infer<typeof LuckyNumberRecordSchema>;

export const EventSessionSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(140),
  track: z.string().trim().max(80).optional(),
  room: z.string().trim().max(80).default("Principal"),
  timeLabel: z.string().trim().max(40).default("09:00"),
  capacity: z.number().int().min(1).max(50000).default(100),
  librasActive: z.boolean().default(false),
  attendees: z.array(z.number().int().positive()).default([]),
  waitlist: z.array(z.number().int().positive()).default([]),
});
export type EventSession = z.infer<typeof EventSessionSchema>;

export const CeremonialAuthoritySchema = z.object({
  id: z.string().trim().min(1).max(64),
  order: z.number().int().min(1).max(200),
  name: z.string().trim().min(1).max(140),
  roleTitle: z.string().trim().min(1).max(120),
  agency: z.string().trim().max(100).default(""),
  seatPosition: z.string().trim().max(60).default(""),
  speechMinutes: z.number().int().min(0).max(120).default(0),
  confirmed: z.boolean().default(false),
});
export type CeremonialAuthority = z.infer<typeof CeremonialAuthoritySchema>;

export const CeremonialScriptItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  timeLabel: z.string().trim().min(1).max(20),
  durationMinutes: z.number().int().min(1).max(300).default(5),
  title: z.string().trim().min(1).max(160),
  responsible: z.string().trim().max(100).default(""),
  done: z.boolean().default(false),
});
export type CeremonialScriptItem = z.infer<typeof CeremonialScriptItemSchema>;

export const CertificateRecordSchema = z.object({
  id: z.string().trim().min(1).max(64),
  code: z.string().trim().min(4).max(40),
  participantNumero: z.number().int().positive(),
  participantNome: z.string().trim().min(1).max(160),
  workloadHours: z.number().int().min(1).max(400),
  attendancePercent: z.number().min(0).max(100),
  issuedAt: z.string(),
});
export type CertificateRecord = z.infer<typeof CertificateRecordSchema>;

export const NpsResponseSchema = z.object({
  id: z.string().trim().min(1).max(64),
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
  participantNumero: z.number().int().positive().optional(),
  createdAt: z.string(),
});
export type NpsResponse = z.infer<typeof NpsResponseSchema>;
