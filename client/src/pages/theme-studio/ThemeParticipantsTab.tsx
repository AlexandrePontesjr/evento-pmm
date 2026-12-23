import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Database, FileSpreadsheet, Plus, Search, Trash2, Upload, UserCheck } from "lucide-react";
import type { CampaignParticipant } from "@shared/campaignSchema";
import type { PublicCampaign } from "@/lib/campaignApi";
import { ImportacaoLogSearchModal } from "@/components/participants/ImportacaoLogSearchModal";
import { normalizeText, type StatusFilter } from "../checkin/checkinHelpers";
import { parsePastedParticipants } from "./participantParser";

function BulkParticipantsPanel({
  rawPaste, setRawPaste, onImportPasted,
}: {
  rawPaste: string;
  setRawPaste: (v: string) => void;
  onImportPasted: (replaceAll: boolean) => void;
}) {
  const parsedCount = useMemo(
    () => (rawPaste.trim() ? parsePastedParticipants(rawPaste, 1).length : 0),
    [rawPaste]
  );

  return (
    <div className="rounded-xl border border-[#DFDDD3] bg-[#F4F3EE]/80 p-3.5 space-y-2.5">
      <p className="text-xs font-semibold text-[#4E636C]">
        Cole linhas separadas por vírgula, ponto e vírgula ou uma pessoa por linha (ex: <code>1, Maria Silva, SEMAD</code>).
      </p>
      <textarea value={rawPaste} onChange={(e) => setRawPaste(e.target.value)} rows={4} placeholder={"1, Maria Silva, SEMAD\n2, João Souza, DSTI\nAna Paula; RH"} className="w-full rounded-xl border border-[#C6C2B5] bg-white p-2.5 text-xs font-mono font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
      {parsedCount > 0 && (
        <div data-testid="participants-import-preview" className="rounded-xl bg-[#E3F2F2] border border-[#C0E0E0] px-3 py-2 text-xs font-bold text-[#0D6E6E]">
          Prévia: <strong>{parsedCount}</strong> participante(s)
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onImportPasted(false)} disabled={rawPaste.trim().length < 2} className="rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50 transition">Adicionar à lista atual</button>
        <button type="button" onClick={() => onImportPasted(true)} disabled={rawPaste.trim().length < 2} className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50 transition">Substituir toda a lista</button>
      </div>
    </div>
  );
}

function ParticipantsHeader({
  totalCount, checkedCount, showBulk, onToggleBulk, onOpenCsvPicker, onOpenPortalSearch, onOpenControl,
}: {
  totalCount: number;
  checkedCount: number;
  showBulk: boolean;
  onToggleBulk: () => void;
  onOpenCsvPicker: () => void;
  onOpenPortalSearch: () => void;
  onOpenControl?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Estúdio · Pessoas</span>
        <h2 className="text-xl font-bold text-[#0F2933] leading-tight">Participantes ({totalCount})</h2>
        <p className="text-xs text-[#4E636C]">{checkedCount} com check-in confirmado · cadastro rápido sem sair da tela.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {onOpenControl && (
          <button type="button" onClick={onOpenControl} data-testid="button-open-participants-control" className="inline-flex items-center gap-1.5 rounded-xl border border-[#C0E0E0] bg-[#E3F2F2] text-[#0D6E6E] hover:bg-[#d4ebeb] px-3 py-1.5 text-xs font-bold transition">
            <UserCheck className="w-3.5 h-3.5" />Controle mobile
          </button>
        )}
        <button type="button" onClick={onOpenPortalSearch} data-testid="button-open-portal-search" className="inline-flex items-center gap-1.5 rounded-xl border border-[#C0E0E0] bg-white text-[#0D6E6E] hover:bg-[#E3F2F2] px-3 py-1.5 text-xs font-bold transition">
          <Database className="w-3.5 h-3.5 text-[#0D6E6E]" />Buscar no PMM
        </button>
        <button type="button" onClick={onOpenCsvPicker} data-testid="button-import-participants-csv" className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6C2B5] bg-white text-[#0F2933] hover:bg-[#F4F3EE] px-3 py-1.5 text-xs font-bold transition">
          <Upload className="w-3.5 h-3.5 text-[#0D6E6E]" />Importar CSV
        </button>
        <button type="button" onClick={onToggleBulk} className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${showBulk ? "border-[#0D6E6E] bg-[#E3F2F2] text-[#0D6E6E]" : "border-[#C6C2B5] bg-white text-[#0F2933] hover:bg-[#F4F3EE]"}`}>
          <FileSpreadsheet className="w-3.5 h-3.5" />{showBulk ? "Fechar lote" : "Colar lista"}
        </button>
      </div>
    </div>
  );
}

function ParticipantsFilterBar({
  query, setQuery, statusFilter, setStatusFilter, totalCount, checkedCount, pendingCount, filteredCount,
}: {
  query: string;
  setQuery: (v: string) => void;
  statusFilter: StatusFilter;
  setStatusFilter: (v: StatusFilter) => void;
  totalCount: number;
  checkedCount: number;
  pendingCount: number;
  filteredCount: number;
}) {
  const isFiltered = query.trim().length > 0 || statusFilter !== "all";
  return (
    <div className="space-y-1.5">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-[#71858E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar inscrito por nome, setor ou #número..." className="w-full rounded-xl border border-[#C6C2B5] bg-white pl-8 pr-3 py-2 text-xs font-semibold text-[#0F2933] placeholder:text-[#71858E] focus:border-[#0D6E6E] focus:outline-none" />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          aria-label="Filtrar participantes por presença"
          data-testid="select-participants-status-filter"
          className="sm:w-44 rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none"
        >
          <option value="all">Todos ({totalCount})</option>
          <option value="confirmed">Presentes ({checkedCount})</option>
          <option value="pending">Pendentes ({pendingCount})</option>
        </select>
      </div>
      {isFiltered && (
        <div className="text-[11px] font-semibold text-[#71858E] px-1" data-testid="participants-filter-summary">
          Exibindo {filteredCount} de {totalCount} participante(s)
        </div>
      )}
    </div>
  );
}

function ParticipantRow({ participant: p, onRemove }: { participant: CampaignParticipant; onRemove: (numero: number) => void }) {
  return (
    <div className="rounded-xl bg-white border border-[#DFDDD3] px-3 py-2 flex items-center justify-between gap-2 text-[#0F2933]">
      <div className="min-w-0">
        <div className="text-xs font-extrabold truncate">#{p.numero} {p.nome}</div>
        <div className="text-[11px] font-semibold text-[#71858E]">
          {p.setor || "Sem setor"} · peso {p.peso}{p.pronuncia ? ` · TTS: "${p.pronuncia}"` : ""}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold border ${p.checkedIn ? "bg-[#E5F4EE] text-[#177E5B] border-[#B6E2D1]" : "bg-[#F4F3EE] text-[#4E636C] border-[#DFDDD3]"}`}>
          {p.checkedIn ? "✓ Presente" : "Pendente"}
        </span>
        <button type="button" onClick={() => onRemove(p.numero)} aria-label={`Remover ${p.nome}`} className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#FCEBEC] hover:bg-rose-100 text-[#C23640]">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function filterStudioParticipants(
  participants: CampaignParticipant[],
  query: string,
  statusFilter: StatusFilter
): CampaignParticipant[] {
  const q = normalizeText(query);
  const tokens = q ? q.split(" ") : [];
  return participants.filter((p) => {
    if (statusFilter === "confirmed" && !p.checkedIn) return false;
    if (statusFilter === "pending" && p.checkedIn) return false;
    if (!q) return true;
    if (String(p.numero) === q || `#${p.numero}` === q) return true;
    const haystack = normalizeText([p.nome, p.setor ?? "", p.cargo ?? ""].join(" "));
    return tokens.every((token) => haystack.includes(token));
  });
}

interface ThemeParticipantsTabProps {
  slug: string;
  participants: CampaignParticipant[];
  onCampaignUpdated: (campaign: PublicCampaign) => void;
  rawPaste: string;
  setRawPaste: (v: string) => void;
  onLoadCsvFile: (e: ChangeEvent<HTMLInputElement>, onLoaded?: () => void) => void;
  onImportPasted: (replaceAll: boolean) => void;
  manualName: string;
  setManualName: (v: string) => void;
  manualSetor: string;
  setManualSetor: (v: string) => void;
  manualPronuncia: string;
  setManualPronuncia: (v: string) => void;
  manualPeso: number;
  setManualPeso: (v: number) => void;
  onAddManual: () => void;
  onRemove: (numero: number) => void;
  onOpenControl?: () => void;
}

function EmptyFilteredParticipants({ hasFilter, onClear }: { hasFilter: boolean; onClear: () => void }) {
  return (
    <div className="rounded-xl border border-dashed border-[#C6C2B5] bg-[#F4F3EE]/70 p-6 text-center space-y-2">
      <p className="text-xs font-semibold text-[#4E636C]">Nenhum participante encontrado para o filtro atual.</p>
      {hasFilter && (
        <button type="button" onClick={onClear} className="rounded-lg border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3 py-1.5 text-xs font-bold text-[#0D6E6E]">Limpar filtros</button>
      )}
    </div>
  );
}

export function ThemeParticipantsTab(props: ThemeParticipantsTabProps) {
  const { slug, participants, onCampaignUpdated } = props;
  const [showBulk, setShowBulk] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const filtered = useMemo(() => filterStudioParticipants(participants, query, statusFilter), [participants, query, statusFilter]);
  const checkedCount = participants.filter((p) => p.checkedIn).length;
  const hasFilter = Boolean(query.trim()) || statusFilter !== "all";

  return (
    <section className="rounded-2xl border border-[#DFDDD3] bg-white shadow-sm p-5 sm:p-6 space-y-4">
      <input ref={fileInputRef} type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => props.onLoadCsvFile(e, () => setShowBulk(true))} className="hidden" data-testid="input-participants-csv-file" />
      <ParticipantsHeader totalCount={participants.length} checkedCount={checkedCount} showBulk={showBulk} onToggleBulk={() => setShowBulk((v) => !v)} onOpenCsvPicker={() => fileInputRef.current?.click()} onOpenPortalSearch={() => setPortalOpen(true)} onOpenControl={props.onOpenControl} />
      <div className="flex flex-wrap gap-2 p-3 rounded-xl bg-[#F4F3EE] border border-[#DFDDD3]">
        <input value={props.manualName} onChange={(e) => props.setManualName(e.target.value)} placeholder="Nome completo" className="flex-1 min-w-[160px] rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
        <input value={props.manualSetor} onChange={(e) => props.setManualSetor(e.target.value)} placeholder="Setor (opcional)" className="w-36 sm:w-44 rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
        <button type="button" onClick={props.onAddManual} disabled={!props.manualName.trim()} className="inline-flex items-center gap-1 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white px-4 py-2 text-xs font-bold disabled:opacity-50 transition"><Plus className="w-3.5 h-3.5" />Inscrever</button>
      </div>
      <details className="rounded-xl border border-dashed border-[#C6C2B5] bg-[#F4F3EE]/70 p-3">
        <summary className="cursor-pointer text-xs font-extrabold text-[#0D6E6E]">Opções avançadas (Pronúncia TTS e Peso)</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5">
          <input value={props.manualPronuncia} onChange={(e) => props.setManualPronuncia(e.target.value)} placeholder="Pronúncia TTS (se nome difícil)" className="rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
          <input type="number" min={1} max={20} value={props.manualPeso} onChange={(e) => props.setManualPeso(Number(e.target.value) || 1)} placeholder="Peso (1-20)" className="rounded-xl border border-[#C6C2B5] bg-white px-3 py-2 text-xs font-semibold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
        </div>
      </details>
      {showBulk && <BulkParticipantsPanel rawPaste={props.rawPaste} setRawPaste={props.setRawPaste} onImportPasted={props.onImportPasted} />}
      <ParticipantsFilterBar query={query} setQuery={setQuery} statusFilter={statusFilter} setStatusFilter={setStatusFilter} totalCount={participants.length} checkedCount={checkedCount} pendingCount={participants.length - checkedCount} filteredCount={filtered.length} />
      <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1">
        {filtered.length > 0 ? filtered.map((p) => (<ParticipantRow key={p.numero} participant={p} onRemove={props.onRemove} />)) : (
          <EmptyFilteredParticipants hasFilter={hasFilter} onClear={() => { setQuery(""); setStatusFilter("all"); }} />
        )}
      </div>
      <ImportacaoLogSearchModal open={portalOpen} onOpenChange={setPortalOpen} slug={slug} existingParticipants={participants} defaultCheckedIn={false} onImported={(res) => onCampaignUpdated(res.campaign)} />
    </section>
  );
}
