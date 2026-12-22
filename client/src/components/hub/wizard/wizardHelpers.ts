import {
  EVENT_PRESETS,
  MODULE_CATALOG,
  MODULE_IDS,
  createModulesFromPreset,
  type CampaignModules,
  type EventPresetId,
  type ModuleId,
} from "@shared/campaignSchema";

export interface WizardDraft {
  presetId: EventPresetId;
  name: string;
  description: string;
  eventDate: string;
  eventLocation: string;
  maxCapacity: string;
  accentColor: string;
  checkinMode: "pre_registered" | "open_registration" | "disabled";
  modules: CampaignModules;
}

export const WIZARD_COLOR_SWATCHES = [
  "#0D6E6E",
  "#5B53B8",
  "#B96D1F",
  "#177E5B",
  "#B83B48",
];

export function createInitialWizardDraft(presetId: EventPresetId = "confra"): WizardDraft {
  const preset = EVENT_PRESETS[presetId];
  return {
    presetId,
    name: "",
    description: "",
    eventDate: "",
    eventLocation: "",
    maxCapacity: "200",
    accentColor: preset.accentColor,
    checkinMode: "pre_registered",
    modules: createModulesFromPreset(presetId),
  };
}

export function applyPresetToDraft(draft: WizardDraft, presetId: EventPresetId): WizardDraft {
  const preset = EVENT_PRESETS[presetId];
  return {
    ...draft,
    presetId,
    accentColor: preset.accentColor,
    modules: createModulesFromPreset(presetId),
  };
}

export function toggleDraftModule(draft: WizardDraft, moduleId: ModuleId): WizardDraft {
  return {
    ...draft,
    modules: {
      ...draft.modules,
      [moduleId]: {
        ...draft.modules[moduleId],
        enabled: !draft.modules[moduleId].enabled,
      },
    },
  };
}

export function updateDraftModuleConfig<K extends ModuleId>(
  draft: WizardDraft,
  moduleId: K,
  patch: Partial<CampaignModules[K]>
): WizardDraft {
  return {
    ...draft,
    modules: {
      ...draft.modules,
      [moduleId]: {
        ...draft.modules[moduleId],
        ...patch,
      },
    },
  };
}

export function countDraftActiveModules(draft: WizardDraft): number {
  return MODULE_IDS.filter((id) => draft.modules[id].enabled).length;
}

export function listDraftActiveLabels(draft: WizardDraft): string[] {
  return MODULE_CATALOG.filter((m) => draft.modules[m.id].enabled).map((m) => m.shortLabel);
}

export function buildCreateCampaignPayload(draft: WizardDraft, baseTheme?: import("@shared/campaignSchema").ThemePack) {
  const parsedCap = Number.parseInt(draft.maxCapacity, 10);
  const maxCapacity = Number.isFinite(parsedCap) && parsedCap > 0 ? parsedCap : undefined;
  return {
    name: draft.name.trim(),
    description: draft.description.trim() || undefined,
    eventDate: draft.eventDate.trim() || undefined,
    eventLocation: draft.eventLocation.trim() || undefined,
    maxCapacity,
    presetId: draft.presetId,
    checkinMode: draft.checkinMode,
    modules: draft.modules,
    ...(baseTheme
      ? {
          theme: {
            ...baseTheme,
            branding: {
              ...baseTheme.branding,
              eventTitle: draft.name.trim(),
            },
            palette: {
              ...baseTheme.palette,
              primary: draft.accentColor,
            },
          },
        }
      : {}),
  };
}
