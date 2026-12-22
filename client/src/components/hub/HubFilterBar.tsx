import { Search, X } from "lucide-react";
import type { CampaignStatus } from "@shared/campaignSchema";

export type HubStatusFilter = "all" | CampaignStatus;

interface HubFilterBarProps {
  query: string;
  onQueryChange: (val: string) => void;
  statusFilter: HubStatusFilter;
  onStatusChange: (status: HubStatusFilter) => void;
  counts: Record<HubStatusFilter, number>;
}

const FILTER_OPTIONS: Array<{ id: HubStatusFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "live", label: "Ao vivo" },
  { id: "draft", label: "Rascunho" },
  { id: "finished", label: "Encerrados" },
];

function StatusPillRow({
  statusFilter,
  counts,
  onStatusChange,
}: {
  statusFilter: HubStatusFilter;
  counts: Record<HubStatusFilter, number>;
  onStatusChange: (status: HubStatusFilter) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
      {FILTER_OPTIONS.map((opt) => {
        const active = statusFilter === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onStatusChange(opt.id)}
            data-testid={`hub-filter-${opt.id}`}
            className={`shrink-0 min-h-[38px] px-3.5 rounded-full text-xs font-bold border transition ${
              active
                ? "bg-[#0F2933] border-[#0F2933] text-white"
                : "bg-white border-[#DFDDD3] text-[#4E636C] hover:border-[#C6C2B5]"
            }`}
          >
            {opt.label} ({counts[opt.id]})
          </button>
        );
      })}
    </div>
  );
}

export function HubFilterBar({ query, onQueryChange, statusFilter, onStatusChange, counts }: HubFilterBarProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 bg-white border border-[#DFDDD3] rounded-xl px-3 min-h-[44px] shadow-sm focus-within:border-[#0D6E6E]">
        <Search className="w-4 h-4 text-[#71858E] shrink-0" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar evento, slug ou módulo..."
          data-testid="input-hub-search"
          className="w-full bg-transparent outline-none text-sm font-medium text-[#0F2933] placeholder:text-[#71858E]"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label="Limpar busca"
            className="w-7 h-7 rounded-lg bg-[#EAE8E0] text-[#4E636C] flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <StatusPillRow statusFilter={statusFilter} counts={counts} onStatusChange={onStatusChange} />
    </div>
  );
}
