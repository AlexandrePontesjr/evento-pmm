import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useParams } from "wouter";
import { CheckCircle2, Loader2, Search, ShieldAlert, X } from "lucide-react";
import { withBase } from "@/lib/basePath";
import { captureBrowserLocation } from "@/lib/geoCapture";

const SHIRT_SIZES = [
  { value: "PP", label: "PP" }, { value: "P", label: "P" }, { value: "M", label: "M" },
  { value: "G", label: "G" }, { value: "GG", label: "GG" }, { value: "XG", label: "XG" },
  { value: "XGG", label: "XGG" }, { value: "NAO_QUERO", label: "Não quero blusa" },
] as const;

const SHIRT_FITS = [
  { value: "UNISSEX", label: "Unissex" },
  { value: "BABY_LOOK", label: "Baby Look" },
  { value: "NAO_APLICAVEL", label: "Não aplicável" },
] as const;

interface LookupCandidate {
  idImportacaoLog: number;
  nome: string;
  telefone?: string;
  setor?: string;
  cpfMasked: string;
  alreadyRegistered: boolean;
}

interface ExistingParticipantPrefill {
  numero: number;
  nome?: string;
  telefone?: string;
  tamanhoBlusa?: string;
  modelagemBlusa?: string;
  possuiAlergia?: boolean;
  alergiaIntolerancia?: string;
  restricaoAlimentar?: string;
  possuiAcompanhante?: boolean;
  nomeAcompanhante?: string;
}

interface LookupResponse {
  mode?: "cpf" | "search";
  oracleAvailable?: boolean;
  items?: LookupCandidate[];
  alreadyRegistered?: boolean;
  existingParticipant?: ExistingParticipantPrefill | null;
  error?: { message?: string };
}

function onlyDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

function isExactCpfTerm(raw: string): boolean {
  const trimmed = raw.trim();
  return /^[\d.\-\/\s]+$/.test(trimmed) && onlyDigits(trimmed).length === 11;
}

function ReceiptView({ receipt, onReset }: { receipt: { numero: number; nome: string; updated: boolean }; onReset: () => void }) {
  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#eef3f5] flex items-center justify-center p-4 font-sans text-slate-900">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-lg p-6 text-center space-y-4">
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
        <h1 className="text-xl font-extrabold">{receipt.updated ? "Cadastro atualizado!" : "Pré-cadastro confirmado!"}</h1>
        <p className="text-sm text-slate-600"><strong>{receipt.nome}</strong> — Nº <strong>#{receipt.numero}</strong></p>
        <p className="text-xs text-slate-500">No dia do evento, basta confirmar presença no QR Code de check-in.</p>
        <button type="button" onClick={onReset} className="h-10 px-5 rounded-xl border border-slate-300 text-xs font-extrabold hover:bg-slate-50">Novo preenchimento</button>
      </div>
    </div>
  );
}

function CandidateList({ candidates, onSelect }: { candidates: LookupCandidate[]; onSelect: (c: LookupCandidate) => void }) {
  if (candidates.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-sm">
      {candidates.map((c) => (
        <button
          key={c.idImportacaoLog}
          type="button"
          onClick={() => onSelect(c)}
          className="w-full text-left px-3.5 py-2.5 hover:bg-[#eaf6f7] transition flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 truncate">{c.nome}</div>
            <div className="text-[11px] font-semibold text-slate-500 flex flex-wrap gap-x-2">
              {c.setor && <span className="truncate">{c.setor}</span>}
              {c.cpfMasked && <span>CPF: {c.cpfMasked}</span>}
            </div>
          </div>
          {c.alreadyRegistered && (
            <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">Já cadastrado</span>
          )}
        </button>
      ))}
    </div>
  );
}

function LookupInputRow(props: {
  searchTerm: string;
  setSearchTerm: (v: string) => void;
  lookingUp: boolean;
  onLookup: () => void;
  onClearSelection: () => void;
}) {
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      props.onLookup();
    }
  };
  return (
    <div className="flex gap-2">
      <div className="relative flex-1 min-w-0">
        <input
          id="lookup-input"
          type="text"
          value={props.searchTerm}
          onChange={(e) => props.setSearchTerm(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Digite seu CPF ou nome (mín. 3 caracteres)"
          className="w-full h-10 rounded-xl border border-slate-300 bg-white pl-3 pr-8 text-sm font-semibold"
        />
        {props.searchTerm && (
          <button type="button" onClick={props.onClearSelection} aria-label="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <button type="button" onClick={props.onLookup} disabled={props.lookingUp} className="h-10 px-4 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 disabled:opacity-60">
        {props.lookingUp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}Buscar
      </button>
    </div>
  );
}

function ServerLookupSection(props: {
  searchTerm: string;
  setSearchTerm: (v: string) => void;
  lookingUp: boolean;
  lookupHint: string;
  candidates: LookupCandidate[];
  selectedCandidate: LookupCandidate | null;
  onLookup: () => void;
  onSelectCandidate: (c: LookupCandidate) => void;
  onClearSelection: () => void;
}) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
      <label className="text-xs font-bold text-slate-700" htmlFor="lookup-input">Buscar no PMM (CPF ou Nome)</label>
      <LookupInputRow
        searchTerm={props.searchTerm} setSearchTerm={props.setSearchTerm}
        lookingUp={props.lookingUp} onLookup={props.onLookup} onClearSelection={props.onClearSelection}
      />
      {props.selectedCandidate && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#eaf6f7] border border-[#a7d7db] px-3 py-1.5 text-xs">
          <span className="font-bold text-[#155c63] truncate">Servidor selecionado: {props.selectedCandidate.nome}</span>
          <button type="button" onClick={props.onClearSelection} className="font-extrabold text-[#155c63] hover:underline shrink-0">Alterar</button>
        </div>
      )}
      <CandidateList candidates={props.candidates} onSelect={props.onSelectCandidate} />
      {props.lookupHint && <p className="text-xs font-semibold text-[#155c63]">{props.lookupHint}</p>}
    </div>
  );
}

function IdentityAndShirtFields(props: {
  nome: string; setNome: (v: string) => void;
  telefone: string; setTelefone: (v: string) => void;
  tamanhoBlusa: string; setTamanhoBlusa: (v: string) => void;
  modelagemBlusa: string; setModelagemBlusa: (v: string) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2 space-y-1">
          <label className="text-xs font-bold text-slate-700">Nome completo *</label>
          <input required value={props.nome} onChange={(e) => props.setNome(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <label className="text-xs font-bold text-slate-700">Telefone / WhatsApp</label>
          <input value={props.telefone} onChange={(e) => props.setTelefone(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-700">Tamanho da blusa *</label>
          <select value={props.tamanhoBlusa} onChange={(e) => props.setTamanhoBlusa(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm bg-white">
            {SHIRT_SIZES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-700">Modelagem *</label>
          <select value={props.modelagemBlusa} onChange={(e) => props.setModelagemBlusa(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm bg-white">
            {SHIRT_FITS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </div>
      </div>
    </>
  );
}

function HealthFields(props: {
  possuiAlergia: boolean; setPossuiAlergia: (v: boolean) => void;
  alergiaIntolerancia: string; setAlergiaIntolerancia: (v: string) => void;
  restricaoAlimentar: string; setRestricaoAlimentar: (v: string) => void;
}) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5">
      <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
        <input type="checkbox" checked={props.possuiAlergia} onChange={(e) => props.setPossuiAlergia(e.target.checked)} className="w-4 h-4 rounded" />
        Possuo alergia ou intolerância (ex.: lactose, glúten, frutos do mar, medicamentos)
      </label>
      {props.possuiAlergia && (
        <textarea required value={props.alergiaIntolerancia} onChange={(e) => props.setAlergiaIntolerancia(e.target.value)} placeholder="Descreva qual alergia ou intolerância..." className="w-full rounded-xl border border-amber-300 bg-white p-2.5 text-sm min-h-[70px]" />
      )}
      <div className="space-y-1">
        <label className="text-xs font-bold text-slate-700">Restrição alimentar (opcional)</label>
        <input value={props.restricaoAlimentar} onChange={(e) => props.setRestricaoAlimentar(e.target.value)} placeholder="Ex.: vegetariano, vegano, sem açúcar..." className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm" />
      </div>
    </div>
  );
}

function LgpdConsentField(props: { consentimentoLgpd: boolean; setConsentimentoLgpd: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] font-medium text-slate-600 cursor-pointer">
      <input type="checkbox" required checked={props.consentimentoLgpd} onChange={(e) => props.setConsentimentoLgpd(e.target.checked)} className="w-4 h-4 mt-0.5 shrink-0" />
      <span><ShieldAlert className="w-3.5 h-3.5 inline mr-1 text-[#1e7880]" />Autorizo o uso dos dados informados (incluindo informações de saúde/alergia e localização, se permitida no navegador) exclusivamente para organização, segurança e auditoria deste evento, conforme a LGPD.</span>
    </label>
  );
}

function CompanionFields(props: {
  possuiAcompanhante: boolean; setPossuiAcompanhante: (v: boolean) => void;
  nomeAcompanhante: string; setNomeAcompanhante: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
        <input type="checkbox" checked={props.possuiAcompanhante} onChange={(e) => props.setPossuiAcompanhante(e.target.checked)} className="w-4 h-4 rounded" />
        Levarei acompanhante (apenas informativo para controle/buffet)
      </label>
      {props.possuiAcompanhante && (
        <input value={props.nomeAcompanhante} onChange={(e) => props.setNomeAcompanhante(e.target.value)} placeholder="Nome do acompanhante" className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm" />
      )}
    </div>
  );
}

interface PreRegFormValues {
  cpf: string;
  nome: string;
  telefone: string;
  tamanhoBlusa: string;
  modelagemBlusa: string;
  possuiAlergia: boolean;
  alergiaIntolerancia: string;
  restricaoAlimentar: string;
  possuiAcompanhante: boolean;
  nomeAcompanhante: string;
  consentimentoLgpd: boolean;
  idImportacaoLog?: number;
}

const INITIAL_PRE_REG: PreRegFormValues = {
  cpf: "", nome: "", telefone: "", tamanhoBlusa: "M", modelagemBlusa: "UNISSEX",
  possuiAlergia: false, alergiaIntolerancia: "", restricaoAlimentar: "",
  possuiAcompanhante: false, nomeAcompanhante: "", consentimentoLgpd: false,
};

function buildPreRegPayload(v: PreRegFormValues, geo: unknown) {
  return {
    cpf: v.cpf || undefined,
    nome: v.nome,
    telefone: v.telefone || undefined,
    tamanhoBlusa: v.tamanhoBlusa,
    modelagemBlusa: v.modelagemBlusa,
    possuiAlergia: v.possuiAlergia,
    alergiaIntolerancia: v.possuiAlergia ? v.alergiaIntolerancia : undefined,
    restricaoAlimentar: v.restricaoAlimentar || undefined,
    possuiAcompanhante: v.possuiAcompanhante,
    nomeAcompanhante: v.possuiAcompanhante ? v.nomeAcompanhante : undefined,
    consentimentoLgpd: v.consentimentoLgpd,
    idImportacaoLog: v.idImportacaoLog,
    geo,
  };
}

function applyExistingPrefill(prev: PreRegFormValues, existing: ExistingParticipantPrefill, cpfDigits?: string): PreRegFormValues {
  return {
    ...prev,
    cpf: cpfDigits || prev.cpf,
    nome: existing.nome || prev.nome,
    telefone: existing.telefone || prev.telefone,
    tamanhoBlusa: existing.tamanhoBlusa || prev.tamanhoBlusa,
    modelagemBlusa: existing.modelagemBlusa || prev.modelagemBlusa,
    possuiAlergia: existing.possuiAlergia ?? prev.possuiAlergia,
    alergiaIntolerancia: existing.alergiaIntolerancia || prev.alergiaIntolerancia,
    restricaoAlimentar: existing.restricaoAlimentar || prev.restricaoAlimentar,
    possuiAcompanhante: existing.possuiAcompanhante ?? prev.possuiAcompanhante,
    nomeAcompanhante: existing.nomeAcompanhante || prev.nomeAcompanhante,
  };
}

function processLookupResponse(
  body: LookupResponse,
  term: string,
  callbacks: {
    setValues: React.Dispatch<React.SetStateAction<PreRegFormValues>>;
    setCandidates: (items: LookupCandidate[]) => void;
    setLookupHint: (msg: string) => void;
    selectCandidate: (c: LookupCandidate, cpfDigits?: string) => void;
  }
) {
  const items = body.items ?? [];
  const cpfDigits = isExactCpfTerm(term) ? onlyDigits(term) : undefined;
  if (body.oracleAvailable === false) {
    callbacks.setLookupHint("Busca automática indisponível no momento. Preencha seus dados manualmente abaixo.");
    return;
  }
  if (body.existingParticipant) {
    callbacks.setValues((prev) => applyExistingPrefill(prev, body.existingParticipant!, cpfDigits));
  }
  if (items.length === 1) {
    callbacks.selectCandidate(items[0], cpfDigits);
    return;
  }
  if (items.length > 1) {
    callbacks.setCandidates(items);
    callbacks.setLookupHint(`Encontramos ${items.length} servidores. Selecione o seu nome abaixo:`);
    return;
  }
  if (body.existingParticipant) {
    callbacks.setLookupHint("CPF já cadastrado neste evento. Ao salvar, você atualiza seu pré-cadastro.");
    return;
  }
  callbacks.setValues((prev) => ({ ...prev, cpf: cpfDigits || prev.cpf }));
  callbacks.setLookupHint("Não encontramos seu registro na base PMM. Preencha seus dados manualmente abaixo.");
}

function useLookupHandlers(
  slug: string,
  setValues: React.Dispatch<React.SetStateAction<PreRegFormValues>>,
  setErrorMsg: (msg: string) => void
) {
  const [searchTerm, setSearchTerm] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupHint, setLookupHint] = useState("");
  const [candidates, setCandidates] = useState<LookupCandidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<LookupCandidate | null>(null);

  const selectCandidate = (c: LookupCandidate, cpfDigits?: string) => {
    setSelectedCandidate(c);
    setCandidates([]);
    setValues((prev) => ({
      ...prev, cpf: cpfDigits || prev.cpf, idImportacaoLog: c.idImportacaoLog,
      nome: c.nome || prev.nome, telefone: c.telefone || prev.telefone,
    }));
    setLookupHint(c.alreadyRegistered
      ? "Você já possui pré-cadastro — ao salvar, suas informações serão atualizadas."
      : "Dados carregados da base PMM! Confira e complete as informações abaixo.");
  };

  const handleLookup = async () => {
    const term = searchTerm.trim();
    if (term.length < 3) { setErrorMsg("Informe ao menos 3 caracteres (CPF ou nome) para buscar."); return; }
    setErrorMsg(""); setLookupHint(""); setCandidates([]); setSelectedCandidate(null); setLookingUp(true);
    try {
      const res = await fetch(withBase(`/api/campaigns/${slug}/lookup?q=${encodeURIComponent(term)}`));
      const body = (await res.json().catch(() => ({}))) as LookupResponse;
      if (!res.ok) { setErrorMsg(body.error?.message || "Erro ao consultar base PMM."); return; }
      processLookupResponse(body, term, { setValues, setCandidates, setLookupHint, selectCandidate });
    } catch { setErrorMsg("Falha ao consultar base PMM."); } finally { setLookingUp(false); }
  };

  const clearLookup = () => {
    setSearchTerm(""); setLookupHint(""); setCandidates([]); setSelectedCandidate(null);
    setValues((prev) => ({ ...prev, cpf: "", idImportacaoLog: undefined }));
  };

  return { searchTerm, setSearchTerm, lookingUp, lookupHint, candidates, selectedCandidate, handleLookup, selectCandidate, clearLookup };
}

function usePreRegistrationForm(slug: string) {
  const [values, setValues] = useState<PreRegFormValues>(INITIAL_PRE_REG);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [receipt, setReceipt] = useState<{ numero: number; nome: string; updated: boolean } | null>(null);
  const lookup = useLookupHandlers(slug, setValues, setErrorMsg);
  const setField = <K extends keyof PreRegFormValues>(key: K, val: PreRegFormValues[K]) => setValues((p) => ({ ...p, [key]: val }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault(); setErrorMsg(""); setSubmitting(true);
    try {
      const geo = await captureBrowserLocation(4000);
      const res = await fetch(withBase(`/api/campaigns/${slug}/pre-register`), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildPreRegPayload(values, geo)),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; updated?: boolean; participant?: { numero: number; nome: string }; error?: { message?: string } };
      if (!res.ok || !body.ok || !body.participant) { setErrorMsg(body.error?.message || "Não foi possível salvar seus dados."); return; }
      setReceipt({ numero: body.participant.numero, nome: body.participant.nome, updated: Boolean(body.updated) });
    } catch { setErrorMsg("Erro de comunicação com o servidor."); } finally { setSubmitting(false); }
  };

  const resetAll = () => {
    setValues(INITIAL_PRE_REG);
    lookup.clearLookup();
    setErrorMsg("");
    setReceipt(null);
  };

  return { values, setField, lookup, submitting, errorMsg, receipt, handleSubmit, resetAll };
}

export default function PreRegistrationPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || "dsti-2026";
  const form = usePreRegistrationForm(slug);
  const { values, setField, lookup } = form;
  if (form.receipt) return <ReceiptView receipt={form.receipt} onReset={form.resetAll} />;
  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#f8fafc] to-[#eef3f5] py-6 px-4 font-sans text-slate-900">
      <div className="max-w-xl mx-auto rounded-2xl bg-white border border-slate-200 shadow-md p-5 sm:p-7 space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <img src={withBase("/pmm.svg")} alt="PMM" className="h-8" />
          <div><h1 className="text-lg font-extrabold leading-tight">Pré-formulário do Evento</h1><p className="text-xs font-semibold text-slate-500">Evento: {slug}</p></div>
        </div>
        <form onSubmit={(e) => void form.handleSubmit(e)} className="space-y-4">
          <ServerLookupSection
            searchTerm={lookup.searchTerm} setSearchTerm={lookup.setSearchTerm}
            lookingUp={lookup.lookingUp} lookupHint={lookup.lookupHint}
            candidates={lookup.candidates} selectedCandidate={lookup.selectedCandidate}
            onLookup={() => void lookup.handleLookup()}
            onSelectCandidate={(c) => lookup.selectCandidate(c)}
            onClearSelection={lookup.clearLookup}
          />
          <IdentityAndShirtFields
            nome={values.nome} setNome={(v) => setField("nome", v)}
            telefone={values.telefone} setTelefone={(v) => setField("telefone", v)}
            tamanhoBlusa={values.tamanhoBlusa} setTamanhoBlusa={(v) => setField("tamanhoBlusa", v)}
            modelagemBlusa={values.modelagemBlusa} setModelagemBlusa={(v) => setField("modelagemBlusa", v)}
          />
          <HealthFields
            possuiAlergia={values.possuiAlergia} setPossuiAlergia={(v) => setField("possuiAlergia", v)}
            alergiaIntolerancia={values.alergiaIntolerancia} setAlergiaIntolerancia={(v) => setField("alergiaIntolerancia", v)}
            restricaoAlimentar={values.restricaoAlimentar} setRestricaoAlimentar={(v) => setField("restricaoAlimentar", v)}
          />
          <CompanionFields
            possuiAcompanhante={values.possuiAcompanhante} setPossuiAcompanhante={(v) => setField("possuiAcompanhante", v)}
            nomeAcompanhante={values.nomeAcompanhante} setNomeAcompanhante={(v) => setField("nomeAcompanhante", v)}
          />
          <LgpdConsentField consentimentoLgpd={values.consentimentoLgpd} setConsentimentoLgpd={(v) => setField("consentimentoLgpd", v)} />
          {form.errorMsg && <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700">{form.errorMsg}</div>}
          <button type="submit" disabled={form.submitting} className="w-full h-11 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white font-extrabold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60">
            {form.submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{form.submitting ? "Salvando..." : "Confirmar Pré-cadastro"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
