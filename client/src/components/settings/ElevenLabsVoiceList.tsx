import { useMemo, useState } from "react";
import { Check, Copy, Loader2, Play, Search, Square, Trash2, Volume2 } from "lucide-react";
import {
  deleteElevenLabsVoice,
  type ElevenLabsVoiceSummary,
} from "@/lib/elevenlabsApi";
import { testElevenLabsVoice } from "@/lib/settingsApi";
import { useAudioPreviewPlayer } from "@/hooks/useElevenLabsVoices";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ElevenLabsVoiceListProps {
  voices: ElevenLabsVoiceSummary[];
  selectedPrimaryId: string;
  selectedSecretId: string;
  selectedRenatoId?: string;
  selectedBeatrizId?: string;
  onSelectPrimary: (voiceId: string) => void;
  onSelectSecret: (voiceId: string) => void;
  onSelectRenato?: (voiceId: string) => void;
  onSelectBeatriz?: (voiceId: string) => void;
  onDeleted: (
    voiceId: string,
    clearedSlots: Array<"default" | "secret" | "renato" | "beatriz">
  ) => Promise<void> | void;
}

type CategoryFilter = "all" | "custom" | "premade";

function formatShortId(voiceId: string): string {
  if (voiceId.length <= 14) return voiceId;
  return `${voiceId.slice(0, 6)}…${voiceId.slice(-4)}`;
}

export default function ElevenLabsVoiceList({
  voices,
  selectedPrimaryId,
  selectedSecretId,
  selectedRenatoId,
  selectedBeatrizId,
  onSelectPrimary,
  onSelectSecret,
  onSelectRenato,
  onSelectBeatriz,
  onDeleted,
}: ElevenLabsVoiceListProps) {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [voiceToDelete, setVoiceToDelete] = useState<ElevenLabsVoiceSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [testingCreditId, setTestingCreditId] = useState<string | null>(null);

  const { playingId, playUrl, playBlob, stop } = useAudioPreviewPlayer((msg) => {
    toast({ title: "Erro ao reproduzir preview", description: msg, variant: "destructive" });
  });

  const filteredVoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return voices.filter((voice) => {
      if (filter === "custom" && !voice.isCustom) return false;
      if (filter === "premade" && (voice.isCustom || voice.category !== "premade")) return false;
      if (!q) return true;
      return (
        voice.name.toLowerCase().includes(q) ||
        voice.voiceId.toLowerCase().includes(q) ||
        voice.category.toLowerCase().includes(q) ||
        voice.languages.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [voices, search, filter]);

  const handleCopyId = async (voiceId: string) => {
    try {
      await navigator.clipboard.writeText(voiceId);
      setCopiedId(voiceId);
      setTimeout(() => setCopiedId((prev) => (prev === voiceId ? null : prev)), 1500);
    } catch {
      toast({ title: "Não foi possível copiar o ID", variant: "destructive" });
    }
  };

  const handleConfirmDelete = async () => {
    if (!voiceToDelete) return;
    setDeleting(true);
    try {
      const res = await deleteElevenLabsVoice(voiceToDelete.voiceId);
      await onDeleted(voiceToDelete.voiceId, res.clearedSlots);
      toast({
        title: "Voz excluída da ElevenLabs",
        description: `A voz "${voiceToDelete.name}" foi removida da sua conta.`,
      });
      setVoiceToDelete(null);
    } catch (err) {
      toast({
        title: "Falha ao excluir voz",
        description: err instanceof Error ? err.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleCreditTest = async (voice: ElevenLabsVoiceSummary) => {
    setTestingCreditId(voice.voiceId);
    try {
      const blob = await testElevenLabsVoice("default", voice.voiceId);
      await playBlob(`credit-${voice.voiceId}`, blob);
    } catch (err) {
      toast({
        title: "Erro ao gerar teste curto",
        description: err instanceof Error ? err.message : "Falha na síntese.",
        variant: "destructive",
      });
    } finally {
      setTestingCreditId(null);
    }
  };

  return (
    <div
      data-testid="elevenlabs-voice-list"
      className="rounded-xl border border-[#DFDDD3] bg-[#F4F3EE]/60 p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#71858E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar voz por nome, idioma ou ID..."
            className="w-full rounded-lg border border-[#C6C2B5] bg-white pl-8 pr-3 py-1.5 text-xs text-[#0F2933] placeholder:text-[#71858E] focus:border-[#0D6E6E] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#DFDDD3] bg-white p-0.5">
          {(
            [
              { id: "all", label: "Todas" },
              { id: "custom", label: "Clonadas / Minhas" },
              { id: "premade", label: "Premade" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                filter === tab.id
                  ? "bg-[#0F2933] text-white"
                  : "text-[#4E636C] hover:text-[#0F2933]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredVoices.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-4">
          Nenhuma voz encontrada para os filtros selecionados.
        </p>
      ) : (
        <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
          {filteredVoices.map((voice) => {
            const isPrimary = selectedPrimaryId === voice.voiceId;
            const isSecret = selectedSecretId === voice.voiceId;
            const isRenato = selectedRenatoId === voice.voiceId;
            const isBeatriz = selectedBeatrizId === voice.voiceId;
            const isPlaying = playingId === `list-${voice.voiceId}` || playingId === `credit-${voice.voiceId}`;

            return (
              <div
                key={voice.voiceId}
                className="rounded-xl border border-[#DFDDD3] bg-white p-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#0F2933] truncate">
                      {voice.name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        voice.isCustom
                          ? "bg-[#E3F2F2] text-[#0D6E6E] border border-[#C0E0E0]"
                          : "bg-[#F4F3EE] text-[#4E636C]"
                      }`}
                    >
                      {voice.category}
                    </span>
                    {voice.languages.slice(0, 2).map((lang) => (
                      <span
                        key={lang}
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono">
                    <span>{formatShortId(voice.voiceId)}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyId(voice.voiceId)}
                      title="Copiar Voice ID"
                      className="text-slate-400 hover:text-slate-700"
                    >
                      {copiedId === voice.voiceId ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                    {voice.labels.accent && (
                      <span className="font-sans text-slate-400">· {voice.labels.accent}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {voice.previewUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        isPlaying
                          ? stop()
                          : void playUrl(`list-${voice.voiceId}`, voice.previewUrl!)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700"
                    >
                      {isPlaying ? (
                        <>
                          <Square className="w-3 h-3 text-rose-600" />
                          Parar
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 text-[#0D6E6E]" />
                          Preview
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleCreditTest(voice)}
                      disabled={testingCreditId === voice.voiceId}
                      title="Sem URL de preview gratuita; gera teste curto usando créditos"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-45"
                    >
                      {testingCreditId === voice.voiceId ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      Testar (usa créditos)
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectPrimary(voice.voiceId)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold border transition ${
                      isPrimary
                        ? "bg-[#0F2933] text-white border-[#0F2933]"
                        : "bg-white text-[#4E636C] border-[#DFDDD3] hover:bg-[#F4F3EE]"
                    }`}
                  >
                    {isPrimary ? "Principal ✓" : "Principal"}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectSecret(voice.voiceId)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold border transition ${
                      isSecret
                        ? "bg-[#0D6E6E] text-white border-[#0D6E6E]"
                        : "bg-white text-[#4E636C] border-[#DFDDD3] hover:bg-[#F4F3EE]"
                    }`}
                  >
                    {isSecret ? "Secreta ✓" : "Secreta"}
                  </button>

                  {onSelectRenato && (
                    <button
                      type="button"
                      onClick={() => onSelectRenato(voice.voiceId)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold border transition ${
                        isRenato
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {isRenato ? "RenatoJr ✓" : "RenatoJr"}
                    </button>
                  )}

                  {onSelectBeatriz && (
                    <button
                      type="button"
                      onClick={() => onSelectBeatriz(voice.voiceId)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold border transition ${
                        isBeatriz
                          ? "bg-violet-600 text-white border-violet-600"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {isBeatriz ? "Beatriz ✓" : "Beatriz"}
                    </button>
                  )}

                  {voice.isCustom && (
                    <button
                      type="button"
                      onClick={() => setVoiceToDelete(voice)}
                      title="Excluir voz customizada"
                      className="inline-flex items-center rounded-lg border border-slate-200 bg-white hover:bg-rose-50 p-1.5 text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog
        open={Boolean(voiceToDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setVoiceToDelete(null);
        }}
      >
        <AlertDialogContent className="bg-white border-slate-200 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir voz "{voiceToDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação remove permanentemente a voz customizada da sua conta ElevenLabs. Se ela estiver selecionada como voz principal ou secreta, o vínculo salvo será limpo automaticamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
              disabled={deleting}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {deleting ? "Excluindo..." : "Excluir voz"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
