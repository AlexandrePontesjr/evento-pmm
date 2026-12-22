import { useCallback, useEffect, useMemo, useState } from "react";
import type { CampaignSummary, CustomAvatar } from "@shared/campaignSchema";
import { DRAWS_PER_AVATAR, buildStagePatchFromLineup, resolveAvatarLineup } from "@/lib/avatarCatalog";
import { campaignApi, type PublicCampaign } from "@/lib/campaignApi";
import { useToast } from "@/hooks/use-toast";
import type { AvatarLineupSelection } from "./AvatarLineupSelector";

function getLineupFromCampaign(
  campaign: PublicCampaign,
  customAvatars: readonly CustomAvatar[]
): AvatarLineupSelection {
  const enabled = campaign.theme.stage.avatarMode !== "none";
  const resolved = resolveAvatarLineup(
    campaign.theme.stage,
    customAvatars,
    campaign.activeAvatarId
  );
  return {
    enabled,
    selectedIds: enabled ? resolved.map((a) => a.id) : [],
    drawsPerAvatar: campaign.theme.stage.drawsPerAvatar ?? DRAWS_PER_AVATAR,
  };
}

function hasLineupChanges(
  saved: AvatarLineupSelection | null,
  draft: AvatarLineupSelection
): boolean {
  if (!saved) return false;
  return (
    saved.enabled !== draft.enabled ||
    saved.drawsPerAvatar !== draft.drawsPerAvatar ||
    saved.selectedIds.join(",") !== draft.selectedIds.join(",")
  );
}

async function persistSchedulePatch(params: {
  campaign: PublicCampaign;
  draft: AvatarLineupSelection;
}): Promise<PublicCampaign | null> {
  const { campaign, draft } = params;
  const stagePatch = buildStagePatchFromLineup(
    draft.selectedIds,
    draft.drawsPerAvatar,
    draft.enabled
  );
  const res = await campaignApi.patchCampaign(campaign.slug, {
    activeAvatarId: stagePatch.activeAvatarId ?? null,
    theme: { ...campaign.theme, stage: { ...campaign.theme.stage, ...stagePatch } },
  });
  return res.campaign;
}

function useCampaignListSync(
  setCampaigns: React.Dispatch<React.SetStateAction<CampaignSummary[]>>,
  setSelectedSlug: React.Dispatch<React.SetStateAction<string>>,
  setLoading: React.Dispatch<React.SetStateAction<boolean>>
) {
  useEffect(() => {
    let active = true;
    campaignApi
      .listCampaigns()
      .then((res) => {
        if (!active) return;
        setCampaigns(res.campaigns);
        setSelectedSlug((cur) =>
          cur && res.campaigns.some((c) => c.slug === cur) ? cur : res.campaigns[0]?.slug ?? ""
        );
        if (res.campaigns.length === 0) setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setCampaigns, setSelectedSlug, setLoading]);
}

function useCampaignDetailLoader(
  selectedSlug: string,
  customAvatars: readonly CustomAvatar[],
  setCampaign: React.Dispatch<React.SetStateAction<PublicCampaign | null>>,
  setDraft: React.Dispatch<React.SetStateAction<AvatarLineupSelection>>,
  setLoading: React.Dispatch<React.SetStateAction<boolean>>
) {
  const { toast } = useToast();
  useEffect(() => {
    if (!selectedSlug) {
      setCampaign(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    campaignApi
      .getCampaign(selectedSlug)
      .then((res) => {
        if (!active) return;
        setCampaign(res.campaign);
        setDraft(getLineupFromCampaign(res.campaign, customAvatars));
      })
      .catch((err) => {
        if (!active) return;
        toast({
          title: "Erro ao carregar sorteio",
          description: err instanceof Error ? err.message : "Tente novamente.",
          variant: "destructive",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSlug, customAvatars, setCampaign, setDraft, setLoading, toast]);
}

function useScheduleSaveAction(params: {
  campaign: PublicCampaign | null;
  draft: AvatarLineupSelection;
  customAvatars: readonly CustomAvatar[];
  setCampaign: React.Dispatch<React.SetStateAction<PublicCampaign | null>>;
  setDraft: React.Dispatch<React.SetStateAction<AvatarLineupSelection>>;
}) {
  const { campaign, draft, customAvatars, setCampaign, setDraft } = params;
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const saveSchedule = useCallback(async (): Promise<boolean> => {
    if (!campaign) return false;
    setSaving(true);
    try {
      const updated = await persistSchedulePatch({
        campaign,
        draft,
      });
      if (!updated) return false;
      setCampaign(updated);
      setDraft(getLineupFromCampaign(updated, customAvatars));
      toast({
        title: "Escala sincronizada com o palco!",
        description: `Palco de "${campaign.name}" atualizado em tempo real.`,
      });
      return true;
    } catch (err) {
      toast({
        title: "Erro ao salvar escala no sorteio",
        description: err instanceof Error ? err.message : "Faça login para salvar.",
        variant: "destructive",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }, [campaign, customAvatars, draft, setCampaign, setDraft, toast]);

  return { saving, saveSchedule };
}

/** Manage active campaign avatar rotation/lineup draft and persistence. */
export function useAvatarEventSchedule(customAvatars: readonly CustomAvatar[]) {
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [selectedSlug, setSelectedSlug] = useState("");
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null);
  const [draft, setDraft] = useState<AvatarLineupSelection>({
    selectedIds: ["default", "secret"],
    drawsPerAvatar: DRAWS_PER_AVATAR,
    enabled: true,
  });
  const [loading, setLoading] = useState(true);

  useCampaignListSync(setCampaigns, setSelectedSlug, setLoading);
  useCampaignDetailLoader(selectedSlug, customAvatars, setCampaign, setDraft, setLoading);

  const savedSnapshot = useMemo(
    () => (campaign ? getLineupFromCampaign(campaign, customAvatars) : null),
    [campaign, customAvatars]
  );
  const hasChanges = hasLineupChanges(savedSnapshot, draft);
  const resetDraft = useCallback(() => {
    if (savedSnapshot) setDraft(savedSnapshot);
  }, [savedSnapshot]);

  const { saving, saveSchedule } = useScheduleSaveAction({
    campaign,
    draft,
    customAvatars,
    setCampaign,
    setDraft,
  });

  return {
    campaigns,
    selectedSlug,
    setSelectedSlug,
    campaign,
    draft,
    setDraft,
    savedSnapshot,
    loading,
    saving,
    hasChanges,
    resetDraft,
    saveSchedule,
  };
}
