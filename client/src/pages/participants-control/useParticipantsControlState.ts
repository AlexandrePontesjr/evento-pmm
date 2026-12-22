import { useCallback, useEffect, useMemo, useState } from "react";
import { campaignApi, type PublicCampaign } from "@/lib/campaignApi";
import { useCampaignSocket } from "@/hooks/use-campaign-socket";
import { useToast } from "@/hooks/use-toast";
import type { CampaignParticipant } from "@shared/campaignSchema";
import type { StatusFilter } from "../checkin/checkinHelpers";
import {
  CONTROL_PAGE_SIZE,
  computeParticipantStats,
  extractDistinctSectors,
  filterAndSortControlParticipants,
} from "./participantsControlHelpers";

export interface AddParticipantDraft {
  nome: string;
  setor?: string;
  cargo?: string;
  pronuncia?: string;
  peso: number;
  checkedIn: boolean;
}

type ToastFn = ReturnType<typeof useToast>["toast"];

function useParticipantLoader(slug: string, enabled: boolean, toast: ToastFn) {
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCampaign = useCallback(async (showSpinner = false) => {
    if (!enabled) return;
    if (showSpinner) setRefreshing(true);
    try {
      const res = await campaignApi.getCampaign(slug);
      setCampaign(res.campaign);
    } catch (err) {
      toast({
        title: "Erro ao carregar participantes",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [slug, enabled, toast]);

  useEffect(() => {
    if (enabled) void loadCampaign(false);
  }, [enabled, loadCampaign]);

  return { campaign, setCampaign, loading, refreshing, loadCampaign };
}

async function runTogglePresence(
  slug: string,
  p: CampaignParticipant,
  setCampaign: (c: PublicCampaign) => void,
  setBusyNumero: (n: number | null) => void,
  toast: ToastFn
) {
  const nextCheckedIn = !p.checkedIn;
  setBusyNumero(p.numero);
  try {
    const res = await campaignApi.updateParticipant(slug, p.numero, { checkedIn: nextCheckedIn });
    setCampaign(res.campaign);
    toast({ title: nextCheckedIn ? "Presença confirmada!" : "Presença desmarcada", description: p.nome });
  } catch (err) {
    toast({ title: "Erro ao atualizar presença", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
  } finally {
    setBusyNumero(null);
  }
}

async function runAddParticipant(
  slug: string,
  draft: AddParticipantDraft,
  setCampaign: (c: PublicCampaign) => void,
  setAdding: (v: boolean) => void,
  toast: ToastFn
): Promise<boolean> {
  setAdding(true);
  try {
    const res = await campaignApi.addParticipant(slug, {
      nome: draft.nome.trim(),
      setor: draft.setor?.trim() || undefined,
      cargo: draft.cargo?.trim() || undefined,
      pronuncia: draft.pronuncia?.trim() || undefined,
      peso: Math.max(1, Math.min(20, draft.peso)),
      checkedIn: draft.checkedIn,
    });
    setCampaign(res.campaign);
    toast({ title: draft.checkedIn ? "Participante adicionado e confirmado!" : "Participante adicionado!", description: draft.nome.trim() });
    return true;
  } catch (err) {
    toast({ title: "Erro ao adicionar", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    return false;
  } finally {
    setAdding(false);
  }
}

async function runRemoveParticipant(
  slug: string,
  p: CampaignParticipant,
  setCampaign: (c: PublicCampaign) => void,
  setBusyNumero: (n: number | null) => void,
  toast: ToastFn
) {
  setBusyNumero(p.numero);
  try {
    const res = await campaignApi.removeParticipant(slug, p.numero);
    setCampaign(res.campaign);
    toast({ title: "Participante removido", description: p.nome });
  } catch (err) {
    toast({ title: "Erro ao remover", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
  } finally {
    setBusyNumero(null);
  }
}

function useParticipantMutations(
  slug: string,
  setCampaign: (c: PublicCampaign) => void,
  toast: ToastFn
) {
  const [busyNumero, setBusyNumero] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  const togglePresence = useCallback(
    (p: CampaignParticipant) => runTogglePresence(slug, p, setCampaign, setBusyNumero, toast),
    [slug, setCampaign, toast]
  );
  const addParticipant = useCallback(
    (draft: AddParticipantDraft) => runAddParticipant(slug, draft, setCampaign, setAdding, toast),
    [slug, setCampaign, toast]
  );
  const removeParticipant = useCallback(
    (p: CampaignParticipant) => runRemoveParticipant(slug, p, setCampaign, setBusyNumero, toast),
    [slug, setCampaign, toast]
  );

  return { busyNumero, adding, togglePresence, addParticipant, removeParticipant };
}

export function useParticipantsControlState(slug: string, enabled: boolean) {
  const { toast } = useToast();
  const { campaign, setCampaign, loading, refreshing, loadCampaign } = useParticipantLoader(slug, enabled, toast);
  const mutations = useParticipantMutations(slug, setCampaign, toast);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sectorFilter, setSectorFilter] = useState("all");
  const [visibleLimit, setVisibleLimit] = useState(CONTROL_PAGE_SIZE);

  useEffect(() => {
    setVisibleLimit(CONTROL_PAGE_SIZE);
  }, [query, statusFilter, sectorFilter, slug]);

  const { status: wsStatus } = useCampaignSocket({
    slug,
    role: "operator",
    enabled: enabled && Boolean(campaign),
    onCampaignSync: (synced) => setCampaign(synced),
    onCheckinAdded: (payload) => {
      toast({ title: "Check-in ao vivo", description: `#${payload.participantNumero} ${payload.participantNome}` });
    },
  });

  const participants = campaign?.participants ?? [];
  const stats = useMemo(() => computeParticipantStats(participants), [participants]);
  const sectors = useMemo(() => extractDistinctSectors(participants), [participants]);
  const filtered = useMemo(
    () => filterAndSortControlParticipants(participants, { query, statusFilter, sectorFilter }),
    [participants, query, statusFilter, sectorFilter]
  );
  const visible = useMemo(() => filtered.slice(0, visibleLimit), [filtered, visibleLimit]);
  const remaining = Math.max(0, filtered.length - visible.length);

  return {
    campaign, setCampaign, loading, refreshing, wsStatus, loadCampaign,
    query, setQuery, statusFilter, setStatusFilter, sectorFilter, setSectorFilter,
    stats, sectors, participants, filtered, visible, remaining,
    showMore: () => setVisibleLimit((prev) => prev + CONTROL_PAGE_SIZE),
    clearFilters: () => { setQuery(""); setStatusFilter("all"); setSectorFilter("all"); },
    ...mutations,
  };
}
