import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Search, UserPlus, X } from "lucide-react";
import type { CampaignParticipant } from "@shared/campaignSchema";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { campaignApi, type ImportacaoLogItem, type ImportFromLogResult } from "@/lib/campaignApi";
import { useToast } from "@/hooks/use-toast";
import {
  buildExistingParticipantSets,
  formatCpfDisplay,
  formatImportacaoLogError,
  isImportLogAlreadyInList,
  type ExistingParticipantSets,
} from "./importacaoLogHelpers";

const SEARCH_DEBOUNCE_MS = 350;
const MIN_QUERY_LENGTH = 3;

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function useImportacaoLogSearch(open: boolean, query: string, onlyActive: boolean) {
  const [items, setItems] = useState<ImportacaoLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setItems([]);
      setLoading(false);
      setError(null);
      setHasSearched(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      campaignApi
        .searchImportacaoLog({ q: trimmed, onlyActive, limit: 20 }, controller.signal)
        .then((res) => { setItems(res.items); setHasSearched(true); })
        .catch((err) => {
          if (isAbortError(err)) return;
          setItems([]);
          setHasSearched(true);
          setError(formatImportacaoLogError(err));
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, SEARCH_DEBOUNCE_MS);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, query, onlyActive]);

  return { items, loading, error, hasSearched };
}

function SearchControls({
  query, setQuery, onlyActive, setOnlyActive,
}: {
  query: string; setQuery: (v: string) => void; onlyActive: boolean; setOnlyActive: (v: boolean) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nome, CPF ou matrícula (mín. 3 caracteres)..."
          data-testid="input-portal-search-query"
          className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e7880]/25 focus:border-[#1e7880]"
        />
        {query && (
          <button type="button" onClick={() => setQuery("")} aria-label="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
        <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} data-testid="toggle-portal-only-active" className="w-4 h-4 accent-[#1e7880] rounded" />
        <span>Apenas ativos (A0)</span>
      </label>
    </div>
  );
}

function ResultRowBadges({ alreadyInList, situacao }: { alreadyInList: boolean; situacao: string }) {
  const isActive = situacao === "A0";
  const statusCls = isActive ? "bg-teal-50 text-teal-800 border-teal-200" : "bg-amber-50 text-amber-800 border-amber-200";
  return (
    <>
      {alreadyInList && (
        <span data-testid="badge-already-in-list" className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
          <CheckCircle2 className="w-3 h-3" />Já na lista
        </span>
      )}
      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold border ${statusCls}`}>{situacao || "N/I"}</span>
    </>
  );
}

function ImportacaoLogResultRow({
  item, alreadyInList, selected, onToggle,
}: {
  item: ImportacaoLogItem; alreadyInList: boolean; selected: boolean; onToggle: (id: number) => void;
}) {
  const rowCls = alreadyInList
    ? "border-slate-200 bg-slate-50/80 opacity-75 cursor-not-allowed"
    : selected
      ? "border-[#1e7880] bg-[#eaf6f7]/70 cursor-pointer"
      : "border-slate-200 bg-white hover:bg-slate-50 cursor-pointer";
  return (
    <label className={`flex items-start gap-3 rounded-xl border p-3 transition ${rowCls}`}>
      <input
        type="checkbox"
        checked={!alreadyInList && selected}
        disabled={alreadyInList}
        onChange={() => onToggle(item.idImportacaoLog)}
        data-testid={`checkbox-portal-item-${item.idImportacaoLog}`}
        className="mt-0.5 w-4 h-4 accent-[#1e7880] rounded shrink-0 disabled:cursor-not-allowed"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">{item.nome || "Sem nome"}</span>
          <ResultRowBadges alreadyInList={alreadyInList} situacao={item.situacao} />
        </div>
        <div className="text-[11px] font-semibold text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
          <span>CPF: {formatCpfDisplay(item.cpf)}</span>
          {item.matricula && <span>Mat.: {item.matricula}</span>}
          {item.setor && <span className="truncate">{item.setor}</span>}
          {item.cargo && <span className="text-slate-500 truncate">{item.cargo}</span>}
        </div>
      </div>
    </label>
  );
}

function SearchStateMessage({ query, onlyActive, loading, error }: { query: string; onlyActive: boolean; loading: boolean; error: string | null }) {
  if (query.trim().length < MIN_QUERY_LENGTH) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs font-semibold text-slate-500">
        Digite ao menos 3 caracteres para pesquisar na base da PMM.
      </div>
    );
  }
  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin text-[#1e7880]" />Buscando servidores no PMM...
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" data-testid="portal-search-error" className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-2.5 text-xs font-semibold text-rose-800">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" /><span>{error}</span>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-1">
      <p className="text-xs font-bold text-slate-700">Nenhum servidor encontrado para &ldquo;{query.trim()}&rdquo;.</p>
      {onlyActive && <p className="text-[11px] font-semibold text-slate-500">Tente desmarcar &ldquo;Apenas ativos (A0)&rdquo; para incluir outros vínculos.</p>}
    </div>
  );
}

interface SearchResultsBodyProps {
  query: string;
  onlyActive: boolean;
  items: ImportacaoLogItem[];
  loading: boolean;
  error: string | null;
  hasSearched: boolean;
  existingSets: ExistingParticipantSets;
  selectedIds: Set<number>;
  onToggleItem: (id: number) => void;
  onToggleAllAvailable: () => void;
}

function SearchResultsBody(props: SearchResultsBodyProps) {
  const { query, onlyActive, items, loading, error, hasSearched, existingSets, selectedIds } = props;
  if (query.trim().length < MIN_QUERY_LENGTH || loading || error || (hasSearched && items.length === 0)) {
    return <SearchStateMessage query={query} onlyActive={onlyActive} loading={loading} error={error} />;
  }
  const selectableCount = items.filter((i) => !isImportLogAlreadyInList(i, existingSets)).length;
  const allSelected = selectableCount > 0 && items.every((i) => isImportLogAlreadyInList(i, existingSets) || selectedIds.has(i.idImportacaoLog));
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
        <span>{items.length} resultado(s)</span>
        {selectableCount > 0 && (
          <button type="button" onClick={props.onToggleAllAvailable} className="text-[#155c63] hover:underline font-extrabold">
            {allSelected ? "Limpar seleção" : `Selecionar disponíveis (${selectableCount})`}
          </button>
        )}
      </div>
      <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
        {items.map((item) => (
          <ImportacaoLogResultRow
            key={item.idImportacaoLog}
            item={item}
            alreadyInList={isImportLogAlreadyInList(item, existingSets)}
            selected={selectedIds.has(item.idImportacaoLog)}
            onToggle={props.onToggleItem}
          />
        ))}
      </div>
    </div>
  );
}

function ModalFooter({
  checkedIn, setCheckedIn, selectedCount, submitting, onCancel, onSubmit,
}: {
  checkedIn: boolean; setCheckedIn: (v: boolean) => void; selectedCount: number; submitting: boolean; onCancel: () => void; onSubmit: () => void;
}) {
  return (
    <div className="pt-2 border-t border-slate-200 space-y-3">
      <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer">
        <span className="text-xs font-extrabold text-slate-800">Já marcar como presente (check-in)</span>
        <input type="checkbox" checked={checkedIn} onChange={(e) => setCheckedIn(e.target.checked)} data-testid="checkbox-portal-checkedin" className="w-4 h-4 accent-[#1e7880] rounded" />
      </label>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-extrabold text-slate-700">Cancelar</button>
        <button type="button" disabled={selectedCount === 0 || submitting} onClick={onSubmit} data-testid="button-portal-import-submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white px-4 py-2 text-xs font-extrabold disabled:opacity-50">
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
          <span>Importar ({selectedCount})</span>
        </button>
      </div>
    </div>
  );
}

export interface ImportacaoLogSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  existingParticipants: CampaignParticipant[];
  defaultCheckedIn?: boolean;
  onImported: (result: ImportFromLogResult) => void;
}

function useImportModalState(
  open: boolean, defaultCheckedIn: boolean, items: ImportacaoLogItem[], existingSets: ExistingParticipantSets,
  setQuery: (v: string) => void, setOnlyActive: (v: boolean) => void
) {
  const [checkedIn, setCheckedIn] = useState(defaultCheckedIn);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery(""); setOnlyActive(true); setCheckedIn(defaultCheckedIn);
    setSelectedIds(new Set()); setSubmitError(null); setSubmitting(false);
  }, [open, defaultCheckedIn, setQuery, setOnlyActive]);

  const toggleItem = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const toggleAllAvailable = () => {
    const available = items.filter((i) => !isImportLogAlreadyInList(i, existingSets)).map((i) => i.idImportacaoLog);
    setSelectedIds((prev) => {
      const allSelected = available.length > 0 && available.every((id) => prev.has(id));
      const next = new Set(prev);
      for (const id of available) { if (allSelected) next.delete(id); else next.add(id); }
      return next;
    });
  };
  return { checkedIn, setCheckedIn, selectedIds, submitError, setSubmitError, submitting, setSubmitting, toggleItem, toggleAllAvailable };
}

function useImportSubmit(
  slug: string,
  modal: ReturnType<typeof useImportModalState>,
  onImported: (res: ImportFromLogResult) => void,
  onOpenChange: (open: boolean) => void
) {
  const { toast } = useToast();
  return async () => {
    if (modal.selectedIds.size === 0 || modal.submitting) return;
    modal.setSubmitting(true);
    modal.setSubmitError(null);
    try {
      const res = await campaignApi.importParticipantsFromLog(slug, {
        idImportacaoLogList: Array.from(modal.selectedIds),
        checkedIn: modal.checkedIn,
      });
      onImported(res);
      const skipped = res.skippedCount > 0 ? ` (${res.skippedCount} ignorado(s) por duplicidade)` : "";
      toast({ title: `${res.addedCount} servidor(es) importado(s)!`, description: `Dados sincronizados da base PMM${skipped}.` });
      onOpenChange(false);
    } catch (err) {
      modal.setSubmitError(formatImportacaoLogError(err));
    } finally {
      modal.setSubmitting(false);
    }
  };
}

export function ImportacaoLogSearchModal({
  open, onOpenChange, slug, existingParticipants, defaultCheckedIn = false, onImported,
}: ImportacaoLogSearchModalProps) {
  const [query, setQuery] = useState("");
  const [onlyActive, setOnlyActive] = useState(true);
  const existingSets = useMemo(() => buildExistingParticipantSets(existingParticipants), [existingParticipants]);
  const search = useImportacaoLogSearch(open, query, onlyActive);
  const modal = useImportModalState(open, defaultCheckedIn, search.items, existingSets, setQuery, setOnlyActive);
  const handleImport = useImportSubmit(slug, modal, onImported, onOpenChange);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl rounded-2xl bg-white border-slate-200 text-slate-900">
        <DialogHeader>
          <DialogTitle className="text-base font-extrabold text-slate-900">Buscar servidor no PMM</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">Pesquise em SEMAD.IMPORTACAO_LOG por nome, setor, CPF ou matrícula.</DialogDescription>
        </DialogHeader>
        <SearchControls query={query} setQuery={setQuery} onlyActive={onlyActive} setOnlyActive={setOnlyActive} />
        {modal.submitError && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{modal.submitError}</div>
        )}
        <SearchResultsBody
          query={query} onlyActive={onlyActive} items={search.items} loading={search.loading}
          error={search.error} hasSearched={search.hasSearched} existingSets={existingSets}
          selectedIds={modal.selectedIds} onToggleItem={modal.toggleItem} onToggleAllAvailable={modal.toggleAllAvailable}
        />
        <ModalFooter
          checkedIn={modal.checkedIn} setCheckedIn={modal.setCheckedIn} selectedCount={modal.selectedIds.size}
          submitting={modal.submitting} onCancel={() => onOpenChange(false)} onSubmit={() => void handleImport()}
        />
      </DialogContent>
    </Dialog>
  );
}
