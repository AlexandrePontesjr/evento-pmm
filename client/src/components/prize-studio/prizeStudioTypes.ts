import type { PublicCampaign } from "@/lib/campaignApi";
import type { Prize, PrizeGroup, PrizeTier } from "@shared/campaignSchema";

export interface PrizeStudioTabProps {
  slug: string;
  campaign: PublicCampaign;
  pin: string;
  onCampaignUpdated: (campaign: PublicCampaign) => void;
}

export interface ParsedPrizeItem {
  title: string;
  quantity: number;
  groupName?: string;
  sponsorName?: string;
  sector?: string;
}

export interface ParsedPrizePreview {
  items: ParsedPrizeItem[];
  totalUnits: number;
  newGroupNames: string[];
}

export interface QueueSectionEntry {
  prize: Prize;
  globalIndex: number;
}

export interface QueueSection {
  key: string;
  group: PrizeGroup | null;
  prizes: QueueSectionEntry[];
}

export const TIER_LABEL: Record<PrizeTier, string> = {
  standard: "Padrão",
  special: "Especial",
  master: "Master",
};

export const TIER_BADGE_CLASS: Record<PrizeTier, string> = {
  standard: "bg-slate-100 text-slate-700",
  special: "bg-teal-100 text-teal-800",
  master: "bg-amber-100 text-amber-800",
};
