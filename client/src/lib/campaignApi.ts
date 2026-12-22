import type {
  AvatarJob,
  Campaign,
  CampaignParticipant,
  CampaignSummary,
  CampaignTemplate,
  CustomAvatar,
  DrawRecord,
  EventPresetId,
  PartialCampaignModules,
  Prize,
  PrizeEligibilityFilter,
  PrizeGroup,
  PrizeTier,
  ThemePack,
} from "@shared/campaignSchema";
import { withBase } from "./basePath";

export interface AvatarCapabilities {
  geminiConfigured: boolean;
  geminiMessage?: string;
  tripoConfigured: boolean;
  directGlbUpload: boolean;
  styleReferenceAvailable: boolean;
}

export interface GlbInspectionSummary {
  valid: true;
  bytes: number;
  nodeCount: number;
  mixamoBoneCount: number;
  hasMixamoRig: boolean;
  hasSkeletonNodes: boolean;
  animationNames: string[];
  hasEmbeddedAnimations: boolean;
  morphTargets: string[];
}

export type PublicCampaign = Campaign;

export interface ImportacaoLogItem {
  idImportacaoLog: number;
  nome: string;
  cpf: string;
  matricula: string;
  setor: string;
  cargo: string;
  telefone: string;
  situacao: string;
}

export interface ImportFromLogResult {
  addedCount: number;
  skippedCount: number;
  added: CampaignParticipant[];
  campaign: PublicCampaign;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(
  url: string,
  options: RequestInit & { pin?: string } = {}
): Promise<T> {
  const { pin: _ignoredPin, headers, ...rest } = options;
  const mergedHeaders: Record<string, string> = {
    ...(rest.body ? { "Content-Type": "application/json" } : {}),
    ...(headers as Record<string, string> | undefined),
  };

  const res = await fetch(withBase(url), {
    credentials: "same-origin",
    ...rest,
    headers: mergedHeaders,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = payload?.error ?? {};
    throw new ApiError(
      res.status,
      err.code || "HTTP_ERROR",
      err.message || payload?.message || `Erro HTTP ${res.status}`
    );
  }
  return payload as T;
}

export const campaignApi = {
  listCampaigns: () => apiFetch<{ campaigns: CampaignSummary[] }>("/api/campaigns"),

  listTemplates: () => apiFetch<{ templates: CampaignTemplate[] }>("/api/templates"),

  getCampaign: (slug: string) =>
    apiFetch<{ campaign: PublicCampaign }>(`/api/campaigns/${encodeURIComponent(slug)}`),

  createCampaign: (body: {
    name: string;
    slug?: string;
    description?: string;
    eventDate?: string;
    eventLocation?: string;
    maxCapacity?: number;
    presetId?: EventPresetId;
    modules?: PartialCampaignModules;
    checkinMode?: "disabled" | "pre_registered" | "open_registration";
    requireCheckinForDraw?: boolean;
    allowRepeatWinners?: boolean;
    showPrizeDisplay?: boolean;
    showStageControls?: boolean;
    templateId?: string;
    theme?: ThemePack;
    prizes?: Prize[];
  }) =>
    apiFetch<{ campaign: PublicCampaign; summary: CampaignSummary }>("/api/campaigns", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  patchCampaign: (
    slug: string,
    body: Partial<{
      name: string;
      description: string;
      eventDate: string | null;
      eventLocation: string | null;
      maxCapacity: number | null;
      presetId: EventPresetId;
      modules: PartialCampaignModules;
      status: "draft" | "live" | "finished";
      checkinMode: "disabled" | "pre_registered" | "open_registration";
      requireCheckinForDraw: boolean;
      allowRepeatWinners: boolean;
      showPrizeDisplay: boolean;
      showStageControls: boolean;
      activePrizeId: string | null;
      activeAvatarId: string | null;
      theme: ThemePack;
    }>,
    _pin?: string
  ) =>
    apiFetch<{ campaign: PublicCampaign }>(`/api/campaigns/${encodeURIComponent(slug)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  deleteCampaign: (slug: string, pin?: string) =>
    apiFetch<{ deleted: boolean }>(`/api/campaigns/${encodeURIComponent(slug)}`, {
      method: "DELETE",
      pin,
    }),

  uploadAsset: (slug: string, base64Data: string, mimeType: string, pin?: string) =>
    apiFetch<{ asset: { url: string; filename: string; mimeType: string; bytes: number } }>(
      `/api/campaigns/${encodeURIComponent(slug)}/assets`,
      {
        method: "POST",
        body: JSON.stringify({ base64Data, mimeType }),
        pin,
      }
    ),

  replaceParticipants: (
    slug: string,
    participants: CampaignParticipant[],
    resetDraws = false,
    pin?: string
  ) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/participants`,
      {
        method: "PUT",
        body: JSON.stringify({ participants, resetDraws }),
        pin,
      }
    ),

  addParticipant: (
    slug: string,
    participant: Omit<CampaignParticipant, "numero" | "checkedIn"> & {
      numero?: number;
      checkedIn?: boolean;
    },
    pin?: string
  ) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/participants`,
      {
        method: "POST",
        body: JSON.stringify(participant),
        pin,
      }
    ),

  updateParticipant: (
    slug: string,
    numero: number,
    patch: {
      nome?: string;
      setor?: string;
      cargo?: string;
      peso?: number;
      pronuncia?: string;
      checkedIn?: boolean;
    },
    pin?: string
  ) =>
    apiFetch<{ participant: CampaignParticipant; campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/participants/${numero}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
        pin,
      }
    ),

  removeParticipant: (slug: string, numero: number, pin?: string) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/participants/${numero}`,
      {
        method: "DELETE",
        pin,
      }
    ),

  searchImportacaoLog: (
    params: { q: string; onlyActive?: boolean; limit?: number },
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams({ q: params.q.trim() });
    if (params.onlyActive !== undefined) {
      query.set("onlyActive", String(params.onlyActive));
    }
    if (params.limit !== undefined) {
      query.set("limit", String(params.limit));
    }
    return apiFetch<{ items: ImportacaoLogItem[] }>(
      `/api/importacao-log/search?${query.toString()}`,
      { signal }
    );
  },

  importParticipantsFromLog: (
    slug: string,
    body: { idImportacaoLogList: number[]; checkedIn?: boolean }
  ) =>
    apiFetch<ImportFromLogResult>(
      `/api/campaigns/${encodeURIComponent(slug)}/participants/import-from-log`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),

  bulkImportPrizes: (
    slug: string,
    body: {
      prizes: Array<{
        id?: string;
        title: string;
        description?: string;
        tier?: PrizeTier;
        groupId?: string;
        groupName?: string;
        quantity: number;
        sponsorName?: string;
        eligibilityFilter?: PrizeEligibilityFilter;
      }>;
      mode?: "append" | "replace";
      defaultGroupId?: string;
      defaultTier?: PrizeTier;
    },
    pin?: string
  ) =>
    apiFetch<{ importedCount: number; createdGroupCount: number; campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prizes`,
      {
        method: "PUT",
        body: JSON.stringify(body),
        pin,
      }
    ),

  addPrize: (
    slug: string,
    prize: Omit<Prize, "id" | "order"> & { id?: string; order?: number; setAsActive?: boolean },
    pin?: string
  ) =>
    apiFetch<{ prize: Prize; campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prizes`,
      {
        method: "POST",
        body: JSON.stringify(prize),
        pin,
      }
    ),

  updatePrize: (
    slug: string,
    prizeId: string,
    patch: Omit<Partial<Prize>, "groupId"> & { groupId?: string | null },
    pin?: string
  ) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prizes/${encodeURIComponent(prizeId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
        pin,
      }
    ),

  reorderPrizes: (slug: string, orderedIds: string[], pin?: string) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prizes/reorder`,
      {
        method: "PUT",
        body: JSON.stringify({ orderedIds }),
        pin,
      }
    ),

  deletePrize: (slug: string, prizeId: string, pin?: string) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prizes/${encodeURIComponent(prizeId)}`,
      {
        method: "DELETE",
        pin,
      }
    ),

  addPrizeGroup: (
    slug: string,
    group: { name: string; color?: string; defaultTier?: PrizeTier; order?: number },
    pin?: string
  ) =>
    apiFetch<{ group: PrizeGroup; campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prize-groups`,
      {
        method: "POST",
        body: JSON.stringify(group),
        pin,
      }
    ),

  updatePrizeGroup: (
    slug: string,
    groupId: string,
    patch: { name?: string; color?: string | null; defaultTier?: PrizeTier; order?: number },
    pin?: string
  ) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prize-groups/${encodeURIComponent(groupId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
        pin,
      }
    ),

  reorderPrizeGroups: (slug: string, orderedIds: string[], pin?: string) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prize-groups/reorder`,
      {
        method: "PUT",
        body: JSON.stringify({ orderedIds }),
        pin,
      }
    ),

  deletePrizeGroup: (slug: string, groupId: string, pin?: string) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/prize-groups/${encodeURIComponent(groupId)}`,
      {
        method: "DELETE",
        pin,
      }
    ),

  executeDraw: (slug: string, prizeId?: string, pin?: string) =>
    apiFetch<{ draw: DrawRecord; campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/draws`,
      {
        method: "POST",
        body: JSON.stringify({ prizeId }),
        pin,
      }
    ),

  markDrawAbsent: (slug: string, drawId: string, pin?: string) =>
    apiFetch<{ draw: DrawRecord; campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/draws/${encodeURIComponent(drawId)}/absent`,
      {
        method: "POST",
        pin,
      }
    ),

  resetCampaign: (slug: string, clearParticipants = false, pin?: string) =>
    apiFetch<{ campaign: PublicCampaign }>(
      `/api/campaigns/${encodeURIComponent(slug)}/reset`,
      {
        method: "POST",
        body: JSON.stringify({ clearParticipants }),
        pin,
      }
    ),

  promoteTemplate: (
    slug: string,
    body: { name: string; description: string; tags: string[] },
    pin?: string
  ) =>
    apiFetch<{ template: CampaignTemplate }>(
      `/api/campaigns/${encodeURIComponent(slug)}/promote-template`,
      {
        method: "POST",
        body: JSON.stringify(body),
        pin,
      }
    ),

  getCheckinInfo: (slug: string) =>
    apiFetch<{
      slug: string;
      name: string;
      checkinMode: "disabled" | "pre_registered" | "open_registration";
      uiStyle?: ThemePack["stage"]["uiStyle"];
      branding: ThemePack["branding"];
      palette: ThemePack["palette"];
      participantCount: number;
      checkedInCount: number;
      participants: Array<{
        numero: number;
        nome: string;
        setor?: string;
        cargo?: string;
        possuiAcompanhante?: boolean;
        nomeAcompanhante?: string;
        checkedIn: boolean;
        checkedInAt?: string;
      }>;
    }>(`/api/campaigns/${encodeURIComponent(slug)}/checkin-info`),

  submitCheckin: (
    slug: string,
    body: { numero?: number; nome?: string; setor?: string; cargo?: string },
    pin?: string
  ) =>
    apiFetch<{
      participant: {
        numero: number;
        nome: string;
        setor?: string;
        cargo?: string;
        possuiAcompanhante?: boolean;
        nomeAcompanhante?: string;
        alreadyCheckedIn: boolean;
        isNew?: boolean;
        checkedInAt?: string;
      };
      checkedInCount: number;
      participantCount: number;
    }>(`/api/campaigns/${encodeURIComponent(slug)}/checkin`, {
      method: "POST",
      body: JSON.stringify(body),
      pin,
    }),

  // --- Global 3D Avatar Library & Creator Pipeline ---

  listAvatars: () =>
    apiFetch<{ avatars: CustomAvatar[]; capabilities: AvatarCapabilities }>("/api/avatars"),

  stylizeAvatar: (
    slug: string,
    body: {
      displayName: string;
      base64Data: string;
      mimeType: "image/png" | "image/jpeg" | "image/webp";
      voiceSlot?: "default" | "secret" | "renato" | "beatriz";
      customVoiceId?: string;
      styleHint?: string;
    },
    pin?: string
  ) =>
    apiFetch<{ job: AvatarJob }>(
      `/api/campaigns/${encodeURIComponent(slug)}/avatars/stylize`,
      {
        method: "POST",
        body: JSON.stringify(body),
        pin,
      }
    ),

  regenerateAvatar2D: (slug: string, jobId: string, styleHint?: string, pin?: string) =>
    apiFetch<{ job: AvatarJob }>(
      `/api/campaigns/${encodeURIComponent(slug)}/avatars/jobs/${encodeURIComponent(jobId)}/regenerate-2d`,
      {
        method: "POST",
        body: JSON.stringify({ styleHint }),
        pin,
      }
    ),

  generateAvatar3D: (slug: string, jobId: string, pin?: string) =>
    apiFetch<{ job: AvatarJob }>(
      `/api/campaigns/${encodeURIComponent(slug)}/avatars/jobs/${encodeURIComponent(jobId)}/generate-3d`,
      {
        method: "POST",
        pin,
      }
    ),

  generateAvatar3DDirect: (
    slug: string,
    body: {
      displayName: string;
      base64Data: string;
      mimeType: "image/png" | "image/jpeg" | "image/webp";
      voiceSlot?: "default" | "secret" | "renato" | "beatriz";
      customVoiceId?: string;
    },
    pin?: string
  ) =>
    apiFetch<{ job: AvatarJob }>(
      `/api/campaigns/${encodeURIComponent(slug)}/avatars/generate-3d-direct`,
      {
        method: "POST",
        body: JSON.stringify(body),
        pin,
      }
    ),

  getAvatarJob: (slug: string, jobId: string) =>
    apiFetch<{ job: AvatarJob }>(
      `/api/campaigns/${encodeURIComponent(slug)}/avatars/jobs/${encodeURIComponent(jobId)}`
    ),

  uploadAvatarGlb: async (
    slug: string,
    file: File,
    meta: {
      displayName: string;
      voiceSlot?: "default" | "secret" | "renato" | "beatriz";
      customVoiceId?: string;
    },
    pin?: string
  ): Promise<{ avatar: CustomAvatar; inspection: GlbInspectionSummary }> => {
    const query = new URLSearchParams({
      displayName: meta.displayName,
      voiceSlot: meta.voiceSlot ?? "default",
    });
    if (meta.customVoiceId?.trim()) {
      query.set("customVoiceId", meta.customVoiceId.trim());
    }

    const headers: Record<string, string> = {
      "Content-Type": "model/gltf-binary",
    };
    if (pin) {
      headers["X-Operator-Pin"] = pin;
    }

    const res = await fetch(
      withBase(`/api/campaigns/${encodeURIComponent(slug)}/avatars/upload-glb?${query.toString()}`),
      {
        method: "POST",
        headers,
        body: file,
      }
    );

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = payload?.error ?? {};
      throw new ApiError(
        res.status,
        err.code || "HTTP_ERROR",
        err.message || payload?.message || `Erro HTTP ${res.status}`
      );
    }
    return payload as { avatar: CustomAvatar; inspection: GlbInspectionSummary };
  },

  deleteAvatar: (slug: string, avatarId: string, pin?: string) =>
    apiFetch<{ deleted: boolean; avatars: CustomAvatar[] }>(
      `/api/campaigns/${encodeURIComponent(slug)}/avatars/${encodeURIComponent(avatarId)}`,
      {
        method: "DELETE",
        pin,
      }
    ),

  stylizeGlobalAvatar: (body: {
    displayName: string;
    base64Data: string;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    voiceSlot?: "default" | "secret" | "renato" | "beatriz";
    customVoiceId?: string;
    styleHint?: string;
  }) =>
    apiFetch<{ job: AvatarJob }>("/api/avatars/stylize", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  regenerateGlobalAvatar2D: (jobId: string, styleHint?: string) =>
    apiFetch<{ job: AvatarJob }>(
      `/api/avatars/jobs/${encodeURIComponent(jobId)}/regenerate-2d`,
      {
        method: "POST",
        body: JSON.stringify({ styleHint }),
      }
    ),

  generateGlobalAvatar3D: (jobId: string) =>
    apiFetch<{ job: AvatarJob }>(
      `/api/avatars/jobs/${encodeURIComponent(jobId)}/generate-3d`,
      {
        method: "POST",
      }
    ),

  generateGlobalAvatar3DDirect: (body: {
    displayName: string;
    base64Data: string;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    voiceSlot?: "default" | "secret" | "renato" | "beatriz";
    customVoiceId?: string;
  }) =>
    apiFetch<{ job: AvatarJob }>("/api/avatars/generate-3d-direct", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getGlobalAvatarJob: (jobId: string) =>
    apiFetch<{ job: AvatarJob }>(`/api/avatars/jobs/${encodeURIComponent(jobId)}`),

  uploadGlobalAvatarGlb: async (
    file: File,
    meta: {
      displayName: string;
      voiceSlot?: "default" | "secret" | "renato" | "beatriz";
      customVoiceId?: string;
    }
  ): Promise<{ avatar: CustomAvatar; inspection: GlbInspectionSummary }> => {
    const query = new URLSearchParams({
      displayName: meta.displayName,
      voiceSlot: meta.voiceSlot ?? "default",
    });
    if (meta.customVoiceId?.trim()) {
      query.set("customVoiceId", meta.customVoiceId.trim());
    }

    const res = await fetch(withBase(`/api/avatars/upload-glb?${query.toString()}`), {
      method: "POST",
      headers: { "Content-Type": "model/gltf-binary" },
      body: file,
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = payload?.error ?? {};
      throw new ApiError(
        res.status,
        err.code || "HTTP_ERROR",
        err.message || payload?.message || `Erro HTTP ${res.status}`
      );
    }
    return payload as { avatar: CustomAvatar; inspection: GlbInspectionSummary };
  },

  deleteGlobalAvatar: (avatarId: string) =>
    apiFetch<{ deleted: boolean; avatars: CustomAvatar[] }>(
      `/api/avatars/${encodeURIComponent(avatarId)}`,
      { method: "DELETE" }
    ),

  updateGlobalAvatar: (
    avatarId: string,
    body: {
      displayName?: string;
      voiceSlot?: "default" | "secret" | "renato" | "beatriz";
      customVoiceId?: string | null;
    }
  ) =>
    apiFetch<{ avatar: CustomAvatar; avatars: CustomAvatar[] }>(
      `/api/avatars/${encodeURIComponent(avatarId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(body),
      }
    ),
};
