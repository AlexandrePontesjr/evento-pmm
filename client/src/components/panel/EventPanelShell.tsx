import { ArrowLeft, Palette, Zap } from "lucide-react";
import type { ReactNode } from "react";
import type { PanelNavItem, PanelTabId } from "./panelNavigation";

interface EventPanelShellProps {
  title: string;
  activeModuleCount: number;
  primaryColor: string;
  navItems: PanelNavItem[];
  activeTab: PanelTabId;
  onSelectTab: (tab: PanelTabId) => void;
  onOpenModules: () => void;
  onOpenStudio?: () => void;
  onBack: () => void;
  children: ReactNode;
}

function PanelTopbarActions({
  primaryColor,
  onOpenModules,
  onOpenStudio,
}: {
  primaryColor: string;
  onOpenModules: () => void;
  onOpenStudio?: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
      {onOpenStudio && (
        <button
          type="button"
          onClick={onOpenStudio}
          data-testid="button-panel-open-studio"
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] text-xs font-bold text-[#0F2933] shrink-0 transition"
        >
          <Palette className="w-3.5 h-3.5 text-[#0D6E6E]" />
          <span className="hidden sm:inline">Estúdio</span>
        </button>
      )}
      <button
        type="button"
        onClick={onOpenModules}
        data-testid="button-open-modules-sheet"
        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] text-xs font-bold text-[#0F2933] shrink-0 transition"
      >
        <Zap className="w-3.5 h-3.5" style={{ color: primaryColor }} />
        <span>Módulos</span>
      </button>
    </div>
  );
}

function PanelTopbar({
  title,
  activeModuleCount,
  primaryColor,
  onBack,
  onOpenModules,
  onOpenStudio,
}: {
  title: string;
  activeModuleCount: number;
  primaryColor: string;
  onBack: () => void;
  onOpenModules: () => void;
  onOpenStudio?: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DFDDD3] safe-top print:hidden">
      <div className="px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button type="button" onClick={onBack} aria-label="Voltar ao Hub" className="w-10 h-10 rounded-xl border border-[#DFDDD3] bg-white hover:bg-[#F4F3EE] flex items-center justify-center shrink-0 transition">
            <ArrowLeft className="w-4 h-4 text-[#0F2933]" />
          </button>
          <div className="min-w-0">
            <strong className="block text-sm font-extrabold text-[#0F2933] truncate">{title}</strong>
            <span className="block text-[11px] font-bold" style={{ color: primaryColor }}>
              {activeModuleCount} módulos ativos
            </span>
          </div>
        </div>
        <PanelTopbarActions primaryColor={primaryColor} onOpenModules={onOpenModules} onOpenStudio={onOpenStudio} />
      </div>
    </header>
  );
}

function PanelMobileTabs({ navItems, activeTab, primaryColor, onSelectTab }: { navItems: PanelNavItem[]; activeTab: PanelTabId; primaryColor: string; onSelectTab: (tab: PanelTabId) => void }) {
  return (
    <div className="lg:hidden flex gap-1.5 px-3.5 py-2 bg-white border-b border-[#DFDDD3] overflow-x-auto no-scrollbar print:hidden">
      {navItems.map((item) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            data-testid={`panel-tab-${item.id}`}
            style={active ? { borderColor: primaryColor, color: primaryColor } : undefined}
            className={`shrink-0 min-h-[38px] px-3 rounded-xl border text-xs font-bold transition ${
              active ? "bg-[#E3F2F2]" : "bg-[#F4F3EE] border-[#DFDDD3] text-[#4E636C]"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function PanelBottomNav({ activeTab, primaryColor, onSelectTab, onOpenModules }: { activeTab: PanelTabId; primaryColor: string; onSelectTab: (tab: PanelTabId) => void; onOpenModules: () => void }) {
  const buttons: Array<{ id: string; label: string; onClick: () => void; active: boolean }> = [
    { id: "overview", label: "Resumo", onClick: () => onSelectTab("overview"), active: activeTab === "overview" },
    { id: "participants", label: "Pessoas", onClick: () => onSelectTab("participants"), active: activeTab === "participants" },
    { id: "modules", label: "Módulos", onClick: onOpenModules, active: false },
    { id: "reports", label: "Relat.", onClick: () => onSelectTab("reports"), active: activeTab === "reports" },
  ];
  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DFDDD3] grid grid-cols-4 px-2 py-1.5 safe-bottom print:hidden">
      {buttons.map((btn) => (
        <button
          key={btn.id}
          type="button"
          onClick={btn.onClick}
          style={btn.active ? { color: primaryColor } : undefined}
          className="min-h-[44px] rounded-lg text-[11px] font-bold text-[#71858E] flex items-center justify-center"
        >
          {btn.label}
        </button>
      ))}
    </nav>
  );
}

export function EventPanelShell({ title, activeModuleCount, primaryColor, navItems, activeTab, onSelectTab, onOpenModules, onOpenStudio, onBack, children }: EventPanelShellProps) {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F4F3EE] text-[#0F2933] font-sans print:block print:bg-white print:min-h-0">
      <PanelTopbar title={title} activeModuleCount={activeModuleCount} primaryColor={primaryColor} onBack={onBack} onOpenModules={onOpenModules} onOpenStudio={onOpenStudio} />
      <PanelMobileTabs navItems={navItems} activeTab={activeTab} primaryColor={primaryColor} onSelectTab={onSelectTab} />
      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-[240px_1fr] print:block">
        <aside className="hidden lg:flex flex-col gap-1 bg-white border-r border-[#DFDDD3] p-3 print:hidden">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                data-testid={`panel-sidebar-${item.id}`}
                style={active ? { color: primaryColor } : undefined}
                className={`w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-bold transition ${
                  active ? "bg-[#E3F2F2]" : "text-[#4E636C] hover:bg-[#F4F3EE]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {onOpenStudio && (
            <>
              <div className="h-px bg-[#DFDDD3] my-2" />
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#71858E] px-3 pb-1">
                Personalização
              </div>
              <button
                type="button"
                onClick={onOpenStudio}
                data-testid="panel-sidebar-studio"
                className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-bold text-[#4E636C] hover:bg-[#F4F3EE] hover:text-[#0F2933] inline-flex items-center gap-2 transition"
              >
                <Palette className="w-3.5 h-3.5 text-[#0D6E6E] shrink-0" />
                <span>Estúdio Visual</span>
              </button>
            </>
          )}
        </aside>
        <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 pt-4 pb-24 lg:pb-10 print:max-w-none print:p-0 print:m-0">
          {children}
        </main>
      </div>
      <PanelBottomNav activeTab={activeTab} primaryColor={primaryColor} onSelectTab={onSelectTab} onOpenModules={onOpenModules} />
    </div>
  );
}
