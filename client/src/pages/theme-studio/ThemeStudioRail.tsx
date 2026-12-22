import { Camera, Gift, Images, Palette, Smartphone, Sparkles, Type, UserCheck, Users, Volume2 } from "lucide-react";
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

function DesktopStudioRail({
  tab, items, slug, avatarsCount, onSelectTab, onNavigate,
}: {
  tab: StudioTab;
  items: RailItem[];
  slug: string;
  avatarsCount: number;
  onSelectTab: (tab: StudioTab) => void;
  onNavigate: (path: string) => void;
}) {
  return (
    <aside className="hidden lg:grid sticky top-[76px] rounded-2xl border border-slate-200 bg-white shadow-sm p-3 gap-1">
      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400 px-2.5 py-1">Configuração</div>
      {items.map(({ id, label, icon: Icon, count }) => (
        <button
          key={id}
          type="button"
          onClick={() => onSelectTab(id)}
          className={`flex items-center justify-between gap-2 w-full rounded-xl px-3 py-2.5 text-[13px] transition ${
            tab === id ? "bg-[#eaf6f7] text-[#155c63] font-extrabold" : "text-slate-600 font-bold hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
          </span>
          {count !== undefined && (
            <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${tab === id ? "bg-white text-[#155c63]" : "bg-slate-100 text-slate-700"}`}>
              {count}
            </span>
          )}
        </button>
      ))}
      <div className="h-px bg-slate-200 my-1.5" />
      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400 px-2.5 py-1">Atalhos</div>
      <button type="button" onClick={() => onNavigate("/avatares")} data-testid="button-studio-manage-avatars" className="flex items-center justify-between gap-2 w-full rounded-xl px-3 py-2 text-[13px] font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900">
        <span className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#1e7880]" />Avatares 3D</span>
        <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">{avatarsCount}</span>
      </button>
      <button type="button" onClick={() => onNavigate(`/evento/${slug}/controle`)} className="flex items-center gap-2 w-full rounded-xl px-3 py-2 text-[13px] font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900">
        <Smartphone className="w-4 h-4" />Controle
      </button>
      <button type="button" onClick={() => onNavigate(`/evento/${slug}/participantes`)} data-testid="button-open-participants-control-rail" className="flex items-center gap-2 w-full rounded-xl px-3 py-2 text-[13px] font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900">
        <UserCheck className="w-4 h-4 text-[#1e7880]" />Check-in / Lista
      </button>
    </aside>
  );
}

function MobileStudioRail({
  tab, items, onSelectTab,
}: {
  tab: StudioTab;
  items: RailItem[];
  onSelectTab: (tab: StudioTab) => void;
}) {
  return (
    <nav className="flex lg:hidden gap-2 overflow-x-auto no-scrollbar pb-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
      {items.map(({ id, label, icon: Icon, count }) => (
        <button
          key={id}
          type="button"
          onClick={() => onSelectTab(id)}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold whitespace-nowrap shrink-0 border transition ${
            tab === id
              ? "bg-[#1e7880] border-[#1e7880] text-white shadow-sm"
              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
          {count !== undefined && <span className="opacity-80">({count})</span>}
        </button>
      ))}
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
  const items = getRailItems(props.prizesCount, props.participantsCount);
  return (
    <>
      <MobileStudioRail tab={props.tab} items={items} onSelectTab={props.onSelectTab} />
      <DesktopStudioRail
        tab={props.tab}
        items={items}
        slug={props.slug}
        avatarsCount={props.avatarsCount}
        onSelectTab={props.onSelectTab}
        onNavigate={props.onNavigate}
      />
    </>
  );
}
