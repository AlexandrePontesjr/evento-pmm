import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useParams } from "wouter";
import { CheckCircle2, Loader2, Search, ShieldAlert, ShieldOff, X } from "lucide-react";
import type { CampaignModules } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { captureBrowserLocation } from "@/lib/geoCapture";
import {
  AccessibilityModuleSection,
  BuffetModuleSection,
  CompanionsModuleSection,
  ShirtModuleSection,
} from "@/components/preregistration/DynamicSections";

interface PublicConfig {
  slug: string;
  name: string;
  eventDate?: string;
  eventLocation?: string;
  modules: CampaignModules;
}

interface LookupCandidate {
  idImportacaoLog: number;
  nome: string;
  telefone?: string;
  setor?: string;
  cpfMasked: string;
  alreadyRegistered: boolean;
}

interface CompanionDraft {
  nome: string;
  categoria: "CONVIDADO" | "VIP" | "AUTORIDADE" | "IMPRENSA";
}

interface FormState {
  cpf: string;
  nome: string;
  telefone: string;
  tamanhoBlusa: string;
  modelagemBlusa: string;
  possuiAlergia: boolean;
  alergiaIntolerancia: string;
  restricaoAlimentar: string;
  acompanhantes: CompanionDraft[];
  lbiItems: string[];
  lbiObs: string;
  consentimentoLgpd: boolean;
  idImportacaoLog?: number;
}

const INITIAL_FORM: FormState = {
  cpf: "", nome: "", telefone: "", tamanhoBlusa: "M", modelagemBlusa: "UNISSEX",
  possuiAlergia: false, alergiaIntolerancia: "", restricaoAlimentar: "",
  acompanhantes: [], lbiItems: [], lbiObs: "", consentimentoLgpd: false,
};

function ReceiptCard({ slug, receipt, showBadge, onReset, onOpenBadge }: { slug: string; receipt: { numero: number; nome: string; updated: boolean }; showBadge: boolean; onReset: () => void; onOpenBadge: () => void }) {
  return (
    <div className="min-h-[100dvh] bg-[#F4F3EE] flex items-center justify-center p-4 font-sans text-[#0F2933]">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#DFDDD3] shadow-lg p-6 text-center space-y-4">
        <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
        <h1 className="text-xl font-extrabold">{receipt.updated ? "Cadastro atualizado!" : "Inscrição confirmada!"}</h1>
        <p className="text-sm text-[#4E636C]"><strong>{receipt.nome}</strong> — Nº <strong>#{receipt.numero}</strong></p>
        <div className="flex flex-col gap-2">
          {showBadge && (
            <button type="button" onClick={onOpenBadge} className="min-h-[46px] rounded-xl bg-[#0D6E6E] text-white text-sm font-bold">
              Ver Meu Crachá Digital →
            </button>
          )}
          <button type="button" onClick={onReset} className="min-h-[44px] rounded-xl border border-[#C6C2B5] text-xs font-bold">
            Novo preenchimento ({slug})
          </button>
        </div>
      </div>
    </div>
  );
}

function LookupBox({ term, setTerm, busy, hint, items, onSearch, onPick, onClear }: { term: string; setTerm: (v: string) => void; busy: boolean; hint: string; items: LookupCandidate[]; onSearch: () => void; onPick: (c: LookupCandidate) => void; onClear: () => void }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2.5">
      <label className="text-xs font-bold text-[#0F2933]" htmlFor="lookup-input">Buscar no PMM (CPF ou Nome)</label>
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <input id="lookup-input" value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onSearch(); } }} placeholder="CPF ou nome (mín. 3 letras)" className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] pl-3 pr-9 text-sm" />
          {term && <button type="button" onClick={onClear} aria-label="Limpar" className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-[#EAE8E0] flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>}
        </div>
        <button type="button" onClick={onSearch} disabled={busy} className="min-h-[44px] px-4 rounded-xl bg-[#0D6E6E] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-60">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}Buscar
        </button>
      </div>
      {items.length > 0 && (
        <div className="rounded-xl border border-[#DFDDD3] divide-y divide-[#EAE8E0] overflow-hidden">
          {items.map((c) => (
            <button key={c.idImportacaoLog} type="button" onClick={() => onPick(c)} className="w-full min-h-[44px] text-left px-3 py-2 hover:bg-[#E3F2F2] text-xs">
              <strong className="block">{c.nome}</strong>
              <span className="text-[#4E636C]">{[c.setor, c.cpfMasked].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
        </div>
      )}
      {hint && <p className="text-xs font-semibold text-[#0D6E6E]">{hint}</p>}
    </div>
  );
}

function buildPayload(v: FormState, modules: CampaignModules, geo: unknown) {
  const validCompanions = v.acompanhantes.filter((c) => c.nome.trim().length > 0);
  return {
    cpf: v.cpf || undefined, nome: v.nome, telefone: v.telefone || undefined,
    tamanhoBlusa: modules.kits.enabled ? v.tamanhoBlusa : undefined,
    modelagemBlusa: modules.kits.enabled ? v.modelagemBlusa : undefined,
    possuiAlergia: modules.buffet.enabled ? v.possuiAlergia : false,
    alergiaIntolerancia: modules.buffet.enabled && v.possuiAlergia ? v.alergiaIntolerancia : undefined,
    restricaoAlimentar: modules.buffet.enabled ? (v.restricaoAlimentar || undefined) : undefined,
    possuiAcompanhante: modules.convidados.enabled && validCompanions.length > 0,
    nomeAcompanhante: modules.convidados.enabled ? validCompanions[0]?.nome : undefined,
    acompanhantes: modules.convidados.enabled ? validCompanions : undefined,
    acessibilidade: modules.acessibilidade.enabled ? { items: v.lbiItems, observacoes: v.lbiObs || undefined } : undefined,
    consentimentoLgpd: v.consentimentoLgpd, idImportacaoLog: v.idImportacaoLog, geo,
  };
}

function useLookup(slug: string, setForm: React.Dispatch<React.SetStateAction<FormState>>, setError: (m: string) => void) {
  const [term, setTerm] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [items, setItems] = useState<LookupCandidate[]>([]);

  const pick = (c: LookupCandidate) => {
    setItems([]);
    setForm((p) => ({ ...p, idImportacaoLog: c.idImportacaoLog, nome: c.nome || p.nome, telefone: c.telefone || p.telefone }));
    setHint(c.alreadyRegistered ? "Cadastro encontrado — ao salvar, será atualizado." : "Dados carregados da base PMM.");
  };

  const search = async () => {
    if (term.trim().length < 3) { setError("Digite ao menos 3 caracteres."); return; }
    setBusy(true); setError(""); setHint(""); setItems([]);
    try {
      const res = await fetch(withBase(`/api/campaigns/${slug}/lookup?q=${encodeURIComponent(term.trim())}`));
      const body = (await res.json().catch(() => ({}))) as { oracleAvailable?: boolean; items?: LookupCandidate[] };
      if (body.oracleAvailable === false) { setHint("Busca indisponível. Preencha manualmente."); return; }
      const list = body.items ?? [];
      if (list.length === 1) pick(list[0]);
      else if (list.length > 1) { setItems(list); setHint("Selecione seu nome abaixo:"); }
      else setHint("Nenhum registro encontrado. Preencha manualmente.");
    } catch { setError("Falha ao buscar."); } finally { setBusy(false); }
  };

  const clear = () => { setTerm(""); setHint(""); setItems([]); };
  return { term, setTerm, busy, hint, items, search, pick, clear };
}

function toggleLbiOption(current: string[], option: string): string[] {
  if (option === "Não preciso") return ["Não preciso"];
  const withoutNone = current.filter((i) => i !== "Não preciso");
  return withoutNone.includes(option) ? withoutNone.filter((i) => i !== option) : [...withoutNone, option];
}

function PreRegFormBody({ config, form, setForm, lookup, submitting, errorMsg, onSubmit }: { config: PublicConfig; form: FormState; setForm: React.Dispatch<React.SetStateAction<FormState>>; lookup: ReturnType<typeof useLookup>; submitting: boolean; errorMsg: string; onSubmit: (e: FormEvent) => void }) {
  const { modules } = config;
  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      <LookupBox term={lookup.term} setTerm={lookup.setTerm} busy={lookup.busy} hint={lookup.hint} items={lookup.items} onSearch={() => void lookup.search()} onPick={lookup.pick} onClear={lookup.clear} />
      <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-3">
        <h2 className="text-sm font-extrabold text-[#0F2933]">Seus dados</h2>
        <div>
          <label className="block text-xs font-bold text-[#4E636C] mb-1">Nome completo *</label>
          <input required value={form.nome} onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))} className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#4E636C] mb-1">Telefone / WhatsApp</label>
          <input value={form.telefone} onChange={(e) => setForm((p) => ({ ...p, telefone: e.target.value }))} className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
        </div>
      </div>
      {modules.kits.enabled && <ShirtModuleSection tamanhoBlusa={form.tamanhoBlusa} setTamanhoBlusa={(v) => setForm((p) => ({ ...p, tamanhoBlusa: v }))} modelagemBlusa={form.modelagemBlusa} setModelagemBlusa={(v) => setForm((p) => ({ ...p, modelagemBlusa: v }))} />}
      {modules.buffet.enabled && <BuffetModuleSection possuiAlergia={form.possuiAlergia} setPossuiAlergia={(v) => setForm((p) => ({ ...p, possuiAlergia: v }))} alergiaIntolerancia={form.alergiaIntolerancia} setAlergiaIntolerancia={(v) => setForm((p) => ({ ...p, alergiaIntolerancia: v }))} restricaoAlimentar={form.restricaoAlimentar} setRestricaoAlimentar={(v) => setForm((p) => ({ ...p, restricaoAlimentar: v }))} />}
      {modules.convidados.enabled && <CompanionsModuleSection maxCompanions={modules.convidados.maxCompanions} companions={form.acompanhantes} onChange={(next) => setForm((p) => ({ ...p, acompanhantes: next }))} />}
      {modules.acessibilidade.enabled && <AccessibilityModuleSection options={modules.acessibilidade.options} selected={form.lbiItems} observacoes={form.lbiObs} onToggle={(opt) => setForm((p) => ({ ...p, lbiItems: toggleLbiOption(p.lbiItems, opt) }))} onObsChange={(v) => setForm((p) => ({ ...p, lbiObs: v }))} />}
      {modules.inscricao.requireLgpd && (
        <label className="flex items-start gap-2.5 rounded-2xl bg-white border border-[#DFDDD3] p-3.5 text-xs text-[#4E636C] cursor-pointer">
          <input type="checkbox" required checked={form.consentimentoLgpd} onChange={(e) => setForm((p) => ({ ...p, consentimentoLgpd: e.target.checked }))} className="w-5 h-5 mt-0.5 shrink-0" />
          <span><ShieldAlert className="w-3.5 h-3.5 inline mr-1 text-[#0D6E6E]" />Autorizo o uso dos dados exclusivamente para organização deste evento (LGPD).</span>
        </label>
      )}
      {errorMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700">{errorMsg}</div>}
      <button type="submit" disabled={submitting} className="w-full min-h-[48px] rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
        <span>{submitting ? "Salvando..." : "Confirmar Inscrição →"}</span>
      </button>
    </form>
  );
}

export default function PreRegistrationPage() {
  const params = useParams<{ slug: string }>();
  const [, setLocation] = useLocation();
  const slug = params.slug || "dsti-2026";
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [receipt, setReceipt] = useState<{ numero: number; nome: string; updated: boolean } | null>(null);
  const lookup = useLookup(slug, setForm, setErrorMsg);

  useEffect(() => {
    setLoadingConfig(true);
    fetch(withBase(`/api/campaigns/${slug}/public-config`))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setConfig(data as PublicConfig | null))
      .catch(() => setConfig(null))
      .finally(() => setLoadingConfig(false));
  }, [slug]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setErrorMsg(""); setSubmitting(true);
    try {
      const geo = await captureBrowserLocation(3500);
      const res = await fetch(withBase(`/api/campaigns/${slug}/pre-register`), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(buildPayload(form, config.modules, geo)) });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; updated?: boolean; participant?: { numero: number; nome: string }; error?: { message?: string } };
      if (!res.ok || !body.ok || !body.participant) { setErrorMsg(body.error?.message || "Erro ao salvar."); return; }
      setReceipt({ numero: body.participant.numero, nome: body.participant.nome, updated: Boolean(body.updated) });
    } catch { setErrorMsg("Erro de comunicação com o servidor."); } finally { setSubmitting(false); }
  };

  if (loadingConfig) return <div className="min-h-[100dvh] bg-[#F4F3EE] flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#0D6E6E]" /></div>;
  if (!config) return <div className="min-h-[100dvh] bg-[#F4F3EE] flex items-center justify-center p-4 text-sm font-bold">Evento não encontrado.</div>;
  if (!config.modules.inscricao.enabled) return <div className="min-h-[100dvh] bg-[#F4F3EE] flex items-center justify-center p-4 text-center"><div className="rounded-2xl bg-white border border-[#DFDDD3] p-6 space-y-2 max-w-sm"><ShieldOff className="w-8 h-8 mx-auto text-[#71858E]" /><p className="text-sm font-bold">Inscrições fechadas para este evento.</p></div></div>;
  if (receipt) return <ReceiptCard slug={slug} receipt={receipt} showBadge={config.modules.cracha.enabled} onReset={() => { setForm(INITIAL_FORM); lookup.clear(); setReceipt(null); }} onOpenBadge={() => setLocation(`/evento/${slug}/credencial/${receipt.numero}`)} />;

  return (
    <div className="min-h-[100dvh] bg-[#F4F3EE] font-sans text-[#0F2933] pb-10">
      <header className="bg-gradient-to-br from-[#0D6E6E] to-[#0F2933] text-white px-4 py-5">
        <div className="max-w-lg mx-auto">
          <span className="font-mono text-[10px] uppercase tracking-wider opacity-80">Prefeitura de Manaus · SEMAD</span>
          <h1 className="text-xl font-bold leading-tight mt-0.5">{config.name}</h1>
          <p className="text-xs opacity-85 mt-0.5">{[config.eventDate, config.eventLocation].filter(Boolean).join(" · ") || "Confirme sua participação"}</p>
        </div>
      </header>
      <main className="max-w-lg mx-auto px-3.5 pt-4">
        <PreRegFormBody config={config} form={form} setForm={setForm} lookup={lookup} submitting={submitting} errorMsg={errorMsg} onSubmit={(e) => void handleSubmit(e)} />
      </main>
    </div>
  );
}
