import { createContext, useContext, useEffect, type ReactNode } from "react";
import {
  DEFAULT_DSTI_THEME,
  enforceReadablePalette,
  type ThemePack,
} from "@shared/campaignSchema";
import type { PublicCampaign } from "@/lib/campaignApi";

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(30, 120, 128, ${alpha})`;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyThemeToDocument(theme: ThemePack): void {
  if (typeof document === "undefined") return;
  const palette = enforceReadablePalette(theme.palette);
  const root = document.documentElement;

  root.style.setProperty("--theme-primary", palette.primary);
  root.style.setProperty("--theme-secondary", palette.secondary);
  root.style.setProperty("--theme-accent", palette.accent);
  root.style.setProperty("--theme-bg", palette.background);
  root.style.setProperty("--theme-bg-end", palette.backgroundEnd);
  root.style.setProperty("--theme-surface", palette.surface);
  root.style.setProperty("--theme-fg", palette.foreground);
  root.style.setProperty("--theme-primary-soft", hexToRgba(palette.primary, 0.28));
  root.style.setProperty("--theme-secondary-soft", hexToRgba(palette.secondary, 0.24));
  root.style.setProperty("--theme-accent-soft", hexToRgba(palette.accent, 0.3));
}

export function resetThemeToDefault(): void {
  applyThemeToDocument(DEFAULT_DSTI_THEME);
}

interface CampaignThemeContextValue {
  campaign: PublicCampaign | null;
  theme: ThemePack;
}

const CampaignThemeContext = createContext<CampaignThemeContextValue>({
  campaign: null,
  theme: DEFAULT_DSTI_THEME,
});

export function CampaignThemeProvider({
  campaign,
  themeOverride,
  children,
}: {
  campaign: PublicCampaign | null;
  themeOverride?: ThemePack;
  children: ReactNode;
}) {
  const activeTheme = themeOverride ?? campaign?.theme ?? DEFAULT_DSTI_THEME;

  useEffect(() => {
    applyThemeToDocument(activeTheme);
  }, [activeTheme]);

  return (
    <CampaignThemeContext.Provider value={{ campaign, theme: activeTheme }}>
      {children}
    </CampaignThemeContext.Provider>
  );
}

export function useCampaignTheme() {
  return useContext(CampaignThemeContext);
}
