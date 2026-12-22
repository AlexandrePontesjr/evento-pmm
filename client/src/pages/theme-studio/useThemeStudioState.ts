import { useEffect, useState } from "react";
import { campaignApi, type PublicCampaign } from "@/lib/campaignApi";
import { useAuth } from "@/contexts/AuthContext";
import { applyThemeToDocument } from "@/contexts/CampaignContext";
import type { CampaignTemplate, CheckinMode, CustomAvatar, ThemePack } from "@shared/campaignSchema";
import { useToast } from "@/hooks/use-toast";
import { useThemeParticipantActions, useThemeSecurityActions } from "./useThemeStudioActions";

export type StudioTab = "identity" | "stage" | "prizes" | "participants" | "voice";

function useThemeCampaignDataLoader(slug: string, syncFromCampaign: (cmp: PublicCampaign) => void) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [customAvatars, setCustomAvatars] = useState<CustomAvatar[]>([]);
  const [templates, setTemplates] = useState<CampaignTemplate[]>([]);

  useEffect(() => {
    let active = true;
    campaignApi.getCampaign(slug)
      .then((res) => { if (active) syncFromCampaign(res.campaign); })
      .catch((err) => {
        if (!active) return;
        toast({ title: "Erro ao abrir configurações", description: err instanceof Error ? err.message : "Campanha não encontrada.", variant: "destructive" });
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    let active = true;
    campaignApi.listAvatars()
      .then((res) => { if (active) setCustomAvatars(res.avatars); })
      .catch(() => {});
    campaignApi.listTemplates()
      .then((res) => { if (active) setTemplates(res.templates); })
      .catch(() => {});
    return () => { active = false; };
  }, [slug]);

  return { loading, customAvatars, templates };
}

export function useThemeStudioState(slug: string) {
  const { loading: authLoading, authenticated, logout } = useAuth();
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null);
  const [draftTheme, setDraftTheme] = useState<ThemePack | null>(null);
  const [campaignName, setCampaignName] = useState("");
  const [checkinMode, setCheckinMode] = useState<CheckinMode>("pre_registered");
  const [requireCheckin, setRequireCheckin] = useState(false);
  const [allowRepeat, setAllowRepeat] = useState(false);

  const syncFromCampaign = (cmp: PublicCampaign) => {
    setCampaign(cmp); setDraftTheme(cmp.theme); setCampaignName(cmp.name);
    setCheckinMode(cmp.checkinMode); setRequireCheckin(cmp.requireCheckinForDraw);
    setAllowRepeat(cmp.allowRepeatWinners); applyThemeToDocument(cmp.theme);
  };

  const { loading, customAvatars, templates } = useThemeCampaignDataLoader(slug, syncFromCampaign);
  const security = useThemeSecurityActions({
    slug, campaign, draftTheme, setDraftTheme, campaignName, checkinMode,
    requireCheckin, allowRepeat, syncFromCampaign,
  });
  const participantActions = useThemeParticipantActions(slug, campaign, syncFromCampaign);

  useEffect(() => {
    if (draftTheme) applyThemeToDocument(draftTheme);
  }, [draftTheme]);

  return {
    authLoading, authenticated, logout, campaign, draftTheme, setDraftTheme, campaignName, setCampaignName,
    checkinMode, setCheckinMode, requireCheckin, setRequireCheckin, allowRepeat, setAllowRepeat,
    loading, customAvatars, templates, syncFromCampaign, security, participantActions,
  };
}
