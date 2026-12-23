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
  standard: "bg-[#F4F3EE] text-[#4E636C]",
  special: "bg-[#E3F2F2] text-[#0D6E6E]",
  master: "bg-[#FBF1E4] text-[#9C5A12]",
};
