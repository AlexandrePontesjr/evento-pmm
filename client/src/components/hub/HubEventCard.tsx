import { Calendar, MapPin, MoreHorizontal, Palette, Play, Printer, QrCode, Smartphone, Trash2, Users } from "lucide-react";
import { EVENT_PRESETS, LEGACY_DEFAULT_MODULES, MODULE_CATALOG, type CampaignSummary, type ModuleId } from "@shared/campaignSchema";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const STATUS_LABELS: Record<CampaignSummary["status"], string> = {
  live: "● Ao vivo",
  draft: "● Rascunho",
  finished: "● Encerrado",
};

const MODULE_LABEL_MAP = new Map<ModuleId, string>(MODULE_CATALOG.map((m) => [m.id, m.shortLabel]));

function getCardModules(cmp: CampaignSummary): { active: ModuleId[]; inactiveSample: ModuleId[] } {
  const active = cmp.activeModules ?? LEGACY_DEFAULT_MODULES;
  const activeSet = new Set<ModuleId>(active);
  const inactiveSample = MODULE_CATALOG.filter((m) => !activeSet.has(m.id)).slice(0, 2).map((m) => m.id);
  return { active, inactiveSample };
}

function buildMenuItems(slug: string) {
  return [
    { label: "Palco 3D (Sorteio)", path: `/evento/${slug}`, icon: Play, cls: "text-[#0D6E6E]" },
    { label: "Editar Tema / Estúdio", path: `/evento/${slug}/estudio`, icon: Palette, cls: "text-slate-600" },
    { label: "Controle Remoto", path: `/evento/${slug}/controle`, icon: Smartphone, cls: "text-slate-600" },
    { label: "Check-in QR Code", path: `/evento/${slug}/checkin`, icon: QrCode, cls: "text-emerald-700" },
    { label: "Lista & Check-in", path: `/evento/${slug}/participantes`, icon: Users, cls: "text-[#0D6E6E]" },
    { label: "Crachás (Impressão)", path: `/evento/${slug}/painel/cracha`, icon: Printer, cls: "text-[#0D6E6E]" },
    { label: "Tela QR / Cartaz A4", path: `/evento/${slug}/checkin-qr`, icon: QrCode, cls: "text-[#0D6E6E]" },
  ];
}

function EventCardMenu({ cmp, canDelete, onNavigate, onDelete }: { cmp: CampaignSummary; canDelete: boolean; onNavigate: (p: string) => void; onDelete: (c: CampaignSummary) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Mais ações do evento" data-testid={`button-campaign-more-${cmp.slug}`} className="inline-flex items-center justify-center rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] min-w-[44px] min-h-[44px] text-[#4E636C] shrink-0">
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-xl">
        {buildMenuItems(cmp.slug).map(({ label, path, icon: Icon, cls }) => (
          <DropdownMenuItem key={path} onClick={() => onNavigate(path)} className="cursor-pointer gap-2">
            <Icon className={`w-4 h-4 ${cls}`} /><span>{label}</span>
          </DropdownMenuItem>
        ))}
        {canDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onDelete(cmp)} className="cursor-pointer gap-2 text-rose-600 focus:text-rose-600">
              <Trash2 className="w-4 h-4" /><span>Excluir evento</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function EventCardBody({ cmp }: { cmp: CampaignSummary }) {
  const { active, inactiveSample } = getCardModules(cmp);
  return (
    <div className="p-4 space-y-3">
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] font-semibold text-[#4E636C]">
        {cmp.eventDate && <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{cmp.eventDate}</span>}
        {cmp.eventLocation && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{cmp.eventLocation}</span>}
        {cmp.maxCapacity && <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" />{cmp.maxCapacity} vagas</span>}
        {!cmp.eventDate && !cmp.eventLocation && <span className="font-mono text-[#71858E]">/{cmp.slug}</span>}
      </div>
      <div className="space-y-1.5">
        <div className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#71858E]">{active.length} módulos ativos</div>
        <div className="flex flex-wrap gap-1">
          {active.slice(0, 6).map((modId) => (
            <span key={modId} className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-[#E3F2F2] text-[#0D6E6E] border border-[#C0E0E0]">{MODULE_LABEL_MAP.get(modId) ?? modId}</span>
          ))}
          {active.length > 6 && <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-[#EAE8E0] text-[#4E636C]">+{active.length - 6}</span>}
          {inactiveSample.map((modId) => (
            <span key={modId} className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md border border-dashed border-[#C6C2B5] text-[#71858E] line-through opacity-70">{MODULE_LABEL_MAP.get(modId) ?? modId}</span>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F4F3EE] border border-[#DFDDD3] p-2.5 text-center">
        <div><strong className="block font-mono text-sm text-[#0F2933]">{cmp.participantCount}</strong><span className="text-[10px] font-bold text-[#71858E]">Inscritos</span></div>
        <div><strong className="block font-mono text-sm text-[#0F2933]">{cmp.checkedInCount}</strong><span className="text-[10px] font-bold text-[#71858E]">Check-ins</span></div>
        <div><strong className="block font-mono text-sm text-[#0F2933]">{cmp.prizeCount}</strong><span className="text-[10px] font-bold text-[#71858E]">Prêmios</span></div>
      </div>
    </div>
  );
}

export function HubEventCard({ campaign: cmp, canDelete, onNavigate, onDelete }: { campaign: CampaignSummary; canDelete: boolean; onNavigate: (p: string) => void; onDelete: (c: CampaignSummary) => void }) {
  const presetLabel = cmp.presetId ? EVENT_PRESETS[cmp.presetId].label : "Evento";
  const primary = cmp.themePreview.primary || "#0D6E6E";
  return (
    <article data-testid={`campaign-card-${cmp.slug}`} className="rounded-2xl bg-white border border-[#DFDDD3] shadow-sm overflow-hidden flex flex-col justify-between">
      <div>
        <div className="px-4 py-3.5 text-white relative overflow-hidden" style={{ background: `linear-gradient(130deg, ${primary}, #0F2933)` }}>
          <div className="flex items-center justify-between gap-2 mb-1.5 relative z-10">
            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20">{STATUS_LABELS[cmp.status]}</span>
            <span className="text-[11px] font-bold opacity-90">{presetLabel}</span>
          </div>
          <h3 className="font-bold text-lg leading-snug relative z-10 break-words">{cmp.name}</h3>
        </div>
        <EventCardBody cmp={cmp} />
      </div>
      <div className="px-4 pb-4 flex items-center gap-2">
        <button type="button" onClick={() => onNavigate(`/evento/${cmp.slug}/portal`)} className="flex-1 min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3 text-xs font-bold text-[#0F2933]">Portal</button>
        <button type="button" onClick={() => onNavigate(`/evento/${cmp.slug}/painel`)} className="flex-[1.3] min-h-[44px] rounded-xl bg-[#0F2933] hover:bg-[#193b47] px-3 text-xs font-bold text-white">Gerenciar →</button>
        <EventCardMenu cmp={cmp} canDelete={canDelete} onNavigate={onNavigate} onDelete={onDelete} />
      </div>
    </article>
  );
}
