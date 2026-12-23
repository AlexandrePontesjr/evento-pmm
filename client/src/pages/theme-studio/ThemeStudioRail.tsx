import { Gift, LayoutDashboard, Palette, Smartphone, Sparkles, Type, UserCheck, Users, Volume2 } from "lucide-react";
import type { StudioTab } from "./useThemeStudioState";

interface RailItem {
  id: StudioTab;
  label: string;
  icon: typeof Type;
  count?: number;
}

function getRailItems(prizesCount: number, participantsCount: number): RailItem[] {
  return [
    { id: "identity", label: "Identidade", icon: Type },
    { id: "stage", label: "Palco & Cores", icon: Palette },
    { id: "prizes", label: "Prêmios", icon: Gift, count: prizesCount },
    { id: "participants", label: "Participantes", icon: Users, count: participantsCount },
    { id: "voice", label: "Voz & Regras", icon: Volume2 },
  ];
}

function StudioSidebarShortcuts({
  slug, avatarsCount, onNavigate,
}: {
  slug: string;
  avatarsCount: number;
  onNavigate: (path: string) => void;
}) {
  const rowCls = "w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-bold text-[#4E636C] hover:bg-[#F4F3EE] hover:text-[#0F2933] transition";
  return (
    <>
      <div className="h-px bg-[#DFDDD3] my-2" />
      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71858E] px-3 pb-1">
        Gerenciamento & Atalhos
      </div>
      <button type="button" onClick={() => onNavigate(`/evento/${slug}/painel`)} data-testid="button-studio-open-panel" className={rowCls}>
        <span className="flex items-center gap-2 min-w-0"><LayoutDashboard className="w-3.5 h-3.5 text-[#0D6E6E] shrink-0" /><span className="truncate">Painel do Evento</span></span>
      </button>
      <button type="button" onClick={() => onNavigate("/avatares")} data-testid="button-studio-manage-avatars" className={rowCls}>
        <span className="flex items-center gap-2 min-w-0"><Sparkles className="w-3.5 h-3.5 text-[#0D6E6E] shrink-0" /><span className="truncate">Avatares 3D</span></span>
        <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#F4F3EE] text-[#4E636C]">{avatarsCount}</span>
      </button>
      <button type="button" onClick={() => onNavigate(`/evento/${slug}/controle`)} className={rowCls}>
        <span className="flex items-center gap-2 min-w-0"><Smartphone className="w-3.5 h-3.5 shrink-0" /><span className="truncate">Controle Remoto</span></span>
      </button>
      <button type="button" onClick={() => onNavigate(`/evento/${slug}/participantes`)} data-testid="button-open-participants-control-rail" className={rowCls}>
        <span className="flex items-center gap-2 min-w-0"><UserCheck className="w-3.5 h-3.5 text-[#0D6E6E] shrink-0" /><span className="truncate">Check-in / Lista</span></span>
      </button>
    </>
  );
}

export function ThemeStudioSidebar(props: {
  tab: StudioTab;
  slug: string;
  prizesCount: number;
  participantsCount: number;
  avatarsCount: number;
  onSelectTab: (tab: StudioTab) => void;
  onNavigate: (path: string) => void;
}) {
  const items = getRailItems(props.prizesCount, props.participantsCount);
  return (
    <aside className="hidden lg:flex flex-col gap-1 bg-white border-r border-[#DFDDD3] p-3">
      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71858E] px-3 pt-1 pb-1">
        Estúdio
      </div>
      {items.map(({ id, label, icon: Icon, count }) => {
        const active = props.tab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => props.onSelectTab(id)}
            className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs font-bold transition ${
              active ? "bg-[#E3F2F2] text-[#0D6E6E]" : "text-[#4E636C] hover:bg-[#F4F3EE]"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </span>
            {count !== undefined && (
              <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${active ? "bg-white text-[#0D6E6E]" : "bg-[#F4F3EE] text-[#4E636C]"}`}>
                {count}
              </span>
            )}
          </button>
        );
      })}
      <StudioSidebarShortcuts slug={props.slug} avatarsCount={props.avatarsCount} onNavigate={props.onNavigate} />
    </aside>
  );
}

export function ThemeStudioMobileTabs({
  tab, prizesCount, participantsCount, onSelectTab,
}: {
  tab: StudioTab;
  prizesCount: number;
  participantsCount: number;
  onSelectTab: (tab: StudioTab) => void;
}) {
  const items = getRailItems(prizesCount, participantsCount);
  return (
    <nav className="lg:hidden flex gap-1.5 px-3.5 py-2 bg-white border-b border-[#DFDDD3] overflow-x-auto no-scrollbar">
      {items.map(({ id, label, icon: Icon, count }) => {
        const active = tab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectTab(id)}
            className={`shrink-0 min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
              active
                ? "bg-[#E3F2F2] border-[#0D6E6E] text-[#0D6E6E]"
                : "bg-[#F4F3EE] border-[#DFDDD3] text-[#4E636C]"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
            {count !== undefined && <span className="opacity-80">({count})</span>}
          </button>
        );
      })}
    </nav>
  );
}

export function ThemeStudioRail(props: {
  tab: StudioTab;
  slug: string;
  prizesCount: number;
  participantsCount: number;
  avatarsCount: number;
  onSelectTab: (tab: StudioTab) => void;
  onNavigate: (path: string) => void;
}) {
  return (
    <>
      <ThemeStudioMobileTabs tab={props.tab} prizesCount={props.prizesCount} participantsCount={props.participantsCount} onSelectTab={props.onSelectTab} />
      <ThemeStudioSidebar {...props} />
    </>
  );
}
