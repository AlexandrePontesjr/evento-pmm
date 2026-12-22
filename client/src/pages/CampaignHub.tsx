import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  Camera,
  Gift,
  Images,
  Layers,
  MoreHorizontal,
  Palette,
  Play,
  Plus,
  QrCode,
  Smartphone,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { campaignApi } from "@/lib/campaignApi";
import HubLayout from "@/components/HubLayout";
import type { CampaignSummary, CampaignTemplate } from "@shared/campaignSchema";

export default function CampaignHub() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [templates, setTemplates] = useState<CampaignTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newCheckinMode, setNewCheckinMode] = useState<
    "pre_registered" | "open_registration" | "disabled"
  >("pre_registered");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [cmpRes, tplRes] = await Promise.all([
        campaignApi.listCampaigns(),
        campaignApi.listTemplates(),
      ]);
      setCampaigns(cmpRes.campaigns);
      setTemplates(tplRes.templates);
      if (tplRes.templates[0] && !selectedTemplateId) {
        setSelectedTemplateId(tplRes.templates[0].id);
      }
    } catch (err) {
      toast({
        title: "Erro ao carregar eventos",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCreateCampaign = async () => {
    const cleanName = newName.trim();
    if (cleanName.length < 2) {
      toast({ title: "Informe o nome do evento", variant: "destructive" });
      return;
    }

    setIsCreating(true);
    try {
      const res = await campaignApi.createCampaign({
        name: cleanName,
        description: newDescription.trim() || undefined,
        checkinMode: newCheckinMode,
        templateId: selectedTemplateId || undefined,
      });
      setIsCreateOpen(false);
      setNewName("");
      setNewDescription("");
      toast({ title: "Evento criado!", description: res.campaign.name });
      setLocation(`/evento/${res.campaign.slug}/estudio`);
    } catch (err) {
      toast({
        title: "Erro ao criar evento",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (cmp: CampaignSummary) => {
    if (!window.confirm(`Remover o evento "${cmp.name}"?`)) return;
    try {
      await campaignApi.deleteCampaign(cmp.slug);
      toast({ title: "Evento removido" });
      void loadData();
    } catch (err) {
      toast({
        title: "Não foi possível excluir",
        description: err instanceof Error ? err.message : "Sem permissão.",
        variant: "destructive",
      });
    }
  };

  return (
    <HubLayout
      activeTab="events"
      headerActions={
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          data-testid="button-new-campaign"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 min-h-[38px] sm:min-h-[40px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Novo Evento</span>
        </button>
      }
    >
      <div className="space-y-8 sm:space-y-10">
        <header className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight">
              Escolha um evento ou crie um novo tema
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Cada campanha carrega sua própria identidade visual, estilo de palco (Caixa 3D, Bola de Cristal 3D, Roleta 3D ou Palco Institucional), prêmios, avatares, vozes e check-in via QR Code.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex gap-2.5 shrink-0 w-full md:w-auto">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-center sm:min-w-[104px]">
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">{campaigns.length}</div>
              <div className="text-[11px] font-semibold text-slate-500">Eventos</div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-center sm:min-w-[104px]">
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">{templates.length}</div>
              <div className="text-[11px] font-semibold text-slate-500">Templates</div>
            </div>
          </div>
        </header>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Eventos & Campanhas ({campaigns.length})
            </h2>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden shadow-sm animate-pulse"
                >
                  <div className="h-2.5 w-full bg-slate-200" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-24 rounded bg-slate-200" />
                    <div className="h-5 w-3/4 rounded bg-slate-200" />
                    <div className="h-3 w-full rounded bg-slate-100" />
                    <div className="flex gap-2 pt-2">
                      <div className="h-6 w-14 rounded-lg bg-slate-100" />
                      <div className="h-6 w-20 rounded-lg bg-slate-100" />
                    </div>
                  </div>
                  <div className="px-5 pb-4 pt-3 border-t border-slate-100 space-y-2">
                    <div className="h-10 w-full rounded-xl bg-slate-200" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {campaigns.map((cmp) => (
                <article
                  key={cmp.id}
                  data-testid={`campaign-card-${cmp.slug}`}
                  className="rounded-2xl bg-white border border-slate-200/90 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div
                      className="h-2.5 w-full"
                      style={{
                        background: `linear-gradient(90deg, ${cmp.themePreview.primary}, ${cmp.themePreview.accent}, ${cmp.themePreview.secondary})`,
                      }}
                    />
                    <div className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[11px] font-semibold text-slate-400">
                              /{cmp.slug}
                            </span>
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                              {cmp.themePreview.uiStyle}
                            </span>
                          </div>
                          <h3 className="font-bold text-lg text-slate-900 mt-1 leading-snug">
                            {cmp.name}
                          </h3>
                        </div>
                        <div className="flex -space-x-1.5 shrink-0 pt-0.5" title="Paleta do tema">
                          {[
                            cmp.themePreview.primary,
                            cmp.themePreview.secondary,
                            cmp.themePreview.accent,
                          ].map((hex, i) => (
                            <span
                              key={i}
                              className="w-5 h-5 rounded-full border-2 border-white shadow-sm"
                              style={{ background: hex }}
                            />
                          ))}
                        </div>
                      </div>

                      {cmp.description && (
                        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                          {cmp.description}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          <Users className="w-3.5 h-3.5 text-slate-500" />
                          {cmp.participantCount}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          <Gift className="w-3.5 h-3.5 text-slate-500" />
                          {cmp.prizeCount} prêmios
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-xs font-semibold text-amber-800">
                          <Trophy className="w-3.5 h-3.5 text-amber-600" />
                          {cmp.confirmedDrawCount}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-slate-100 space-y-2">
                    <button
                      type="button"
                      onClick={() => setLocation(`/evento/${cmp.slug}`)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-bold text-white shadow-sm transition hover:opacity-95 active:scale-[0.99]"
                      style={{ background: cmp.themePreview.primary }}
                    >
                      <Play className="w-4 h-4" />
                      Abrir Evento
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLocation(`/evento/${cmp.slug}/estudio`)}
                        title="Configurar Visual, Palco, Prêmios e Vozes"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-700 transition"
                      >
                        <Palette className="w-3.5 h-3.5 shrink-0" />
                        <span>Editar Tema</span>
                      </button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label="Mais ações do evento"
                            data-testid={`button-campaign-more-${cmp.slug}`}
                            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 min-w-[40px] min-h-[40px] p-2 text-slate-600 transition"
                          >
                            <MoreHorizontal className="w-4 h-4 shrink-0" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 rounded-xl">
                          <DropdownMenuItem
                            onClick={() => setLocation(`/evento/${cmp.slug}/controle`)}
                            className="cursor-pointer gap-2"
                          >
                            <Smartphone className="w-4 h-4 text-slate-500" />
                            <span>Controle Remoto</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setLocation(`/evento/${cmp.slug}/checkin`)}
                            className="cursor-pointer gap-2"
                          >
                            <QrCode className="w-4 h-4 text-emerald-700" />
                            <span>Check-in QR Code</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setLocation(`/evento/${cmp.slug}/participantes`)}
                            data-testid={`button-campaign-participants-${cmp.slug}`}
                            className="cursor-pointer gap-2"
                          >
                            <Users className="w-4 h-4 text-[#1e7880]" />
                            <span>Lista & Check-in</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setLocation(`/evento/${cmp.slug}/checkin-qr`)}
                            className="cursor-pointer gap-2"
                          >
                            <QrCode className="w-4 h-4 text-[#1e7880]" />
                            <span>Tela QR / Cartaz A4</span>
                          </DropdownMenuItem>
                          {campaigns.length > 1 && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => void handleDelete(cmp)}
                                className="cursor-pointer gap-2 text-rose-600 focus:text-rose-600 focus:bg-rose-50"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>Excluir evento</span>
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-slate-700" />
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Biblioteca de Templates ({templates.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-4 h-4 rounded-full border border-white shadow-sm"
                      style={{ background: tpl.theme.palette.primary }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-white shadow-sm"
                      style={{ background: tpl.theme.palette.secondary }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-white shadow-sm"
                      style={{ background: tpl.theme.palette.accent }}
                    />
                    <span className="text-[10px] font-semibold uppercase text-slate-500 ml-auto bg-slate-100 px-2 py-0.5 rounded-md">
                      {tpl.theme.stage.uiStyle} • {tpl.theme.stage.stageType}
                    </span>
                  </div>
                  <h3 className="font-bold text-base text-slate-900">{tpl.name}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">{tpl.description}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {tpl.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setNewName(`${tpl.name} 2026`);
                    setIsCreateOpen(true);
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 py-2 text-xs font-bold text-slate-800 w-full transition"
                >
                  Usar este template
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-xl w-[94vw] max-h-[90dvh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-white border border-slate-200 text-slate-900 p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-extrabold flex items-center gap-2">
              <Plus className="w-5 h-5 text-slate-700" />
              Novo Evento de Sorteio
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              Escolha um template visual inicial e personalize cores, palco, prêmios, participantes e vozes no painel do evento.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-slate-500">Template Base</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`p-3.5 rounded-2xl border-2 text-left transition ${
                      selectedTemplateId === tpl.id
                        ? "border-slate-900 bg-slate-50"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ background: tpl.theme.palette.primary }}
                      />
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ background: tpl.theme.palette.secondary }}
                      />
                      <span className="text-[10px] font-semibold uppercase text-slate-400 ml-auto">
                        {tpl.theme.stage.uiStyle}
                      </span>
                    </div>
                    <div className="font-bold text-sm">{tpl.name}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                      {tpl.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-600">Nome do Evento *</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Evento SEMAD 2026"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm font-medium"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-600">Descrição (opcional)</label>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Breve descrição exibida no hub de eventos"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm font-medium"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-600">Modo de Check-in QR Code</label>
                <select
                  value={newCheckinMode}
                  onChange={(e) =>
                    setNewCheckinMode(
                      e.target.value as "pre_registered" | "open_registration" | "disabled"
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm font-medium"
                >
                  <option value="pre_registered">
                    Pré-registrado (participante busca seu nome na lista)
                  </option>
                  <option value="open_registration">
                    Aberto para inscrição na hora (gera número automático)
                  </option>
                  <option value="disabled">Desativado</option>
                </select>
              </div>
            </div>
          </div>

          <DialogFooter className="flex-col-reverse sm:flex-row gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleCreateCampaign()}
              disabled={isCreating}
              data-testid="button-confirm-create-campaign"
              className="w-full sm:w-auto rounded-xl bg-slate-900 hover:bg-slate-800 px-6 py-2.5 min-h-[42px] text-sm font-bold text-white disabled:opacity-50"
            >
              {isCreating ? "Criando..." : "Criar e Configurar"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </HubLayout>
  );
}
