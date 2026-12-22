import { useEffect, useState } from "react";
import { Check, Loader2, Trash2, X } from "lucide-react";
import type { CampaignModules, CampaignParticipant } from "@shared/campaignSchema";
import { formatCheckinTime } from "../checkin/checkinHelpers";

type InlineConfirmMode = null | "undo" | "delete";

function InlineConfirmPill({
  label,
  tone,
  busy,
  onConfirm,
  onCancel,
}: {
  label: string;
  tone: "amber" | "rose";
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const toneClass =
    tone === "rose"
      ? "bg-rose-600 hover:bg-rose-700 text-white"
      : "bg-amber-600 hover:bg-amber-700 text-white";

  return (
    <div className="inline-flex items-center gap-1 shrink-0" role="group" aria-label={label}>
      <button
        type="button"
        disabled={busy}
        onClick={onConfirm}
        className={`inline-flex items-center justify-center rounded-xl px-3 min-h-[40px] text-xs font-extrabold transition active:scale-[0.97] disabled:opacity-50 ${toneClass}`}
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : label}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onCancel}
        aria-label="Cancelar"
        className="w-9 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

interface RowActionsProps {
  participant: CampaignParticipant;
  busy: boolean;
  confirmMode: InlineConfirmMode;
  setConfirmMode: (mode: InlineConfirmMode) => void;
  onTogglePresence: (p: CampaignParticipant) => void;
  onRemove: (p: CampaignParticipant) => void;
}

function RowActions({ participant: p, busy, confirmMode, setConfirmMode, onTogglePresence, onRemove }: RowActionsProps) {
  if (confirmMode === "delete") {
    return <InlineConfirmPill label="Excluir?" tone="rose" busy={busy} onConfirm={() => { setConfirmMode(null); onRemove(p); }} onCancel={() => setConfirmMode(null)} />;
  }
  if (confirmMode === "undo") {
    return <InlineConfirmPill label="Desmarcar?" tone="amber" busy={busy} onConfirm={() => { setConfirmMode(null); onTogglePresence(p); }} onCancel={() => setConfirmMode(null)} />;
  }
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        disabled={busy}
        onClick={() => (p.checkedIn ? setConfirmMode("undo") : onTogglePresence(p))}
        data-testid={`button-toggle-presence-${p.numero}`}
        className={`inline-flex items-center justify-center gap-1 rounded-xl px-3 min-h-[42px] text-xs font-extrabold border transition active:scale-[0.97] disabled:opacity-50 ${
          p.checkedIn ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-[#1e7880] hover:bg-[#155c63] text-white border-[#1e7880] shadow-sm"
        }`}
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : p.checkedIn ? <Check className="w-3.5 h-3.5" /> : null}
        <span>{p.checkedIn ? "Presente" : "Confirmar"}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setConfirmMode("delete")}
        aria-label={`Remover ${p.nome}`}
        data-testid={`button-delete-participant-${p.numero}`}
        className="w-9 h-[42px] flex items-center justify-center rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-100 transition active:scale-[0.97] disabled:opacity-50"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

interface ParticipantControlRowProps {
  participant: CampaignParticipant;
  modules?: CampaignModules;
  busy: boolean;
  onTogglePresence: (p: CampaignParticipant) => void;
  onRemove: (p: CampaignParticipant) => void;
}

function buildRowTags(p: CampaignParticipant, modules?: CampaignModules): string[] {
  if (!modules) return [];
  const tags: string[] = [];
  if (modules.kits.enabled && p.tamanhoBlusa && p.tamanhoBlusa !== "NAO_QUERO") tags.push(`Blusa ${p.tamanhoBlusa}`);
  if (modules.buffet.enabled && (p.possuiAlergia || p.restricaoAlimentar?.trim())) tags.push(p.possuiAlergia ? "Alergia" : "Restrição");
  if (modules.convidados.enabled && (p.acompanhantes?.length || p.possuiAcompanhante)) tags.push(`+${p.acompanhantes?.length || 1} acomp.`);
  if (modules.acessibilidade.enabled && p.acessibilidade?.items?.length) tags.push(`LBI: ${p.acessibilidade.items[0]}`);
  if (modules.sorteio.enabled && p.numeroSorte) tags.push(p.numeroSorte);
  return tags;
}

export function ParticipantControlRow({ participant: p, modules, busy, onTogglePresence, onRemove }: ParticipantControlRowProps) {
  const [confirmMode, setConfirmMode] = useState<InlineConfirmMode>(null);
  useEffect(() => {
    if (!confirmMode) return;
    const timer = window.setTimeout(() => setConfirmMode(null), 5000);
    return () => window.clearTimeout(timer);
  }, [confirmMode]);
  const meta = [p.setor || "Sem setor", p.cargo].filter(Boolean).join(" · ");
  const tags = buildRowTags(p, modules);

  return (
    <article
      data-testid={`control-participant-row-${p.numero}`}
      className={`rounded-2xl border px-3.5 py-3 flex items-center justify-between gap-2.5 transition ${
        p.checkedIn ? "bg-emerald-50/35 border-emerald-200/80" : "bg-white border-slate-200"
      }`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start gap-1.5">
          <span className="text-[11px] font-mono font-extrabold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md shrink-0 mt-0.5">#{p.numero}</span>
          <h3 className="text-[13.5px] sm:text-sm font-extrabold text-slate-900 leading-snug line-clamp-2 break-words">{p.nome}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500 pl-0.5">
          <span className="truncate max-w-full">{meta}</span>
          {p.peso > 1 && <span className="text-[#155c63] font-bold">peso {p.peso}</span>}
          {p.checkedIn && p.checkedInAt && <span className="text-emerald-700 font-bold">· {formatCheckinTime(p.checkedInAt)}</span>}
        </div>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pl-0.5">
            {tags.map((t) => <span key={t} className="rounded-full bg-[#E3F2F2] text-[#0D6E6E] px-2 py-0.5 text-[10px] font-bold">{t}</span>)}
          </div>
        )}
      </div>
      <RowActions participant={p} busy={busy} confirmMode={confirmMode} setConfirmMode={setConfirmMode} onTogglePresence={onTogglePresence} onRemove={onRemove} />
    </article>
  );
}
