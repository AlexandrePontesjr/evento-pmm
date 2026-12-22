import { ArrowLeft, LogOut, Play, Save } from "lucide-react";
import { withBase } from "@/lib/basePath";

export function ThemeStudioHeader({
  slug, campaignSlug, campaignName, saving, onNavigate, onLogout, onSave,
}: {
  slug: string;
  campaignSlug: string;
  campaignName: string;
  saving: boolean;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  onSave: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button type="button" onClick={() => onNavigate("/")} className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 p-2 min-w-[38px] min-h-[38px] flex items-center justify-center shrink-0" title="Voltar ao Hub" aria-label="Voltar ao Hub">
            <ArrowLeft className="w-4 h-4 text-slate-700" />
          </button>
          <img src={withBase("/pmm.svg")} alt="PMM" className="h-7 w-auto hidden sm:block shrink-0" />
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">Estúdio · {campaignName}</h1>
            <div className="text-[11px] font-mono font-semibold text-slate-500 truncate">/{campaignSlug}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => onNavigate(`/evento/${slug}`)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-extrabold text-slate-700">
            <Play className="w-3.5 h-3.5 text-[#1e7880]" />
            <span>Palco</span>
          </button>
          <button type="button" onClick={onLogout} data-testid="button-logout-studio" title="Sair" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-extrabold text-slate-700">
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
          <button type="button" onClick={onSave} disabled={saving} data-testid="button-save-studio" className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white px-4 py-2 text-xs font-extrabold disabled:opacity-50 transition">
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Salvando..." : "Salvar & Publicar"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export function ThemeStudioMobileSaveBar({
  saving, onGoToStage, onSave,
}: {
  saving: boolean;
  onGoToStage: () => void;
  onSave: () => void;
}) {
  return (
    <div className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3.5 py-2.5 safe-bottom shadow-[0_-6px_20px_rgba(15,23,42,0.08)]">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onGoToStage} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 min-h-[44px] text-xs font-extrabold text-slate-800 shrink-0">
          <Play className="w-4 h-4 text-[#1e7880]" />
          Palco
        </button>
        <button type="button" onClick={onSave} disabled={saving} data-testid="button-save-studio-mobile" className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white px-4 py-2.5 min-h-[44px] text-sm font-extrabold disabled:opacity-50">
          <Save className="w-4 h-4 shrink-0" />
          <span>{saving ? "Salvando..." : "Salvar & Publicar"}</span>
        </button>
      </div>
    </div>
  );
}
