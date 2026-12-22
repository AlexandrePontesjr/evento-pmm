import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { campaignApi } from "@/lib/campaignApi";
import { resetThemeToDefault } from "@/contexts/CampaignContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import {
  findCheckinDuplicateSuggestions,
  searchCheckinByName,
  type CheckinInfoState,
  type CheckinParticipantItem,
  type ConfirmedTicketState,
  type MobileTab,
  type StatusFilter,
} from "./checkinHelpers";
import { resolveSavedDeviceTicket, saveDeviceCheckin } from "./checkinDeviceStorage";

type ToastFn = ReturnType<typeof useToast>["toast"];

function mergeConfirmedParticipantIntoInfo(
  prev: CheckinInfoState | null,
  res: { participant: ConfirmedTicketState & { checkedInAt?: string }; checkedInCount: number; participantCount: number }
): CheckinInfoState | null {
  if (!prev) return prev;
  const idx = prev.participants.findIndex((p) => p.numero === res.participant.numero);
  const next = prev.participants.slice();
  const checkedInAt = res.participant.checkedInAt ?? new Date().toISOString();
  if (idx >= 0) {
    next[idx] = {
      ...next[idx],
      possuiAcompanhante: res.participant.possuiAcompanhante,
      nomeAcompanhante: res.participant.nomeAcompanhante,
      checkedIn: true,
      checkedInAt,
    };
  } else {
    next.push({
      numero: res.participant.numero,
      nome: res.participant.nome,
      possuiAcompanhante: res.participant.possuiAcompanhante,
      nomeAcompanhante: res.participant.nomeAcompanhante,
      checkedIn: true,
      checkedInAt,
    });
  }
  return { ...prev, participants: next, checkedInCount: res.checkedInCount, participantCount: res.participantCount };
}

function useCheckinDataLoader(slug: string, setInfo: React.Dispatch<React.SetStateAction<CheckinInfoState | null>>) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    campaignApi.getCheckinInfo(slug)
      .then((res) => { if (active) { setInfo(res); setErrorMsg(null); } })
      .catch((err) => { if (active) setErrorMsg(err instanceof Error ? err.message : "Evento não encontrado."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug, setInfo]);

  return { loading, errorMsg, setErrorMsg };
}

async function submitOpenRegistrationCheckin(params: {
  slug: string; openNome: string; openSetor: string; openCargo: string;
  isAddUnlocked: boolean; toast: ToastFn;
  setSubmittingNew: (v: boolean) => void;
  setPinError: (v: string | null) => void;
  onSuccess: (res: Parameters<typeof mergeConfirmedParticipantIntoInfo>[1]) => void;
}) {
  if (params.openNome.trim().length < 2) { params.toast({ title: "Informe o nome completo", variant: "destructive" }); return; }
  if (!params.isAddUnlocked) {
    params.setPinError("Faça login com sua conta institucional (ADMIN/OPERADOR) para cadastrar um novo servidor.");
    return;
  }
  params.setSubmittingNew(true);
  try {
    const res = await campaignApi.submitCheckin(params.slug, {
      nome: params.openNome.trim(), setor: params.openSetor.trim() || undefined, cargo: params.openCargo.trim() || undefined,
    });
    params.onSuccess(res);
  } catch (err) {
    params.toast({ title: "Erro ao adicionar servidor", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
  } finally {
    params.setSubmittingNew(false);
  }
}

async function submitConfirmExistingCheckin(params: {
  slug: string; numero: number; toast: ToastFn;
  setConfirmingNumero: (v: number | null) => void;
  applyResult: (res: Parameters<typeof mergeConfirmedParticipantIntoInfo>[1]) => void;
}): Promise<boolean> {
  params.setConfirmingNumero(params.numero);
  try {
    const res = await campaignApi.submitCheckin(params.slug, { numero: params.numero });
    params.applyResult(res);
    params.toast({
      title: res.participant.alreadyCheckedIn ? "Presença já confirmada" : "Presença confirmada!",
      description: res.participant.nome,
    });
    return true;
  } catch (err) {
    params.toast({ title: "Erro no check-in", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    return false;
  } finally {
    params.setConfirmingNumero(null);
  }
}

function useCheckinFormFields() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [mobileTab, setMobileTab] = useState<MobileTab>("list");
  const [openNome, setOpenNome] = useState("");
  const [openSetor, setOpenSetor] = useState("");
  const [openCargo, setOpenCargo] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [submittingNew, setSubmittingNew] = useState(false);
  const [confirmingNumero, setConfirmingNumero] = useState<number | null>(null);
  const [confirmedTicket, setConfirmedTicket] = useState<ConfirmedTicketState | null>(null);
  const [savedDeviceTicket, setSavedDeviceTicket] = useState<ConfirmedTicketState | null>(null);
  const [pendingConfirmPerson, setPendingConfirmPerson] = useState<CheckinParticipantItem | null>(null);
  const [showAddPanel, setShowAddPanel] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);
  const confirmInFlightRef = useRef(false);
  const registerInFlightRef = useRef(false);
  return {
    search, setSearch, statusFilter, setStatusFilter, mobileTab, setMobileTab,
    openNome, setOpenNome, openSetor, setOpenSetor, openCargo, setOpenCargo,
    pinInput, setPinInput, verifyingPin, setVerifyingPin, pinError, setPinError,
    submittingNew, setSubmittingNew, confirmingNumero, setConfirmingNumero,
    confirmedTicket, setConfirmedTicket, savedDeviceTicket, setSavedDeviceTicket,
    pendingConfirmPerson, setPendingConfirmPerson, showAddPanel, setShowAddPanel,
    nameInputRef, pinInputRef, confirmInFlightRef, registerInFlightRef,
  };
}

function applyConfirmedCheckinResult(
  slug: string,
  f: ReturnType<typeof useCheckinFormFields>,
  setInfo: React.Dispatch<React.SetStateAction<CheckinInfoState | null>>,
  res: Parameters<typeof mergeConfirmedParticipantIntoInfo>[1]
) {
  const checkedInAt = res.participant.checkedInAt ?? new Date().toISOString();
  saveDeviceCheckin(slug, { ...res.participant, checkedInAt });
  f.setSavedDeviceTicket({ ...res.participant, alreadyCheckedIn: true, checkedInAt, fromSavedDevice: true });
  f.setConfirmedTicket({ ...res.participant, checkedInAt });
  setInfo((prev) => mergeConfirmedParticipantIntoInfo(prev, res));
}

function createCheckinHandlers(params: {
  slug: string; toast: ToastFn; info: CheckinInfoState | null;
  isAddUnlocked: boolean;
  f: ReturnType<typeof useCheckinFormFields>;
  setInfo: React.Dispatch<React.SetStateAction<CheckinInfoState | null>>;
}) {
  const { slug, toast, isAddUnlocked, f, setInfo } = params;
  const applyResult = (res: Parameters<typeof mergeConfirmedParticipantIntoInfo>[1]) =>
    applyConfirmedCheckinResult(slug, f, setInfo, res);

  return {
    handleConfirmExisting: async (numero: number) => {
      if (f.confirmInFlightRef.current) return;
      f.confirmInFlightRef.current = true;
      try {
        const ok = await submitConfirmExistingCheckin({ slug, numero, toast, setConfirmingNumero: f.setConfirmingNumero, applyResult });
        if (ok) { f.setPendingConfirmPerson(null); f.setSearch(""); }
      } finally { f.confirmInFlightRef.current = false; }
    },
    handleUnlockPin: (e: FormEvent) => {
      e.preventDefault();
      window.location.href = "/login";
    },
    handleLockPin: () => {
      // no-op: auth is now managed via session logout
    },
    handleOpenRegistration: async (e: FormEvent) => {
      e.preventDefault();
      if (f.registerInFlightRef.current) return;
      f.registerInFlightRef.current = true;
      try {
        await submitOpenRegistrationCheckin({
          slug, openNome: f.openNome, openSetor: f.openSetor, openCargo: f.openCargo, isAddUnlocked, toast,
          setSubmittingNew: f.setSubmittingNew, setPinError: f.setPinError,
          onSuccess: (res) => {
            applyResult(res); f.setOpenNome(""); f.setOpenSetor(""); f.setOpenCargo(""); f.setMobileTab("list"); f.setShowAddPanel(false); f.setSearch("");
            toast({ title: res.participant.isNew ? "Servidor adicionado e confirmado!" : res.participant.alreadyCheckedIn ? "Servidor já estava confirmado" : "Presença confirmada!", description: res.participant.nome });
          },
        });
      } finally { f.registerInFlightRef.current = false; }
    },
    handleQuickAddFromSearch: () => {
      const prefill = f.search.trim();
      if (prefill && !/^\d+$/.test(prefill)) f.setOpenNome(prefill);
      f.setMobileTab("add"); f.setShowAddPanel(true);
      window.setTimeout(() => (isAddUnlocked ? f.nameInputRef : f.pinInputRef).current?.focus(), 60);
    },
  };
}

export function useCheckinState(slug: string) {
  const { toast } = useToast();
  const { authenticated, hasRole } = useAuth();
  const [info, setInfo] = useState<CheckinInfoState | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    resetThemeToDefault();
  }, []);

  const f = useCheckinFormFields();
  const core = useCheckinDataLoader(slug, setInfo);
  const initializedDeviceRef = useRef<string | null>(null);

  useEffect(() => {
    if (!info || initializedDeviceRef.current === slug) return;
    initializedDeviceRef.current = slug;
    const restored = resolveSavedDeviceTicket(slug, info.participants);
    f.setSavedDeviceTicket(restored);
    if (restored) f.setConfirmedTicket(restored);
  }, [slug, info, f.setSavedDeviceTicket, f.setConfirmedTicket]);

  const canAddNew = info?.checkinMode === "open_registration";
  const isAddUnlocked = authenticated && hasRole("ADMIN", "OPERADOR");
  const requiresPinForNew = !isAddUnlocked;
  const nameMatches = useMemo(() => (info ? searchCheckinByName(info.participants, f.search) : []), [info, f.search]);
  const duplicateSuggestions = useMemo(() => (info && canAddNew ? findCheckinDuplicateSuggestions(info.participants, f.openNome) : []), [info, canAddNew, f.openNome]);

  const loadInfo = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try { const res = await campaignApi.getCheckinInfo(slug); setInfo(res); core.setErrorMsg(null); }
    catch (err) {
      if (!info) core.setErrorMsg(err instanceof Error ? err.message : "Evento não encontrado.");
      else toast({ title: "Erro ao atualizar lista", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    } finally { setRefreshing(false); }
  }, [slug, info, toast, core.setErrorMsg]);

  const handlers = createCheckinHandlers({ slug, toast, info, isAddUnlocked, f, setInfo });
  return { ...f, loading: core.loading, refreshing, errorMsg: core.errorMsg, info, canAddNew, requiresPinForNew, isAddUnlocked, nameMatches, duplicateSuggestions, loadInfo, ...handlers };
}
