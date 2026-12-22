import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import type { AvatarJob, CustomAvatar } from "@shared/campaignSchema";
import { campaignApi, type AvatarCapabilities } from "@/lib/campaignApi";
import { useToast } from "@/hooks/use-toast";

export type CreateAvatarMode = "photo" | "direct" | "glb";

export function isAvatarJobActive(job: AvatarJob | null): boolean {
  if (!job) return false;
  return (
    job.status === "awaiting_2d" ||
    job.status === "generating_3d" ||
    job.status === "rigging" ||
    job.status === "downloading"
  );
}

function resolveDefaultMode(capabilities: AvatarCapabilities | null): CreateAvatarMode {
  if (!capabilities) return "photo";
  if (!capabilities.geminiConfigured && !capabilities.tripoConfigured) return "glb";
  if (!capabilities.geminiConfigured && capabilities.tripoConfigured) return "direct";
  return "photo";
}

function readPhotoAsDataUrl(
  file: File,
  onReady: (dataUrl: string, mime: "image/png" | "image/jpeg" | "image/webp") => void
) {
  const reader = new FileReader();
  reader.onload = () => {
    onReady(
      String(reader.result ?? ""),
      file.type as "image/png" | "image/jpeg" | "image/webp"
    );
  };
  reader.readAsDataURL(file);
}

function useAvatarJobPolling(
  currentJob: AvatarJob | null,
  setCurrentJob: React.Dispatch<React.SetStateAction<AvatarJob | null>>,
  onCompleted: (avatar: CustomAvatar) => Promise<void> | void
) {
  const { toast } = useToast();
  const jobId = currentJob?.id;
  const active = isAvatarJobActive(currentJob);

  useEffect(() => {
    if (!jobId || !active) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const res = await campaignApi.getGlobalAvatarJob(jobId);
        if (cancelled) return;
        setCurrentJob(res.job);
        if (res.job.status === "completed" && res.job.avatar) {
          await onCompleted(res.job.avatar);
          toast({
            title: "Avatar 3D criado com sucesso!",
            description: `${res.job.avatar.displayName} foi salvo na biblioteca global.`,
          });
        } else if (res.job.status === "failed") {
          toast({
            title: "Falha ao gerar Avatar 3D",
            description: res.job.error || "Tente novamente ou suba um .glb pronto.",
            variant: "destructive",
          });
        }
      } catch {
        // Retry on next polling interval
      }
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [jobId, active, onCompleted, setCurrentJob, toast]);
}

function useAvatarFileInputs(setDisplayName: React.Dispatch<React.SetStateAction<string>>) {
  const { toast } = useToast();
  const [sourcePreviewDataUrl, setSourcePreviewDataUrl] = useState("");
  const [sourceMimeType, setSourceMimeType] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const [selectedGlbFile, setSelectedGlbFile] = useState<File | null>(null);

  const handlePhotoChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        toast({ title: "Formato não suportado", description: "Envie PNG, JPG ou WEBP (até 5MB).", variant: "destructive" });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast({ title: "Foto muito grande", description: "O limite para a foto é de 5MB.", variant: "destructive" });
        return;
      }
      readPhotoAsDataUrl(file, (url, mime) => {
        setSourcePreviewDataUrl(url);
        setSourceMimeType(mime);
        setDisplayName((cur) => (cur.trim() ? cur : file.name.replace(/\.[^.]+$/, "").slice(0, 60)));
      });
    },
    [setDisplayName, toast]
  );

  const handleGlbFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0] ?? null;
      setSelectedGlbFile(file);
      if (file) {
        setDisplayName((cur) => (cur.trim() ? cur : file.name.replace(/\.glb$/i, "").slice(0, 60)));
      }
    },
    [setDisplayName]
  );

  return {
    sourcePreviewDataUrl, setSourcePreviewDataUrl, sourceMimeType,
    selectedGlbFile, setSelectedGlbFile, handlePhotoChange, handleGlbFileChange,
  };
}

function useStylizeActions(params: {
  displayName: string;
  voiceSlot: "default" | "secret" | "renato" | "beatriz";
  customVoiceId: string;
  styleHint: string;
  sourcePreviewDataUrl: string;
  sourceMimeType: "image/png" | "image/jpeg" | "image/webp";
  currentJob: AvatarJob | null;
  setCurrentJob: React.Dispatch<React.SetStateAction<AvatarJob | null>>;
}) {
  const { toast } = useToast();
  const [isStylizing, setIsStylizing] = useState(false);

  const generate2DPreview = useCallback(async () => {
    if (!params.sourcePreviewDataUrl) { toast({ title: "Selecione uma foto primeiro", variant: "destructive" }); return; }
    if (!params.displayName.trim()) { toast({ title: "Dê um nome ao avatar", variant: "destructive" }); return; }
    setIsStylizing(true);
    try {
      const res = await campaignApi.stylizeGlobalAvatar({
        displayName: params.displayName.trim(),
        base64Data: params.sourcePreviewDataUrl,
        mimeType: params.sourceMimeType,
        voiceSlot: params.voiceSlot,
        customVoiceId: params.customVoiceId.trim() || undefined,
        styleHint: params.styleHint.trim() || undefined,
      });
      params.setCurrentJob(res.job);
      toast({ title: "Prévia 2D gerada!", description: "Revise o resultado em A-pose e aprove para gerar o 3D." });
    } catch (err) {
      toast({ title: "Não foi possível estilizar a foto", description: err instanceof Error ? err.message : "Verifique a chave Gemini.", variant: "destructive" });
    } finally { setIsStylizing(false); }
  }, [params, toast]);

  const regenerate2DPreview = useCallback(async () => {
    if (!params.currentJob) return;
    setIsStylizing(true);
    try {
      const res = await campaignApi.regenerateGlobalAvatar2D(params.currentJob.id, params.styleHint.trim() || undefined);
      params.setCurrentJob(res.job);
      toast({ title: "Nova prévia 2D gerada!" });
    } catch (err) {
      toast({ title: "Erro ao regenerar prévia 2D", description: err instanceof Error ? err.message : "Tente novamente.", variant: "destructive" });
    } finally { setIsStylizing(false); }
  }, [params, toast]);

  return { isStylizing, generate2DPreview, regenerate2DPreview };
}

function useThreeDActions(params: {
  displayName: string;
  voiceSlot: "default" | "secret" | "renato" | "beatriz";
  customVoiceId: string;
  sourcePreviewDataUrl: string;
  sourceMimeType: "image/png" | "image/jpeg" | "image/webp";
  currentJob: AvatarJob | null;
  setCurrentJob: React.Dispatch<React.SetStateAction<AvatarJob | null>>;
}) {
  const { toast } = useToast();
  const [isStarting3D, setIsStarting3D] = useState(false);

  const approveAndGenerate3D = useCallback(async () => {
    if (!params.currentJob) return;
    setIsStarting3D(true);
    try {
      const res = await campaignApi.generateGlobalAvatar3D(params.currentJob.id);
      params.setCurrentJob(res.job);
      toast({ title: "Geração 3D + Rig Mixamo iniciada!", description: "Leva cerca de 1 a 3 minutos." });
    } catch (err) {
      toast({ title: "Não foi possível iniciar o 3D", description: err instanceof Error ? err.message : "Verifique a chave Tripo.", variant: "destructive" });
    } finally { setIsStarting3D(false); }
  }, [params, toast]);

  const generateDirect3D = useCallback(async () => {
    if (!params.sourcePreviewDataUrl) { toast({ title: "Selecione uma imagem 2D primeiro", variant: "destructive" }); return; }
    if (!params.displayName.trim()) { toast({ title: "Dê um nome ao avatar", variant: "destructive" }); return; }
    setIsStarting3D(true);
    try {
      const res = await campaignApi.generateGlobalAvatar3DDirect({
        displayName: params.displayName.trim(),
        base64Data: params.sourcePreviewDataUrl,
        mimeType: params.sourceMimeType,
        voiceSlot: params.voiceSlot,
        customVoiceId: params.customVoiceId.trim() || undefined,
      });
      params.setCurrentJob(res.job);
      toast({ title: "Geração 3D direta iniciada!", description: "Reconstrução 3D + Rig Mixamo em andamento." });
    } catch (err) {
      toast({ title: "Não foi possível iniciar o 3D direto", description: err instanceof Error ? err.message : "Verifique a chave Tripo.", variant: "destructive" });
    } finally { setIsStarting3D(false); }
  }, [params, toast]);

  return { isStarting3D, approveAndGenerate3D, generateDirect3D };
}

function useGlbUploadAction(params: {
  selectedGlbFile: File | null;
  displayName: string;
  voiceSlot: "default" | "secret" | "renato" | "beatriz";
  customVoiceId: string;
  onAvatarCreated: (avatar: CustomAvatar) => Promise<void> | void;
  resetForm: () => void;
  onUploadCompleted?: () => void;
}) {
  const { toast } = useToast();
  const [isUploadingGlb, setIsUploadingGlb] = useState(false);

  const uploadGlb = useCallback(async () => {
    if (!params.selectedGlbFile) { toast({ title: "Selecione um arquivo .glb", variant: "destructive" }); return; }
    const finalName = params.displayName.trim() || params.selectedGlbFile.name.replace(/\.glb$/i, "").slice(0, 60);
    if (!finalName) { toast({ title: "Informe o nome do avatar", variant: "destructive" }); return; }
    if (params.selectedGlbFile.size > 25 * 1024 * 1024) {
      toast({ title: "Arquivo acima de 25MB", description: "Reduza as texturas antes de enviar.", variant: "destructive" });
      return;
    }
    setIsUploadingGlb(true);
    try {
      const res = await campaignApi.uploadGlobalAvatarGlb(params.selectedGlbFile, {
        displayName: finalName,
        voiceSlot: params.voiceSlot,
        customVoiceId: params.customVoiceId.trim() || undefined,
      });
      await params.onAvatarCreated(res.avatar);
      params.resetForm();
      params.onUploadCompleted?.();
      toast({
        title: `Avatar "${res.avatar.displayName}" salvo na biblioteca!`,
        description: res.inspection.hasEmbeddedAnimations
          ? "Animações embutidas detectadas."
          : res.inspection.hasMixamoRig
            ? `Rig Mixamo (${res.inspection.mixamoBoneCount} ossos) pronto para tempo real.`
            : "Modelo .glb importado.",
      });
    } catch (err) {
      toast({ title: "Erro ao importar .glb", description: err instanceof Error ? err.message : "Arquivo .glb inválido.", variant: "destructive" });
    } finally { setIsUploadingGlb(false); }
  }, [params, toast]);

  return { isUploadingGlb, uploadGlb };
}

/** Persistent avatar creation state supporting Photo+AI, Direct 2D->3D, and .GLB upload. */
export function useAvatarCreationFlow(params: {
  capabilities: AvatarCapabilities | null;
  onAvatarCreated: (avatar: CustomAvatar) => Promise<void> | void;
  onUploadCompleted?: () => void;
}) {
  const { capabilities, onAvatarCreated, onUploadCompleted } = params;
  const [mode, setMode] = useState<CreateAvatarMode>(() => resolveDefaultMode(capabilities));
  const [displayName, setDisplayName] = useState("");
  const [voiceSlot, setVoiceSlot] = useState<"default" | "secret" | "renato" | "beatriz">("default");
  const [customVoiceId, setCustomVoiceId] = useState("");
  const [styleHint, setStyleHint] = useState("");
  const [currentJob, setCurrentJob] = useState<AvatarJob | null>(null);
  const files = useAvatarFileInputs(setDisplayName);

  useEffect(() => {
    if (!currentJob && capabilities && !capabilities.geminiConfigured) setMode(resolveDefaultMode(capabilities));
  }, [capabilities, currentJob]);

  useAvatarJobPolling(currentJob, setCurrentJob, onAvatarCreated);

  const resetForm = useCallback(() => {
    setDisplayName(""); setVoiceSlot("default"); setCustomVoiceId(""); setStyleHint("");
    files.setSourcePreviewDataUrl(""); files.setSelectedGlbFile(null); setCurrentJob(null);
  }, [files]);

  const shared = { displayName, voiceSlot, customVoiceId, sourcePreviewDataUrl: files.sourcePreviewDataUrl, sourceMimeType: files.sourceMimeType, currentJob, setCurrentJob };
  const stylize = useStylizeActions({ ...shared, styleHint });
  const threeD = useThreeDActions(shared);
  const glb = useGlbUploadAction({ selectedGlbFile: files.selectedGlbFile, displayName, voiceSlot, customVoiceId, onAvatarCreated, resetForm, onUploadCompleted });

  return {
    mode, setMode, displayName, setDisplayName, voiceSlot, setVoiceSlot,
    customVoiceId, setCustomVoiceId, styleHint, setStyleHint,
    sourcePreviewDataUrl: files.sourcePreviewDataUrl, selectedGlbFile: files.selectedGlbFile,
    currentJob, hasActiveJob: isAvatarJobActive(currentJob),
    handlePhotoChange: files.handlePhotoChange, handleGlbFileChange: files.handleGlbFileChange,
    resetForm, ...stylize, ...threeD, ...glb,
  };
}
