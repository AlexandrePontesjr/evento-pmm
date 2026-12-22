import { useState, type ChangeEvent } from "react";
import { campaignApi, type PublicCampaign } from "@/lib/campaignApi";
import type { CheckinMode, ThemePack } from "@shared/campaignSchema";
import { useToast } from "@/hooks/use-toast";
import { parsePastedParticipants } from "./participantParser";

type ToastFn = ReturnType<typeof useToast>["toast"];

interface SecurityActionParams {
  slug: string;
  campaign: PublicCampaign | null;
  draftTheme: ThemePack | null;
  setDraftTheme: (theme: ThemePack) => void;
  campaignName: string;
  checkinMode: CheckinMode;
  requireCheckin: boolean;
  allowRepeat: boolean;
  syncFromCampaign: (cmp: PublicCampaign) => void;
}

async function runSaveThemeCampaign(params: SecurityActionParams, setSaving: (v: boolean) => void, toast: ToastFn) {
  if (!params.draftTheme || !params.campaign) return;
  setSaving(true);
  try {
    const res = await campaignApi.patchCampaign(params.slug, {
      name: params.campaignName.trim() || params.campaign.name,
      checkinMode: params.checkinMode,
      requireCheckinForDraw: params.requireCheckin,
      allowRepeatWinners: params.allowRepeat,
      activeAvatarId: params.draftTheme.stage.avatarMode === "custom" ? params.draftTheme.stage.activeAvatarId ?? null : null,
      theme: params.draftTheme,
    });
    params.syncFromCampaign(res.campaign);
    toast({ title: "Alterações salvas!", description: "O telão conectado foi atualizado em tempo real." });
  } catch (err) {
    toast({ title: "Erro ao salvar", description: err instanceof Error ? err.message : "Verifique os dados.", variant: "destructive" });
  } finally {
    setSaving(false);
  }
}

async function runPromoteTemplate(
  params: SecurityActionParams,
  tpl: { tplName: string; tplDesc: string; tplTags: string; reset: () => void; setIsPromoting: (v: boolean) => void },
  toast: ToastFn
) {
  if (!tpl.tplName.trim()) { toast({ title: "Dê um nome ao template", variant: "destructive" }); return; }
  tpl.setIsPromoting(true);
  try {
    await campaignApi.promoteTemplate(params.slug, {
      name: tpl.tplName.trim(),
      description: tpl.tplDesc.trim() || `Template criado a partir de ${params.campaignName}`,
      tags: tpl.tplTags.split(",").map((t) => t.trim()).filter(Boolean),
    });
    tpl.reset();
    toast({ title: "Template salvo na biblioteca!", description: "Agora qualquer novo evento pode reutilizar este visual e prêmios." });
  } catch (err) {
    toast({ title: "Erro ao salvar template", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
  } finally {
    tpl.setIsPromoting(false);
  }
}

export function useThemeSecurityActions(params: SecurityActionParams) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplTags, setTplTags] = useState("");
  const [isPromoting, setIsPromoting] = useState(false);

  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !params.draftTheme) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const uploaded = await campaignApi.uploadAsset(params.slug, String(reader.result ?? ""), file.type);
        params.setDraftTheme({ ...params.draftTheme!, branding: { ...params.draftTheme!.branding, logoUrl: uploaded.asset.url } });
        toast({ title: "Logo enviado!", description: "Clique em Salvar para publicar no telão." });
      } catch (err) {
        toast({ title: "Erro ao enviar logo", description: err instanceof Error ? err.message : "Tente PNG/JPG/WEBP/SVG até 5MB.", variant: "destructive" });
      }
    };
    reader.readAsDataURL(file);
  };

  return {
    saving, tplName, setTplName,
    tplDesc, setTplDesc, tplTags, setTplTags, isPromoting, handleLogoUpload,
    handleSaveThemeAndSettings: () => runSaveThemeCampaign(params, setSaving, toast),
    handlePromoteTemplate: () => runPromoteTemplate(params, {
      tplName, tplDesc, tplTags, setIsPromoting, reset: () => { setTplName(""); setTplDesc(""); setTplTags(""); },
    }, toast),
  };
}

async function runImportPasted(
  slug: string, campaign: PublicCampaign | null, rawPaste: string,
  replaceAll: boolean, onClear: () => void, syncFromCampaign: (cmp: PublicCampaign) => void, toast: ToastFn
) {
  if (!campaign || rawPaste.trim().length < 2) return;
  const startNum = replaceAll ? 1 : campaign.participants.length > 0 ? Math.max(...campaign.participants.map((p) => p.numero)) + 1 : 1;
  const parsed = parsePastedParticipants(rawPaste, startNum);
  if (parsed.length === 0) { toast({ title: "Nenhum participante encontrado no texto", variant: "destructive" }); return; }
  const merged = replaceAll ? parsed : [...campaign.participants, ...parsed];
  try {
    const res = await campaignApi.replaceParticipants(slug, merged, replaceAll);
    syncFromCampaign(res.campaign);
    onClear();
    toast({ title: `${parsed.length} participantes importados!`, description: `Total atual: ${res.campaign.participants.length}` });
  } catch (err) {
    toast({ title: "Erro ao importar lista", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
  }
}

function readParticipantCsvFile(
  e: ChangeEvent<HTMLInputElement>,
  setRawPaste: (v: string) => void,
  toast: ToastFn,
  onLoaded?: () => void
) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    setRawPaste(String(reader.result ?? "").replace(/^\uFEFF/, ""));
    onLoaded?.();
    toast({ title: `Arquivo "${file.name}" carregado`, description: "Revise a prévia e clique em Adicionar ou Substituir." });
  };
  reader.onerror = () => toast({ title: "Erro ao ler arquivo", variant: "destructive" });
  reader.readAsText(file);
  e.target.value = "";
}

export function useThemeParticipantActions(slug: string, campaign: PublicCampaign | null, syncFromCampaign: (c: PublicCampaign) => void) {
  const { toast } = useToast();
  const [rawPaste, setRawPaste] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualSetor, setManualSetor] = useState("");
  const [manualPeso, setManualPeso] = useState(1);
  const [manualPronuncia, setManualPronuncia] = useState("");

  const handleAddManualParticipant = async () => {
    if (!manualName.trim()) return;
    try {
      const res = await campaignApi.addParticipant(slug, {
        nome: manualName.trim(), setor: manualSetor.trim() || undefined,
        peso: Math.max(1, Math.min(20, manualPeso)), pronuncia: manualPronuncia.trim() || undefined,
      });
      syncFromCampaign(res.campaign);
      setManualName(""); setManualSetor(""); setManualPeso(1); setManualPronuncia("");
      toast({ title: "Participante adicionado!" });
    } catch (err) {
      toast({ title: "Erro ao adicionar", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    }
  };

  return {
    rawPaste, setRawPaste, manualName, setManualName, manualSetor, setManualSetor,
    manualPeso, setManualPeso, manualPronuncia, setManualPronuncia,
    handleLoadParticipantFile: (e: ChangeEvent<HTMLInputElement>, onLoaded?: () => void) =>
      readParticipantCsvFile(e, setRawPaste, toast, onLoaded),
    handleImportPasted: (replaceAll: boolean) => runImportPasted(slug, campaign, rawPaste, replaceAll, () => setRawPaste(""), syncFromCampaign, toast),
    handleAddManualParticipant,
    handleRemoveParticipant: async (numero: number) => {
      const res = await campaignApi.removeParticipant(slug, numero);
      syncFromCampaign(res.campaign);
    },
  };
}
