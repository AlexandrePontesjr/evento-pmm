import { useMemo, useState, type ChangeEvent } from "react";
import { campaignApi, type PublicCampaign } from "@/lib/campaignApi";
import {
  PRIZE_GROUP_DEFAULT_COLORS,
  normalizePrizeGroupName,
  parsePastedPrizes,
  type Prize,
  type PrizeGroup,
  type PrizeTier,
} from "@shared/campaignSchema";
import { useToast } from "@/hooks/use-toast";
import type { ParsedPrizePreview, QueueSection, QueueSectionEntry } from "./prizeStudioTypes";

function buildGroupedQueueSections(prizes: Prize[], orderedGroups: PrizeGroup[], groupById: Map<string, PrizeGroup>): QueueSection[] {
  const prizeIndexById = new Map<string, number>();
  prizes.forEach((p, idx) => prizeIndexById.set(p.id, idx));
  const sections: QueueSection[] = orderedGroups.map((group) => ({
    key: group.id, group, prizes: prizes.filter((p) => p.groupId === group.id).map((prize) => ({ prize, globalIndex: prizeIndexById.get(prize.id) ?? 0 })),
  }));
  const ungrouped = prizes.filter((p) => !p.groupId || !groupById.has(p.groupId)).map((prize) => ({ prize, globalIndex: prizeIndexById.get(prize.id) ?? 0 }));
  if (ungrouped.length > 0 || orderedGroups.length === 0) sections.push({ key: "__ungrouped__", group: null, prizes: ungrouped });
  return sections;
}

export function usePrizeDerivedData(campaign: PublicCampaign, rawPrizePaste: string, queueFilterGroupId: string) {
  const orderedGroups = useMemo(() => [...(campaign.prizeGroups ?? [])].sort((a, b) => a.order - b.order), [campaign.prizeGroups]);
  const groupById = useMemo(() => new Map(orderedGroups.map((g) => [g.id, g])), [orderedGroups]);
  const parsedPreview: ParsedPrizePreview = useMemo(() => {
    if (!rawPrizePaste.trim()) return { items: [], totalUnits: 0, newGroupNames: [] };
    const items = parsePastedPrizes(rawPrizePaste);
    const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
    const existingNorm = new Set(orderedGroups.map((g) => normalizePrizeGroupName(g.name)));
    const seenNew = new Set<string>();
    const newGroupNames: string[] = [];
    for (const item of items) {
      if (!item.groupName) continue;
      const norm = normalizePrizeGroupName(item.groupName);
      if (!existingNorm.has(norm) && !seenNew.has(norm)) { seenNew.add(norm); newGroupNames.push(item.groupName); }
    }
    return { items, totalUnits, newGroupNames };
  }, [rawPrizePaste, orderedGroups]);

  const totalPrizeUnits = useMemo(() => campaign.prizes.reduce((sum, p) => sum + p.quantity, 0), [campaign.prizes]);
  const groupedQueueSections = useMemo(() => buildGroupedQueueSections(campaign.prizes, orderedGroups, groupById), [campaign.prizes, orderedGroups, groupById]);
  const visibleSections = useMemo(() => (queueFilterGroupId === "all" ? groupedQueueSections : groupedQueueSections.filter((s) => s.key === queueFilterGroupId)), [groupedQueueSections, queueFilterGroupId]);
  return { orderedGroups, groupById, parsedPreview, totalPrizeUnits, groupedQueueSections, visibleSections };
}

type ToastFn = ReturnType<typeof useToast>["toast"];

async function runPrizeBulkImport(params: {
  slug: string; pin: string; parsedPreview: ParsedPrizePreview; replaceAll: boolean;
  importDefaultGroupId: string; importDefaultTier: PrizeTier; onCampaignUpdated: (c: PublicCampaign) => void;
  setRawPrizePaste: (v: string) => void; setIsImporting: (v: boolean) => void; toast: ToastFn;
}) {
  params.setIsImporting(true);
  try {
    const res = await campaignApi.bulkImportPrizes(params.slug, {
      prizes: params.parsedPreview.items.map((item) => ({
        title: item.title, quantity: item.quantity, groupName: item.groupName, sponsorName: item.sponsorName,
        eligibilityFilter: item.sector ? { sector: item.sector } : undefined,
      })),
      mode: params.replaceAll ? "replace" : "append",
      defaultGroupId: params.importDefaultGroupId || undefined,
      defaultTier: params.importDefaultTier,
    }, params.pin || undefined);
    params.onCampaignUpdated(res.campaign);
    params.setRawPrizePaste("");
    params.toast({
      title: `${res.importedCount} prêmio(s) importado(s)!`,
      description: res.createdGroupCount > 0 ? `${res.createdGroupCount} grupo(s) novo(s) criado(s) automaticamente.` : `Total na fila: ${res.campaign.prizes.length} prêmio(s).`,
    });
  } catch (err) {
    params.toast({ title: "Erro ao importar lista de prêmios", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
  } finally {
    params.setIsImporting(false);
  }
}

export function usePrizeBulkImportActions(slug: string, pin: string, orderedGroups: PrizeGroup[], onCampaignUpdated: (c: PublicCampaign) => void) {
  const { toast } = useToast();
  const [rawPrizePaste, setRawPrizePaste] = useState("");
  const [importDefaultGroupId, setImportDefaultGroupId] = useState("");
  const [importDefaultTier, setImportDefaultTier] = useState<PrizeTier>("standard");
  const [isImporting, setIsImporting] = useState(false);

  const handleLoadPrizeFile = (e: ChangeEvent<HTMLInputElement>, onLoaded?: () => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawPrizePaste(String(reader.result ?? "").replace(/^\uFEFF/, ""));
      onLoaded?.();
      toast({ title: `Arquivo "${file.name}" carregado`, description: "Revise a prévia e clique em Adicionar ou Substituir." });
    };
    reader.onerror = () => toast({ title: "Erro ao ler arquivo", variant: "destructive" });
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleImportPrizes = async (parsedPreview: ParsedPrizePreview, replaceAll: boolean) => {
    if (parsedPreview.items.length === 0 || isImporting) {
      toast({ title: "Nenhum prêmio válido encontrado na lista", variant: "destructive" });
      return;
    }
    await runPrizeBulkImport({
      slug, pin, parsedPreview, replaceAll, importDefaultGroupId, importDefaultTier,
      onCampaignUpdated, setRawPrizePaste, setIsImporting, toast,
    });
  };

  return {
    rawPrizePaste, setRawPrizePaste, importDefaultGroupId, setImportDefaultGroupId,
    importDefaultTier, setImportDefaultTier, isImporting, handleLoadPrizeFile, handleImportPrizes, groupCount: orderedGroups.length,
  };
}

async function runGroupMutation<T>(fn: () => Promise<T>, errorTitle: string, toast: ToastFn, onSuccess?: (val: T) => void) {
  try {
    const result = await fn();
    onSuccess?.(result);
  } catch (err) {
    toast({ title: errorTitle, description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
  }
}

function resetGroupDraft(setName: (v: string) => void, setColor: (v: string) => void, setTier: (v: PrizeTier) => void, len: number) {
  setName("");
  setColor(PRIZE_GROUP_DEFAULT_COLORS[len % PRIZE_GROUP_DEFAULT_COLORS.length]);
  setTier("standard");
}

export function usePrizeGroupActions(
  slug: string, pin: string, orderedGroups: PrizeGroup[], onCampaignUpdated: (c: PublicCampaign) => void, onGroupDeleted?: (id: string) => void
) {
  const { toast } = useToast();
  const [groupNameInput, setGroupNameInput] = useState("");
  const [groupColorInput, setGroupColorInput] = useState<string>(PRIZE_GROUP_DEFAULT_COLORS[0]);
  const [groupTierInput, setGroupTierInput] = useState<PrizeTier>("standard");
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState("");
  const [editGroupColor, setEditGroupColor] = useState<string>(PRIZE_GROUP_DEFAULT_COLORS[0]);
  const [editGroupTier, setEditGroupTier] = useState<PrizeTier>("standard");

  const handleCreateGroup = () => !groupNameInput.trim() ? Promise.resolve() : runGroupMutation(
    () => campaignApi.addPrizeGroup(slug, { name: groupNameInput.trim(), color: groupColorInput, defaultTier: groupTierInput }, pin || undefined),
    "Erro ao criar grupo", toast, (res) => {
      onCampaignUpdated(res.campaign);
      resetGroupDraft(setGroupNameInput, setGroupColorInput, setGroupTierInput, res.campaign.prizeGroups?.length ?? 0);
      toast({ title: `Grupo "${res.group.name}" criado!` });
    }
  );
  const handleSaveEditGroup = () => !editingGroupId || !editGroupName.trim() ? Promise.resolve() : runGroupMutation(
    () => campaignApi.updatePrizeGroup(slug, editingGroupId, { name: editGroupName.trim(), color: editGroupColor, defaultTier: editGroupTier }, pin || undefined),
    "Erro ao atualizar grupo", toast, (res) => { onCampaignUpdated(res.campaign); setEditingGroupId(null); toast({ title: "Grupo atualizado!" }); }
  );
  const handleMoveGroup = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= orderedGroups.length) return Promise.resolve();
    const ids = orderedGroups.map((g) => g.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    return runGroupMutation(() => campaignApi.reorderPrizeGroups(slug, ids, pin || undefined), "Erro ao reordenar grupos", toast, (res) => onCampaignUpdated(res.campaign));
  };
  const handleDeleteGroup = (group: PrizeGroup) => runGroupMutation(
    () => campaignApi.deletePrizeGroup(slug, group.id, pin || undefined), "Erro ao remover grupo", toast,
    (res) => { onCampaignUpdated(res.campaign); onGroupDeleted?.(group.id); toast({ title: `Grupo "${group.name}" removido`, description: "Os prêmios desse grupo foram movidos para Sem grupo." }); }
  );
  const startEditGroup = (group: PrizeGroup) => {
    setEditingGroupId(group.id); setEditGroupName(group.name);
    setEditGroupColor(group.color ?? PRIZE_GROUP_DEFAULT_COLORS[0]); setEditGroupTier(group.defaultTier);
  };
  return {
    groupNameInput, setGroupNameInput, groupColorInput, setGroupColorInput, groupTierInput, setGroupTierInput,
    editingGroupId, setEditingGroupId, editGroupName, setEditGroupName, editGroupColor, setEditGroupColor,
    editGroupTier, setEditGroupTier, startEditGroup, handleCreateGroup, handleSaveEditGroup, handleMoveGroup, handleDeleteGroup,
  };
}

export function usePrizeItemActions(slug: string, pin: string, prizes: Prize[], onCampaignUpdated: (c: PublicCampaign) => void) {
  const { toast } = useToast();
  const [prizeTitle, setPrizeTitle] = useState("");
  const [prizeDesc, setPrizeDesc] = useState("");
  const [prizeTier, setPrizeTier] = useState<PrizeTier>("standard");
  const [prizeGroupId, setPrizeGroupId] = useState("");
  const [prizeQty, setPrizeQty] = useState(1);
  const [prizeSponsor, setPrizeSponsor] = useState("");
  const [prizeSector, setPrizeSector] = useState("");

  const handleAddPrize = () => {
    if (!prizeTitle.trim()) return Promise.resolve();
    return runGroupMutation(() => campaignApi.addPrize(slug, {
      title: prizeTitle.trim(), description: prizeDesc.trim() || undefined, tier: prizeTier,
      groupId: prizeGroupId || undefined, quantity: Math.max(1, Math.min(500, prizeQty)),
      sponsorName: prizeSponsor.trim() || undefined, eligibilityFilter: prizeSector.trim() ? { sector: prizeSector.trim() } : undefined,
    }, pin || undefined), "Erro ao adicionar prêmio", toast, (res) => {
      onCampaignUpdated(res.campaign); setPrizeTitle(""); setPrizeDesc(""); setPrizeQty(1); setPrizeSponsor(""); setPrizeSector("");
      toast({ title: "Prêmio adicionado!" });
    });
  };

  const handleMovePrizeWithinGroup = (sectionPrizes: QueueSectionEntry[], localIndex: number, direction: -1 | 1) => {
    const targetLocal = localIndex + direction;
    if (targetLocal < 0 || targetLocal >= sectionPrizes.length) return Promise.resolve();
    const ids = prizes.map((p) => p.id);
    const fromIdx = sectionPrizes[localIndex].globalIndex;
    const toIdx = sectionPrizes[targetLocal].globalIndex;
    [ids[fromIdx], ids[toIdx]] = [ids[toIdx], ids[fromIdx]];
    return runGroupMutation(() => campaignApi.reorderPrizes(slug, ids, pin || undefined), "Erro ao reordenar prêmio", toast, (res) => onCampaignUpdated(res.campaign));
  };

  const handleChangePrizeGroup = (prize: Prize, nextGroupId: string) =>
    runGroupMutation(() => campaignApi.updatePrize(slug, prize.id, { groupId: nextGroupId || null }, pin || undefined), "Erro ao mover prêmio de grupo", toast, (res) => onCampaignUpdated(res.campaign));

  const handleChangePrizeQty = (prize: Prize, delta: number) => {
    const nextQty = Math.max(1, Math.min(500, prize.quantity + delta));
    if (nextQty === prize.quantity) return Promise.resolve();
    return runGroupMutation(() => campaignApi.updatePrize(slug, prize.id, { quantity: nextQty }, pin || undefined), "Erro ao atualizar quantidade", toast, (res) => onCampaignUpdated(res.campaign));
  };

  const handleDeletePrize = (prizeId: string) =>
    runGroupMutation(() => campaignApi.deletePrize(slug, prizeId, pin || undefined), "Erro ao remover prêmio", toast, (res) => { onCampaignUpdated(res.campaign); toast({ title: "Prêmio removido" }); });

  return {
    prizeTitle, setPrizeTitle, prizeDesc, setPrizeDesc, prizeTier, setPrizeTier, prizeGroupId, setPrizeGroupId,
    prizeQty, setPrizeQty, prizeSponsor, setPrizeSponsor, prizeSector, setPrizeSector,
    handleAddPrize, handleMovePrizeWithinGroup, handleChangePrizeGroup, handleChangePrizeQty, handleDeletePrize,
  };
}
