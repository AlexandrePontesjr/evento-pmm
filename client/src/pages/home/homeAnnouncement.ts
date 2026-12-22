import type { Participant } from "@/components/FileUpload";
import type { PublicCampaign } from "@/lib/campaignApi";
import {
  DRAWS_PER_AVATAR,
  getNextLineupAvatarId,
  resolveStageAvatarFromLineup,
  shouldRotateAvatar,
  type StageAvatarConfig,
} from "@/lib/avatarCatalog";
import { interpolateAnnouncementTemplate, type DrawRecord, type Prize, type ThemePack } from "@shared/campaignSchema";

function resolveAnnouncementMode(voiceForDraw: string, tone: ThemePack["voice"]["tone"]): "angry" | "message" | "affectionate" | "festive" {
  if (voiceForDraw === "secret") return "angry";
  if (tone === "institutional") return "message";
  if (tone === "affectionate") return "affectionate";
  return "festive";
}

export function buildDrawAnnouncementConfig(params: {
  chosen: Participant; draw?: DrawRecord; theme: ThemePack; avatarConfig: StageAvatarConfig;
  avatarLineup: readonly StageAvatarConfig[]; drawsPerAvatar?: number; drawsWithCurrentAvatar: number;
  campaign: PublicCampaign | null; activePrize: Prize | null; showPrizeDisplay?: boolean;
}) {
  const { chosen, draw, theme, avatarConfig, avatarLineup, drawsPerAvatar = DRAWS_PER_AVATAR, drawsWithCurrentAvatar, campaign, activePrize, showPrizeDisplay = true } = params;
  let targetAvatar = avatarConfig;
  let nextAvatar: string | null = null;
  if (avatarLineup.length > 1 && shouldRotateAvatar(drawsWithCurrentAvatar, drawsPerAvatar)) {
    nextAvatar = getNextLineupAvatarId(avatarConfig.id, avatarLineup);
    targetAvatar = resolveStageAvatarFromLineup(nextAvatar, avatarLineup) ?? avatarConfig;
  }
  const useAvatarVoice = avatarLineup.length > 1 || targetAvatar.isCustom || targetAvatar.voice !== "default";
  const voiceForDraw = useAvatarVoice ? targetAvatar.voice : theme.voice.voiceSlot;
  const customVoiceIdForDraw = targetAvatar.customVoiceId || theme.voice.customVoiceId;
  const fullParticipant = campaign?.participants.find((p) => p.numero === chosen.numero);
  const prizeTitle = showPrizeDisplay ? (draw?.prizeTitle ?? activePrize?.title) : undefined;
  const sponsorName = showPrizeDisplay ? (draw?.sponsorName ?? activePrize?.sponsorName) : undefined;
  const templates = theme.voice.announcementTemplates;
  const pickedTpl = templates[Math.floor(Math.random() * templates.length)] || "Parabéns, {{nome}}! Você ganhou {{premio}}!";
  let scriptOverride = interpolateAnnouncementTemplate(pickedTpl, {
    nome: fullParticipant?.pronuncia?.trim() || chosen.nome,
    premio: prizeTitle,
    setor: fullParticipant?.setor ?? draw?.participantSetor,
    patrocinador: sponsorName,
    evento: campaign?.name || theme.branding.eventTitle,
  });
  if (sponsorName && !scriptOverride.includes(sponsorName)) scriptOverride = `${scriptOverride} Oferecimento de ${sponsorName}!`;
  return { scriptOverride, modeOverride: resolveAnnouncementMode(voiceForDraw, theme.voice.tone), voiceForDraw, customVoiceIdForDraw, nextAvatar };
}
