import {
  ArrowLeft,
  Download,
  FileText,
  Gift,
  ShieldCheck,
  Trophy,
  Users,
  UserX,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Participant } from "./FileUpload";
import type { DrawRecord, ThemePack } from "@shared/campaignSchema";

interface ReportViewProps {
  campaignSlug?: string;
  campaignName?: string;
  theme?: ThemePack;
  winners: Participant[];
  participants: Participant[];
  draws?: DrawRecord[];
  onBack: () => void;
  onNewLottery: () => void;
}

export default function ReportView({
  campaignSlug,
  campaignName,
  theme,
  winners,
  participants,
  draws = [],
  onBack,
  onNewLottery,
}: ReportViewProps) {
  const confirmedDraws = draws.filter((d) => d.status === "confirmed");
  const absentDraws = draws.filter((d) => d.status === "absent");
  const winnerNumbers = new Set(winners.map((w) => w.numero));
  const notSelected = participants.filter((p) => !winnerNumbers.has(p.numero));

  const downloadCSV = () => {
    const header = "Ordem,Número,Nome,Setor,Grupo,Prêmio,Status,Auditoria_SHA256,Data_Hora\n";
    const rows =
      draws.length > 0
        ? draws
            .map(
              (d, i) =>
                `${i + 1},${d.participantNumero},"${d.participantNome.replace(/"/g, '""')}","${(d.participantSetor ?? "").replace(/"/g, '""')}","${(d.prizeGroupName ?? "").replace(/"/g, '""')}","${(d.prizeTitle ?? "").replace(/"/g, '""')}",${d.status === "absent" ? "Ausente" : "Confirmado"},${d.auditHash},${d.drawnAt}`
            )
            .join("\n")
        : winners
            .map((w, i) => `${i + 1},${w.numero},"${w.nome.replace(/"/g, '""')}",,,,Confirmado,,`)
            .join("\n");

    const csv = `\uFEFF${header}${rows}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);

    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `relatorio-${campaignSlug ?? "sorteio-pmm"}-${new Date().toISOString().split("T")[0]}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5 sm:space-y-7">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="clay-title font-display text-2xl sm:text-3xl">
            Relatório & Ata do Sorteio
          </h2>
          <p className="text-sm sm:text-base text-[#18364a]/75 font-extrabold">
            {campaignName || "Resultado final auditado com todos os bilhetes premiados"}
          </p>
        </div>
        <div className="w-full sm:w-auto grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onBack}
            data-testid="button-back"
            className="clay-btn clay-btn-cream inline-flex items-center justify-center rounded-2xl px-4 py-2.5 min-h-[42px] text-sm font-black"
          >
            <ArrowLeft className="w-4 h-4 mr-2 text-[#1e7880] shrink-0" />
            Voltar
          </button>
          <button
            type="button"
            onClick={onNewLottery}
            data-testid="button-new-lottery"
            className="clay-btn clay-btn-cream inline-flex items-center justify-center rounded-2xl px-4 py-2.5 min-h-[42px] text-sm font-black"
          >
            <FileText className="w-4 h-4 mr-2 text-[#f6a429] shrink-0" />
            Reiniciar
          </button>
          <button
            type="button"
            onClick={downloadCSV}
            data-testid="button-download-csv"
            className="col-span-2 sm:col-span-1 clay-btn clay-btn-coral inline-flex items-center justify-center rounded-2xl px-5 py-2.5 min-h-[44px] text-sm font-black"
          >
            <Download className="w-4 h-4 mr-2 shrink-0" />
            Exportar CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="clay-card p-4 sm:p-5 flex items-center gap-3 sm:gap-4">
          <div className="clay-icon-tile p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#ffdf75] to-[#f6a429] border-2 border-white/50 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 sm:w-6 sm:h-6 text-[#18364a]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-extrabold text-[#18364a]/65 truncate">Participantes</p>
            <p className="font-display text-2xl sm:text-3xl text-[#18364a] tabular-nums" data-testid="stat-total">
              {participants.length}
            </p>
          </div>
        </div>

        <div className="clay-card p-4 sm:p-5 flex items-center gap-3 sm:gap-4">
          <div className="clay-icon-tile p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#f6838d] to-[#e45a67] border-2 border-white/40 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-[#ffe899]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-extrabold text-[#18364a]/65 truncate">Vencedores</p>
            <p className="font-display text-2xl sm:text-3xl text-[#d64958] tabular-nums" data-testid="stat-winners">
              {confirmedDraws.length || winners.length}
            </p>
          </div>
        </div>

        <div className="clay-card p-4 sm:p-5 flex items-center gap-3 sm:gap-4">
          <div className="clay-icon-tile p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#28949d] to-[#1b6f78] border-2 border-white/35 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 sm:w-6 sm:h-6 text-[#fffdf9]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-extrabold text-[#18364a]/65 truncate">Não Sorteados</p>
            <p className="font-display text-2xl sm:text-3xl text-[#1e7880] tabular-nums" data-testid="stat-remaining">
              {notSelected.length}
            </p>
          </div>
        </div>

        <div className="clay-card p-4 sm:p-5 flex items-center gap-3 sm:gap-4">
          <div className="clay-icon-tile p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-200 border-2 border-white/50 flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5 sm:w-6 sm:h-6 text-slate-700" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-extrabold text-[#18364a]/65 truncate">Ausentes</p>
            <p className="font-display text-2xl sm:text-3xl text-slate-700 tabular-nums">{absentDraws.length}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
        <section className="clay-card-teal text-[#fffdf9] p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-xl text-[#ffe078] flex items-center gap-2">
              <Trophy className="w-5 h-5" />
              Premiados & Auditoria
            </h3>
            <span className="clay-pill bg-gradient-to-b from-[#ffe078] to-[#f7bc32] text-[#18364a] rounded-full px-3.5 py-0.5 text-xs font-black font-mono">
              {draws.length > 0 ? confirmedDraws.length : winners.length}
            </span>
          </div>
          <ScrollArea className="h-[340px] pr-3">
            <div className="space-y-2.5">
              {draws.length > 0
                ? draws.map((draw, index) => (
                    <div
                      key={draw.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-2xl border ${
                        draw.status === "absent"
                          ? "bg-red-950/30 border-red-300/30 opacity-75"
                          : "bg-white/10 border-white/15"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-black text-[#ffe078]">
                            #{draw.participantNumero}
                          </span>
                          <span className="font-black text-sm truncate">
                            {index + 1}. {draw.participantNome}
                          </span>
                          {draw.status === "absent" && (
                            <span className="rounded-full bg-red-500/80 px-2 py-0.5 text-[10px] font-black uppercase">
                              Ausente
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap text-[11px] text-white/80 mt-0.5">
                          {draw.prizeGroupName && (
                            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-black">
                              {draw.prizeGroupName}
                            </span>
                          )}
                          {draw.prizeTitle && (
                            <span className="inline-flex items-center gap-1">
                              <Gift className="w-3 h-3" /> {draw.prizeTitle}
                            </span>
                          )}
                          {draw.participantSetor && <span>• {draw.participantSetor}</span>}
                          <span className="inline-flex items-center gap-1 font-mono opacity-75">
                            <ShieldCheck className="w-3 h-3" /> {draw.auditHash}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                : winners.map((winner, index) => (
                    <div
                      key={winner.numero}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/10 border border-white/15"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs font-black text-[#ffe078]">
                          {index + 1}º
                        </span>
                        <span className="font-black text-sm truncate">{winner.nome}</span>
                      </div>
                      <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-full bg-white/15">
                        #{winner.numero}
                      </span>
                    </div>
                  ))}
            </div>
          </ScrollArea>
        </section>

        <section className="clay-card p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-xl text-[#18364a] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#1e7880]" />
              Não sorteados
            </h3>
            <span className="rounded-full bg-[#18364a]/10 text-[#18364a] px-3.5 py-0.5 text-xs font-black font-mono">
              {notSelected.length}
            </span>
          </div>
          <ScrollArea className="h-[340px] pr-3">
            {notSelected.length === 0 ? (
              <p className="text-sm font-bold text-[#18364a]/60 text-center py-10">
                Todos os participantes já foram sorteados!
              </p>
            ) : (
              <div className="space-y-2">
                {notSelected.map((p) => (
                  <div
                    key={p.numero}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-[#18364a]/10"
                  >
                    <span className="font-bold text-sm text-[#18364a] truncate">{p.nome}</span>
                    <span className="font-mono text-xs font-black text-[#1e7880]">#{p.numero}</span>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </section>
      </div>
    </div>
  );
}
