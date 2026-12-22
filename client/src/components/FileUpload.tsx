import { useCallback, useState } from "react";
import { Upload, FileText, AlertCircle, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export interface Participant {
  numero: number;
  nome: string;
}

interface FileUploadProps {
  onParticipantsLoaded: (participants: Participant[]) => void;
  isDisabled?: boolean;
}

export default function FileUpload({ onParticipantsLoaded, isDisabled = false }: FileUploadProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [participantCount, setParticipantCount] = useState<number>(0);

  const parseCSV = (text: string): Participant[] => {
    const lines = text.trim().split("\n");
    const participants: Participant[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const parts = line.split(/[,;\t]/);
      if (parts.length >= 2) {
        const numero = parseInt(parts[0].trim(), 10);
        const nome = parts.slice(1).join(" ").trim();

        if (!isNaN(numero) && nome) {
          participants.push({ numero, nome });
        }
      }
    }

    return participants;
  };

  const handleFile = useCallback(
    (file: File) => {
      if (!file.name.endsWith(".csv") && !file.type.includes("csv") && !file.type.includes("text")) {
        setError("Por favor, selecione um arquivo CSV válido.");
        return;
      }

      setError(null);
      const reader = new FileReader();

      reader.onload = (e) => {
        try {
          const text = e.target?.result as string;
          const participants = parseCSV(text);

          if (participants.length === 0) {
            setError(
              "Nenhum participante encontrado no arquivo. Verifique o formato (número, nome)."
            );
            return;
          }

          setFileName(file.name);
          setParticipantCount(participants.length);
          onParticipantsLoaded(participants);
        } catch {
          setError("Erro ao processar o arquivo. Verifique o formato.");
        }
      };

      reader.onerror = () => {
        setError("Erro ao ler o arquivo.");
      };

      reader.readAsText(file);
    },
    [onParticipantsLoaded]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);

      if (isDisabled) return;

      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile, isDisabled]
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      if (!isDisabled) setIsDragOver(true);
    },
    [isDisabled]
  );

  const handleDragLeave = useCallback(() => {
    setIsDragOver(false);
  }, []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  return (
    <div className={`clay-card p-6 ${isDisabled ? "opacity-50" : ""}`}>
      <div
        data-testid="dropzone-upload"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`
          relative border-[3px] border-dashed rounded-[22px] p-8 text-center transition-colors cursor-pointer
          ${
            isDragOver
              ? "border-[#1e7880] bg-[#e4f5f4]"
              : "border-[#18364a]/25 bg-gradient-to-b from-[#fdf8f0] to-[#fffdf9]"
          }
          ${isDisabled ? "cursor-not-allowed" : "hover:border-[#1e7880] hover:bg-[#eef9f8]"}
        `}
      >
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={handleInputChange}
          disabled={isDisabled}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
          data-testid="input-file-upload"
        />

        <div className="flex flex-col items-center gap-4">
          {fileName ? (
            <>
              <div className="clay-icon-tile w-16 h-16 rounded-2xl bg-gradient-to-b from-[#34c4a2] to-[#1e967b] text-white flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2">
                  <FileText className="w-4 h-4 text-[#1e7880]" />
                  <span className="font-black text-[#18364a]" data-testid="text-filename">
                    {fileName}
                  </span>
                </div>
                <Badge variant="secondary" data-testid="badge-participant-count">
                  {participantCount} participantes carregados
                </Badge>
              </div>
            </>
          ) : (
            <>
              <div
                className={`clay-icon-tile w-16 h-16 rounded-2xl border-2 border-white/50 flex items-center justify-center transition-colors ${
                  isDragOver
                    ? "bg-gradient-to-b from-[#28949d] to-[#1b6f78] text-[#ffe27a]"
                    : "bg-gradient-to-b from-[#ffdf75] to-[#f6a429] text-[#18364a]"
                }`}
              >
                <Upload className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-lg sm:text-xl text-[#18364a]">
                  Arraste o arquivo CSV aqui
                </p>
                <p className="text-sm font-bold text-[#18364a]/70">ou clique para selecionar</p>
              </div>
              <p className="text-xs font-bold text-[#18364a]/60 bg-[#18364a]/[0.05] px-3 py-1 rounded-full">
                Formato: número, nome do participante
              </p>
            </>
          )}
        </div>
      </div>

      {error && (
        <div
          className="mt-4 p-3.5 bg-[#f48b97]/15 border-2 border-[#e45a67] rounded-2xl flex items-start gap-2"
          data-testid="error-upload"
        >
          <AlertCircle className="w-4 h-4 text-[#c23b4a] mt-0.5 flex-shrink-0" />
          <p className="text-sm font-bold text-[#a92e3d]">{error}</p>
        </div>
      )}
    </div>
  );
}
