import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Loader2, MapPin, RefreshCw, Shield } from "lucide-react";
import { withBase } from "@/lib/basePath";

interface AuditEntry {
  id: string;
  timestamp: string;
  eventSlug?: string;
  login?: string;
  role?: string;
  action: string;
  entity?: string;
  entityId?: string;
  ip?: string;
  latitude?: number;
  longitude?: number;
  geoStatus: "capturado" | "negado" | "indisponivel";
  note?: string;
}

function AuditTableBody({ loading, entries }: { loading: boolean; entries: AuditEntry[] }) {
  if (loading) {
    return (
      <tr>
        <td colSpan={6} className="p-6 text-center text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> Carregando...
        </td>
      </tr>
    );
  }
  if (entries.length === 0) {
    return <tr><td colSpan={6} className="p-6 text-center text-slate-500">Nenhum registro encontrado.</td></tr>;
  }
  return (
    <>
      {entries.map((entry) => (
        <tr key={entry.id} className="hover:bg-slate-50">
          <td className="px-3 py-2 font-mono whitespace-nowrap">{new Date(entry.timestamp).toLocaleString("pt-BR")}</td>
          <td className="px-3 py-2 font-semibold">
            {entry.login || "público"}
            {entry.role && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{entry.role}</span>}
          </td>
          <td className="px-3 py-2 font-mono text-[#0D6E6E] font-bold">{entry.action}</td>
          <td className="px-3 py-2">{entry.eventSlug || "-"}</td>
          <td className="px-3 py-2 font-mono">{entry.ip || "-"}</td>
          <td className="px-3 py-2 whitespace-nowrap">
            {entry.geoStatus === "capturado" && entry.latitude !== undefined ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                <MapPin className="w-3 h-3" />{entry.latitude.toFixed(4)}, {entry.longitude?.toFixed(4)}
              </span>
            ) : (
              <span className="text-slate-400">{entry.geoStatus}</span>
            )}
          </td>
        </tr>
      ))}
    </>
  );
}

function AuditHeader({ loading, onBack, onRefresh }: { loading: boolean; onBack: () => void; onRefresh: () => void }) {
  return (
    <header className="bg-white border-b border-[#DFDDD3] px-4 py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <button type="button" onClick={onBack} className="w-9 h-9 rounded-xl border border-[#DFDDD3] flex items-center justify-center hover:bg-[#F4F3EE]">
          <ArrowLeft className="w-4 h-4 text-[#0F2933]" />
        </button>
        <div>
          <h1 className="text-base font-extrabold text-[#0F2933] flex items-center gap-1.5"><Shield className="w-4 h-4 text-[#0D6E6E]" /> Auditoria do Sistema</h1>
          <p className="text-[11px] font-semibold text-[#71858E]">Ações, usuários, IP e geolocalização</p>
        </div>
      </div>
      <button type="button" onClick={onRefresh} className="h-9 px-3 rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold text-[#0F2933] flex items-center gap-1.5 hover:bg-[#F4F3EE]">
        <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Atualizar
      </button>
    </header>
  );
}

export default function AuditPage() {
  const [, setLocation] = useLocation();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [slug, setSlug] = useState("");
  const [action, setAction] = useState("");
  const [login, setLogin] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const qs = new URLSearchParams();
      if (slug.trim()) qs.set("slug", slug.trim());
      if (action.trim()) qs.set("action", action.trim());
      if (login.trim()) qs.set("login", login.trim());
      const res = await fetch(withBase(`/api/audit?${qs.toString()}`));
      const body = (await res.json().catch(() => ({}))) as { entries?: AuditEntry[]; error?: { message?: string } };
      if (!res.ok) { setErrorMsg(body.error?.message || "Acesso restrito a ADMIN/AUDITOR."); setEntries([]); return; }
      setEntries(body.entries ?? []);
    } catch { setErrorMsg("Erro ao consultar auditoria."); } finally { setLoading(false); }
  }, [slug, action, login]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="min-h-[100dvh] bg-[#F4F3EE] font-sans text-[#0F2933]">
      <AuditHeader loading={loading} onBack={() => setLocation("/")} onRefresh={() => void load()} />
      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white p-3.5 rounded-2xl border border-[#DFDDD3] shadow-sm">
          <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="Filtrar evento (slug)" className="h-9 rounded-xl border border-[#C6C2B5] px-3 text-xs text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
          <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Filtrar ação (ex.: LOGIN)" className="h-9 rounded-xl border border-[#C6C2B5] px-3 text-xs text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
          <input value={login} onChange={(e) => setLogin(e.target.value)} placeholder="Filtrar login" className="h-9 rounded-xl border border-[#C6C2B5] px-3 text-xs text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
        </div>
        {errorMsg && <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm font-bold text-amber-800">{errorMsg}</div>}
        <div className="bg-white rounded-2xl border border-[#DFDDD3] shadow-sm overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F3EE] border-b border-[#DFDDD3] text-[#4E636C] uppercase text-[10px]">
              <tr><th className="px-3 py-2.5">Data/Hora</th><th className="px-3 py-2.5">Usuário</th><th className="px-3 py-2.5">Ação</th><th className="px-3 py-2.5">Evento</th><th className="px-3 py-2.5">IP</th><th className="px-3 py-2.5">Localização</th></tr>
            </thead>
            <tbody className="divide-y divide-[#DFDDD3]"><AuditTableBody loading={loading} entries={entries} /></tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
