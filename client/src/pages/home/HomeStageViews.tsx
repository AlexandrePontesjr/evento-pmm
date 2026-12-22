import { QrCode, UserPlus } from "lucide-react";
import { withBase } from "@/lib/basePath";
import FileUpload, { type Participant } from "@/components/FileUpload";
import type { ThemePack } from "@shared/campaignSchema";

export function HomeUploadView({
  theme, onParticipantsLoaded, onStartManual, onOpenQrOverlay,
}: {
  theme: ThemePack;
  onParticipantsLoaded: (participants: Participant[]) => void;
  onStartManual: () => void;
  onOpenQrOverlay: () => void;
}) {
  return (
    <div className="max-w-xl 2xl:max-w-2xl qhd:max-w-3xl uhd:max-w-4xl mx-auto space-y-6">
      <div className="text-center space-y-2">
        <h2 className="clay-title font-display text-2xl sm:text-4xl">Carregar Participantes</h2>
        <p className="opacity-75 font-extrabold">
          {theme.branding.subtitle || "Faça upload do arquivo CSV, use o QR Code de Check-in ou cole a lista nas configurações"}
        </p>
      </div>
      <FileUpload onParticipantsLoaded={onParticipantsLoaded} />
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onStartManual} data-testid="button-start-manual" className="clay-btn clay-btn-cream inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-black">
          <UserPlus className="w-4 h-4 text-[#e45a67]" />Começar lista manualmente
        </button>
        <button type="button" onClick={onOpenQrOverlay} className="clay-btn clay-btn-teal inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-black">
          <QrCode className="w-4 h-4" />Abrir QR Code Check-in
        </button>
      </div>
      <div className="clay-card p-5 space-y-3">
        <p className="text-sm font-black">Formato esperado do arquivo CSV:</p>
        <div className="clay-input font-mono text-xs rounded-2xl p-3.5 space-y-1">
          <p>1, Alexandre Pontes Silva Junior</p>
          <p>2, Laryssa Brandao Marinho Diniz</p>
          <p>3, Bernardo Soares Nascimento</p>
        </div>
        <p className="text-xs font-bold opacity-65">Dica: Você também pode colar listas ou adicionar prêmios em Configurações do evento.</p>
      </div>
    </div>
  );
}

export function HomeOfficialFooter({ theme }: { theme: ThemePack }) {
  return (
    <footer className={`pointer-events-none relative z-10 w-full pt-2 px-3 sm:px-4 flex items-center safe-bottom ${theme.stage.avatarMode !== "none" ? "pb-16 sm:pb-5 justify-center" : "pb-5 justify-center"}`}>
      <div className="pointer-events-auto apoio-oficial max-w-full">
        <div className="apoio-oficial__shadow">
          <div className="apoio-oficial__tag">
            <span className="apoio-oficial__hole" aria-hidden="true" />
            <div className="apoio-oficial__logo">
              <img src={withBase(theme.branding.logoUrl || "/pmm.svg")} alt={theme.branding.footerMeta} className="h-7 sm:h-9 qhd:h-11 uhd:h-14 w-auto block select-none shrink-0" data-testid="img-logo" />
            </div>
            <div className="apoio-oficial__sep" aria-hidden="true" />
            <div className="min-w-0 sm:whitespace-nowrap">
              <div className="apoio-oficial__eyebrow">{theme.branding.footerEyebrow}</div>
              <div className="apoio-oficial__meta">{theme.branding.footerMeta}</div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
