import { ArrowLeft, LogOut, Play, Save } from "lucide-react";

function ThemeStudioHeaderActions({
  slug, saving, onNavigate, onLogout, onSave,
}: {
  slug: string;
  saving: boolean;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  onSave: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
      <button type="button" onClick={() => onNavigate(`/evento/${slug}`)} className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] text-xs font-bold text-[#0F2933] transition">
        <Play className="w-3.5 h-3.5 text-[#0D6E6E]" />
        <span>Palco</span>
      </button>
      <button type="button" onClick={onLogout} data-testid="button-logout-studio" title="Sair" className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] text-xs font-bold text-[#4E636C] transition">
        <LogOut className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Sair</span>
      </button>
      <button type="button" onClick={onSave} disabled={saving} data-testid="button-save-studio" className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white text-xs font-bold disabled:opacity-50 transition">
        <Save className="w-3.5 h-3.5" />
        <span>{saving ? "Salvando..." : "Salvar & Publicar"}</span>
      </button>
    </div>
  );
}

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
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DFDDD3] safe-top">
      <div className="px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button type="button" onClick={() => onNavigate(`/evento/${slug}/painel`)} className="w-10 h-10 rounded-xl border border-[#DFDDD3] bg-white hover:bg-[#F4F3EE] flex items-center justify-center shrink-0 transition" title="Voltar ao Painel" aria-label="Voltar ao Painel">
            <ArrowLeft className="w-4 h-4 text-[#0F2933]" />
          </button>
          <div className="min-w-0">
            <strong className="block text-sm font-extrabold text-[#0F2933] truncate">{campaignName}</strong>
            <span className="block text-[11px] font-bold text-[#0D6E6E] truncate">Estúdio Visual · /{campaignSlug}</span>
          </div>
        </div>
        <ThemeStudioHeaderActions slug={slug} saving={saving} onNavigate={onNavigate} onLogout={onLogout} onSave={onSave} />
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
    <div className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DFDDD3] px-3.5 py-2.5 safe-bottom shadow-[0_-6px_20px_rgba(15,41,51,0.08)]">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onGoToStage} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3.5 py-2.5 min-h-[44px] text-xs font-bold text-[#0F2933] shrink-0">
          <Play className="w-4 h-4 text-[#0D6E6E]" />
          Palco
        </button>
        <button type="button" onClick={onSave} disabled={saving} data-testid="button-save-studio-mobile" className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white px-4 py-2.5 min-h-[44px] text-sm font-bold disabled:opacity-50">
          <Save className="w-4 h-4 shrink-0" />
          <span>{saving ? "Salvando..." : "Salvar & Publicar"}</span>
        </button>
      </div>
    </div>
  );
}
