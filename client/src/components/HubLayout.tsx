import { useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Box, LayoutGrid, Loader2, LogOut, Settings } from "lucide-react";
import { resetThemeToDefault } from "@/contexts/CampaignContext";
import { useAuth } from "@/contexts/AuthContext";
import LoginPage from "@/pages/LoginPage";
import { withBase } from "@/lib/basePath";

export type HubTab = "events" | "avatars" | "settings";

interface HubLayoutProps {
  activeTab: HubTab;
  headerActions?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: HubTab;
  label: string;
  mobileLabel: string;
  href: string;
  icon: typeof LayoutGrid;
  testId: string;
}> = [
  { id: "events", label: "Eventos", mobileLabel: "Eventos", href: "/", icon: LayoutGrid, testId: "nav-tab-events" },
  { id: "avatars", label: "Avatares", mobileLabel: "Avatares", href: "/avatares", icon: Box, testId: "nav-tab-avatars" },
  {
    id: "settings",
    label: "Configurações",
    mobileLabel: "Config",
    href: "/configuracoes",
    icon: Settings,
    testId: "nav-tab-settings",
  },
];

export default function HubLayout({
  activeTab,
  headerActions,
  children,
}: HubLayoutProps) {
  const [, setLocation] = useLocation();
  const auth = useAuth();

  useEffect(() => {
    resetThemeToDefault();
  }, []);

  if (auth.loading) {
    return (
      <div className="min-h-[100dvh] bg-gradient-to-b from-slate-50 via-white to-slate-100 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-slate-500" />
      </div>
    );
  }

  if (!auth.authenticated) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-slate-50 via-white to-slate-100 text-slate-900 font-sans flex flex-col">
      <nav className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-slate-200/80 safe-top">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 min-h-14 md:min-h-16 py-2 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 md:gap-5 lg:gap-7 min-w-0">
            <button
              type="button"
              onClick={() => setLocation("/")}
              className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1e7880] rounded-lg"
            >
              <img src={withBase("/pmm.svg")} alt="PMM" className="h-7 sm:h-8 w-auto shrink-0" />
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-base tracking-tight text-slate-900 truncate">
                  Central de Sorteios
                </div>
                <div className="hidden sm:block text-[11px] font-medium text-slate-500 truncate">
                  Plataforma Multi-Tema de Eventos
                </div>
              </div>
            </button>

            <div
              role="navigation"
              aria-label="Navegação principal"
              className="hidden md:flex items-center gap-1 rounded-xl bg-slate-100/90 p-1 border border-slate-200/80"
            >
              {NAV_ITEMS.map(({ id, label, href, icon: Icon, testId }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLocation(href)}
                    data-testid={testId}
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 lg:px-3.5 py-1.5 text-xs lg:text-sm font-semibold whitespace-nowrap transition active:scale-[0.98] ${
                      isActive
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:bg-white/85 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {headerActions}
            {auth.user && (
              <button
                type="button"
                onClick={() => void auth.logout()}
                data-testid="button-hub-logout"
                title={`Sair (${auth.user.login} • ${auth.user.role})`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-600 transition active:scale-[0.98]"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            )}
          </div>
        </div>
      </nav>

      <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] safe-bottom"
      >
        <div className="grid grid-cols-3 max-w-lg mx-auto px-1.5 py-1.5 gap-1">
          {NAV_ITEMS.map(({ id, mobileLabel, href, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setLocation(href)}
                aria-current={isActive ? "page" : undefined}
                data-testid={`mobile-nav-tab-${id}`}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 min-h-[48px] text-[11px] font-bold transition active:scale-[0.96] ${
                  isActive
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-900 hover:bg-slate-100/80"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full px-1">{mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
