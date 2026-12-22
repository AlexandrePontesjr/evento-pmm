import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { AlertTriangle, Loader2, Mic, Play, Square, Trash2, Upload } from "lucide-react";
import {
  cloneElevenLabsVoice,
  type ElevenLabsSubscriptionSummary,
} from "@/lib/elevenlabsApi";
import { useAudioPreviewPlayer } from "@/hooks/useElevenLabsVoices";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const MAX_FILES = 10;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 25 * 1024 * 1024;

interface ElevenLabsVoiceCloneModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscription: ElevenLabsSubscriptionSummary | null;
  onCloned: (
    voiceId: string,
    assignSlot: "none" | "default" | "secret" | "renato" | "beatriz"
  ) => Promise<void> | void;
}

interface SampleItem {
  id: string;
  file: File;
}

function pickSupportedRecorderMime(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return { mimeType: "", ext: "webm" };
  }
  const candidates = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/mp4", ext: "mp4" },
    { mimeType: "audio/ogg;codecs=opus", ext: "ogg" },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: "", ext: "webm" };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(secs: number): string {
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export default function ElevenLabsVoiceCloneModal({
  open,
  onOpenChange,
  subscription,
  onCloned,
}: ElevenLabsVoiceCloneModalProps) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [removeBackgroundNoise, setRemoveBackgroundNoise] = useState(true);
  const [assignSlot, setAssignSlot] = useState<"none" | "default" | "secret" | "renato" | "beatriz">("none");
  const [inputMode, setInputMode] = useState<"upload" | "mic">("upload");
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Microphone recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { playingId, playBlob, stop: stopPreview } = useAudioPreviewPlayer((msg) => {
    toast({ title: "Erro ao reproduzir amostra", description: msg, variant: "destructive" });
  });

  const cleanupRecording = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop errors during cleanup
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    chunksRef.current = [];
    setIsRecording(false);
    setRecordSeconds(0);
  }, []);

  useEffect(() => {
    if (!open) {
      cleanupRecording();
      stopPreview();
    }
    return () => {
      cleanupRecording();
      stopPreview();
    };
  }, [open, cleanupRecording, stopPreview]);

  const appendFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;
    const valid: SampleItem[] = [];
    for (const file of incoming) {
      if (file.size <= 0) {
        toast({ title: `Arquivo "${file.name}" está vazio`, variant: "destructive" });
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        toast({
          title: `Arquivo "${file.name}" excede 10 MB`,
          variant: "destructive",
        });
        continue;
      }
      valid.push({ id: `${file.name}-${Date.now()}-${Math.random()}`, file });
    }

    setSamples((prev) => {
      const next = [...prev, ...valid].slice(0, MAX_FILES);
      const total = next.reduce((acc, item) => acc + item.file.size, 0);
      if (total > MAX_TOTAL_BYTES) {
        toast({
          title: "Limite de 25 MB excedido",
          description: "Remova uma amostra antes de adicionar mais arquivos.",
          variant: "destructive",
        });
        return prev;
      }
      return next;
    });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    appendFiles(files);
    e.target.value = "";
  };

  const handleStartRecording = async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      const insecureIp = typeof window !== "undefined" && window.isSecureContext === false;
      toast({
        title: "Microfone indisponível",
        description: insecureIp
          ? "Para gravar via IP na rede, acesse o aplicativo em HTTPS (porta 5443) ou envie um arquivo de áudio."
          : "Este navegador não suporta gravação de áudio via MediaRecorder.",
        variant: "destructive",
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const { mimeType, ext } = pickSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size > 0) {
          const fileName = `gravacao-${samples.length + 1}.${ext}`;
          const recordedFile = new File([blob], fileName, { type: finalMime });
          appendFiles([recordedFile]);
        }
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecording(false);
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      cleanupRecording();
      toast({
        title: "Permissão de microfone negada",
        description: "Autorize o uso do microfone para gravar sua amostra.",
        variant: "destructive",
      });
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleSubmit = async () => {
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      toast({
        title: "Informe o nome da voz",
        description: "Use pelo menos 2 caracteres.",
        variant: "destructive",
      });
      return;
    }
    if (samples.length === 0) {
      toast({
        title: "Adicione pelo menos 1 amostra de áudio",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("name", cleanName);
      if (description.trim()) formData.append("description", description.trim());
      formData.append("removeBackgroundNoise", String(removeBackgroundNoise));
      for (const sample of samples) {
        formData.append("files", sample.file, sample.file.name);
      }

      const res = await cloneElevenLabsVoice(formData);
      toast({
        title: "Voz clonada com sucesso!",
        description: `Voice ID criado: ${res.voiceId}`,
      });
      await onCloned(res.voiceId, assignSlot);
      setName("");
      setDescription("");
      setSamples([]);
      setAssignSlot("none");
      onOpenChange(false);
    } catch (err) {
      toast({
        title: "Falha ao clonar voz",
        description: err instanceof Error ? err.message : "Verifique os áudios enviados.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const totalBytes = samples.reduce((acc, item) => acc + item.file.size, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white border-slate-200 rounded-2xl max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-slate-900">Clonar Nova Voz (Instant Voice Clone)</DialogTitle>
          <DialogDescription className="text-slate-500">
            Envie arquivos de áudio limpos ou grave pelo microfone (recomendado: 30s a 2 min sem ruído de fundo).
          </DialogDescription>
        </DialogHeader>

        {subscription && !subscription.canUseInstantVoiceCloning && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Sua assinatura atual (<strong>{subscription.tier}</strong>) indica que a clonagem instantânea exige um plano pago na ElevenLabs. O envio poderá retornar erro 402/403.
            </span>
          </div>
        )}

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Nome da Voz *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Locutor PMM 2026"
                data-testid="input-clone-voice-name"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Ao concluir, atribuir a:
              </label>
              <select
                value={assignSlot}
                onChange={(e) =>
                  setAssignSlot(e.target.value as "none" | "default" | "secret" | "renato" | "beatriz")
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="none">Apenas salvar na conta</option>
                <option value="default">Definir como Voz Principal (Botelhinho)</option>
                <option value="secret">Definir como Voz Secreta</option>
                <option value="renato">Definir como Voz RenatoJr</option>
                <option value="beatriz">Definir como Voz Beatriz</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Descrição (opcional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Voz masculina animada para sorteios institucionais"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={removeBackgroundNoise}
              onChange={(e) => setRemoveBackgroundNoise(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#1e7880]"
            />
            Remover ruído de fundo automaticamente (recomendado para gravações em microfone)
          </label>

          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setInputMode("upload")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                inputMode === "upload"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Enviar arquivos
            </button>
            <button
              type="button"
              onClick={() => setInputMode("mic")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                inputMode === "mic"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              Gravar no microfone
            </button>
          </div>

          {inputMode === "upload" ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center space-y-2">
              <p className="text-xs text-slate-600">
                Formatos aceitos: <code className="font-mono">.mp3, .wav, .m4a, .webm, .ogg</code> (máx. 10 MB por arquivo, 25 MB total).
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".mp3,.wav,.m4a,.webm,.ogg,audio/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-sm"
              >
                <Upload className="w-3.5 h-3.5 text-[#1e7880]" />
                Selecionar arquivos de áudio
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="rounded-lg bg-white border border-slate-200 p-3 text-xs text-slate-700 leading-relaxed">
                <div className="font-semibold text-slate-900 mb-1">
                  Texto sugerido para leitura natural (30–60s):
                </div>
                "Boa tarde a todos os servidores e convidados! É uma alegria imensa celebrar mais um ano de conquistas e dedicação na Prefeitura. Preparem seus números da sorte, porque hoje teremos prêmios especiais, muita emoção e momentos inesquecíveis juntos!"
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      isRecording ? "bg-rose-600 animate-pulse" : "bg-slate-300"
                    }`}
                  />
                  <span>
                    {isRecording
                      ? `Gravando: ${formatDuration(recordSeconds)}`
                      : "Pronto para gravar"}
                  </span>
                </div>

                {!isRecording ? (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Iniciar gravação
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Parar e adicionar amostra
                  </button>
                )}
              </div>
            </div>
          )}

          {samples.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Amostras adicionadas ({samples.length}/{MAX_FILES})</span>
                <span className="text-slate-500 font-normal">Total: {formatBytes(totalBytes)}</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {samples.map((sample) => {
                  const isPlaying = playingId === sample.id;
                  return (
                    <div
                      key={sample.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-slate-800">{sample.file.name}</span>{" "}
                        <span className="text-slate-400">({formatBytes(sample.file.size)})</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            isPlaying ? stopPreview() : void playBlob(sample.id, sample.file)
                          }
                          className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {isPlaying ? <Square className="w-3 h-3 text-rose-600" /> : <Play className="w-3 h-3 text-[#1e7880]" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSamples((prev) => prev.filter((item) => item.id !== sample.id))
                          }
                          className="rounded-md border border-slate-200 p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting || isRecording}
            data-testid="button-submit-clone-voice"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-45"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Criar Voz Clonada
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
