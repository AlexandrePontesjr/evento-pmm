import type { Express, Request, Response } from "express";
import { z } from "zod";
import { resolveCampaignModules } from "@shared/campaignSchema";
import type { ICampaignStore } from "../storage/campaignStore";
import type { CampaignWsHub } from "../realtime/wsHub";
import { getSessionUser, type EnvResolver } from "../auth/oracleAuth";
import { createFixedWindowRateLimiter } from "../http/rateLimit";
import { ensureAutoLuckyNumber } from "./modular/luckyNumberGenerator";

const CheckinBodySchema = z.object({
  numero: z.number().int().positive().optional(),
  nome: z.string().trim().min(2, "Informe seu nome completo").max(160).optional(),
  setor: z.string().trim().max(100).optional(),
  cargo: z.string().trim().max(100).optional(),
});

function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const checkinIpRateLimiter = createFixedWindowRateLimiter({
  maxRequests: 2000,
  windowMs: 60_000,
});

const checkinTargetRateLimiter = createFixedWindowRateLimiter({
  maxRequests: 15,
  windowMs: 60_000,
});

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function sendRateLimited(res: Response, retryAfterSec: number) {
  res.setHeader("Retry-After", String(retryAfterSec));
  return res.status(429).json({
    error: {
      code: "RATE_LIMITED",
      message: "Muitas tentativas de check-in. Aguarde alguns segundos.",
    },
  });
}

export function registerCheckinRoutes(
  app: Express,
  store: ICampaignStore,
  wsHub?: CampaignWsHub,
  envResolver: EnvResolver = () => process.env
): void {
  // Public info for mobile check-in page (no PIN, minimal fields)
  app.get("/api/campaigns/:slug/checkin-info", async (req, res, next) => {
    try {
      const campaign = await store.getCampaignBySlug(req.params.slug);
      if (!campaign) {
        return res.status(404).json({
          error: { code: "NOT_FOUND", message: "Campanha não encontrada." },
        });
      }

      res.json({
        slug: campaign.slug,
        name: campaign.name,
        checkinMode: campaign.checkinMode,
        modules: resolveCampaignModules(campaign),
        uiStyle: campaign.theme.stage.uiStyle,
        branding: campaign.theme.branding,
        palette: campaign.theme.palette,
        participantCount: campaign.participants.length,
        checkedInCount: campaign.participants.filter((p) => p.checkedIn).length,
        participants:
          campaign.checkinMode !== "disabled"
            ? campaign.participants.map((p) => ({
                numero: p.numero,
                nome: p.nome,
                possuiAcompanhante: Boolean(p.possuiAcompanhante),
                nomeAcompanhante: p.possuiAcompanhante
                  ? p.nomeAcompanhante?.trim() || undefined
                  : undefined,
                checkedIn: p.checkedIn,
                checkedInAt: p.checkedInAt,
              }))
            : [],
      });
    } catch (err) {
      next(err);
    }
  });

  // Public check-in action
  app.post("/api/campaigns/:slug/checkin", async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const ipLimit = checkinIpRateLimiter.consume(ip);
      if (ipLimit.limited) {
        return sendRateLimited(res, ipLimit.retryAfterSec);
      }

      const existing = await store.getCampaignBySlug(req.params.slug);
      if (!existing) {
        return res.status(404).json({
          error: { code: "NOT_FOUND", message: "Campanha não encontrada." },
        });
      }

      if (existing.checkinMode === "disabled") {
        return res.status(403).json({
          error: {
            code: "CHECKIN_DISABLED",
            message: "O check-in por QR Code está desativado neste evento.",
          },
        });
      }

      const parsed = CheckinBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: {
            code: "INVALID_CHECKIN",
            message: parsed.error.issues[0]?.message ?? "Dados de check-in inválidos.",
          },
        });
      }

      const data = parsed.data;
      const targetKey =
        data.numero !== undefined
          ? `num:${data.numero}`
          : `name:${normalizeName(data.nome ?? "")}`;
      const targetLimit = checkinTargetRateLimiter.consume(`${ip}:${existing.slug}:${targetKey}`);
      if (targetLimit.limited) {
        return sendRateLimited(res, targetLimit.retryAfterSec);
      }

      // Idempotent fast-path: avoid acquiring the campaign write lock on repeated clicks
      const existingMatch = existing.participants.find((p) => {
        if (data.numero !== undefined && p.numero === data.numero) return true;
        if (data.nome && normalizeName(p.nome) === normalizeName(data.nome)) return true;
        return false;
      });
      if (existingMatch?.checkedIn) {
        return res.json({
          participant: {
            numero: existingMatch.numero,
            nome: existingMatch.nome,
            possuiAcompanhante: Boolean(existingMatch.possuiAcompanhante),
            nomeAcompanhante: existingMatch.possuiAcompanhante
              ? existingMatch.nomeAcompanhante?.trim() || undefined
              : undefined,
            alreadyCheckedIn: true,
            isNew: false,
            checkedInAt: existingMatch.checkedInAt,
          },
          checkedInCount: existing.participants.filter((p) => p.checkedIn).length,
          participantCount: existing.participants.length,
        });
      }
      let checkedParticipant: {
        numero: number;
        nome: string;
        possuiAcompanhante: boolean;
        nomeAcompanhante?: string;
        alreadyCheckedIn: boolean;
        isNew: boolean;
        checkedInAt?: string;
      } | null = null;
      let checkinError: { status: number; code: string; message: string } | null = null;
      const authUser = await getSessionUser(req, envResolver());
      const canCreateAvulso = Boolean(
        authUser && (authUser.role === "ADMIN" || authUser.role === "OPERADOR")
      );

      const updated = await store.updateCampaign(existing.slug, (current) => {
        const now = new Date().toISOString();

        // 1) Try matching an existing participant by numero or exact normalized name
        const targetIndex = current.participants.findIndex((p) => {
          if (data.numero !== undefined && p.numero === data.numero) return true;
          if (data.nome && normalizeName(p.nome) === normalizeName(data.nome)) return true;
          return false;
        });

        if (targetIndex >= 0) {
          const target = current.participants[targetIndex];
          const alreadyCheckedIn = Boolean(target.checkedIn);
          checkedParticipant = {
            numero: target.numero,
            nome: target.nome,
            possuiAcompanhante: Boolean(target.possuiAcompanhante),
            nomeAcompanhante: target.possuiAcompanhante
              ? target.nomeAcompanhante?.trim() || undefined
              : undefined,
            alreadyCheckedIn,
            isNew: false,
            checkedInAt: alreadyCheckedIn ? target.checkedInAt : now,
          };
          if (alreadyCheckedIn) return current;

          const nextParticipants = current.participants.slice();
          nextParticipants[targetIndex] = {
            ...target,
            checkedIn: true,
            checkedInAt: now,
          };
          return ensureAutoLuckyNumber({ ...current, participants: nextParticipants }, target.numero);
        }

        // 2) If not found in list, allow open registration only when mode is open_registration
        if (current.checkinMode !== "open_registration") {
          checkinError = {
            status: 404,
            code: "PARTICIPANT_NOT_FOUND",
            message: "Participante não encontrado na lista pré-cadastrada.",
          };
          return current;
        }

        // Creating a brand-new participant requires an authenticated ADMIN/OPERADOR session
        if (!canCreateAvulso) {
          checkinError = {
            status: authUser ? 403 : 401,
            code: authUser ? "FORBIDDEN" : "AUTH_REQUIRED",
            message: authUser
              ? "Acesso restrito aos perfis: ADMIN, OPERADOR."
              : "Faça login com sua conta institucional para cadastrar um novo servidor.",
          };
          return current;
        }

        if (!data.nome) {
          checkinError = {
            status: 400,
            code: "NAME_REQUIRED",
            message: "Informe seu nome para realizar a inscrição no evento.",
          };
          return current;
        }

        const nextNumero =
          current.participants.length === 0
            ? 1
            : Math.max(...current.participants.map((p) => p.numero)) + 1;

        const created = {
          numero: nextNumero,
          nome: data.nome.trim(),
          setor: data.setor?.trim() || undefined,
          cargo: data.cargo?.trim() || undefined,
          peso: 1,
          checkedIn: true,
          checkedInAt: now,
        };

        checkedParticipant = {
          numero: created.numero,
          nome: created.nome,
          possuiAcompanhante: false,
          alreadyCheckedIn: false,
          isNew: true,
          checkedInAt: now,
        };

        return {
          ...current,
          participants: [...current.participants, created],
        };
      });

      if (checkinError) {
        const errObj = checkinError as { status: number; code: string; message: string };
        return res.status(errObj.status).json({ error: { code: errObj.code, message: errObj.message } });
      }
      if (!updated || !checkedParticipant) {
        return res.status(404).json({ error: { code: "NOT_FOUND", message: "Campanha não encontrada." } });
      }

      const confirmed = checkedParticipant as {
        numero: number;
        nome: string;
        possuiAcompanhante: boolean;
        nomeAcompanhante?: string;
        alreadyCheckedIn: boolean;
        isNew: boolean;
        checkedInAt?: string;
      };

      const checkedInCount = updated.participants.filter((p) => p.checkedIn).length;
      if (!confirmed.alreadyCheckedIn) {
        wsHub?.broadcastCheckinAdded(updated.slug, {
          participantNumero: confirmed.numero,
          participantNome: confirmed.nome,
          checkedInCount,
          participantCount: updated.participants.length,
        });
        wsHub?.broadcastCampaignUpdated(updated);
      }

      return res.json({
        participant: confirmed,
        checkedInCount,
        participantCount: updated.participants.length,
      });
    } catch (err) {
      next(err);
    }
  });
}
