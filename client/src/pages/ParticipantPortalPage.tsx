import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { Loader2, Search } from "lucide-react";
import type { CampaignModules, EventSession } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { useToast } from "@/hooks/use-toast";
import {
  CredentialConditionalCards,
  DigitalCredentialCard,
  type CredentialPayload,
} from "@/components/portal/DigitalCredentialCard";

type PortalScreen = "badge" | "agenda" | "post";

interface PublicPortalConfig {
  slug: string;
  name: string;
  eventDate?: string;
  eventLocation?: string;
  palette: { primary: string };
  modules: CampaignModules;
  sessions: EventSession[];
}

function BadgeLookupForm({ onSearch, busy, error }: { onSearch: (val: string) => void; busy: boolean; error: string }) {
  const [val, setVal] = useState("");
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSearch(val); }}
      className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-3 shadow-sm"
    >
      <h2 className="text-sm font-extrabold text-[#0F2933]">Consultar minha credencial</h2>
      <div className="flex gap-2">
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="Nº inscrição, código ou CPF"
          className="flex-1 min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm"
        />
        <button type="submit" disabled={busy} className="min-h-[44px] px-4 rounded-xl bg-[#0D6E6E] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>Abrir</span>
        </button>
      </div>
      {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
    </form>
  );
}

function PortalAgendaScreen({ sessions }: { sessions: EventSession[] }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-3 shadow-sm">
      <h2 className="text-sm font-extrabold text-[#0F2933]">Programação</h2>
      {sessions.length === 0 ? (
        <p className="text-xs text-[#71858E]">Nenhuma sessão publicada ainda.</p>
      ) : (
        sessions.map((s) => (
          <div key={s.id} className="border-l-[3px] border-[#0D6E6E] pl-3 py-1">
            <time className="font-mono text-[11px] font-bold text-[#0D6E6E]">{s.timeLabel}</time>
            <strong className="block text-sm text-[#0F2933]">{s.title}</strong>
            <span className="text-xs text-[#4E636C]">{s.room}{s.librasActive ? " · Libras ativo" : ""}</span>
          </div>
        ))
      )}
    </div>
  );
}

function NpsMiniCard({ slug, participantNumero }: { slug: string; participantNumero?: number }) {
  const { toast } = useToast();
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);

  const sendNps = async () => {
    const res = await fetch(withBase(`/api/campaigns/${slug}/nps`), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ score, comment: comment.trim() || undefined, participantNumero }),
    });
    if (res.ok) { setSent(true); toast({ title: "Obrigado pela avaliação!" }); }
    else toast({ title: "Não foi possível enviar", variant: "destructive" });
  };

  if (sent) return <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 text-xs font-bold text-emerald-700">Avaliação registrada com sucesso!</div>;
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-3 shadow-sm">
      <h2 className="text-sm font-extrabold text-[#0F2933]">Avalie o evento</h2>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => setScore(n)} className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold ${score === n ? "bg-[#0D6E6E] border-[#0D6E6E] text-white" : "bg-[#F4F3EE] border-[#C6C2B5]"}`}>{n}</button>
        ))}
      </div>
      <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comentário rápido (opcional)..." className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
      <button type="button" onClick={() => void sendNps()} className="w-full min-h-[46px] rounded-xl bg-[#0F2933] text-white text-xs font-bold">Enviar Avaliação</button>
    </div>
  );
}

function PortalPostScreen({ slug, modules, cred }: { slug: string; modules: CampaignModules; cred: CredentialPayload | null }) {
  return (
    <div className="space-y-3">
      {modules.certificados.enabled && (
        <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2.5 shadow-sm">
          <h2 className="text-sm font-extrabold text-[#0F2933]">Certificado Digital</h2>
          {cred?.participant.certificado ? (
            <a href={withBase(`/api/campaigns/${slug}/certificates/${cred.participant.certificado.code}/pdf`)} className="min-h-[46px] rounded-xl bg-[#0D6E6E] text-white text-xs font-bold flex items-center justify-center">
              Baixar Certificado ({cred.participant.certificado.workloadHours}h)
            </a>
          ) : (
            <p className="text-xs text-[#4E636C]">Consulte sua credencial para baixar seu certificado assim que emitido.</p>
          )}
        </div>
      )}
      {modules.nps.enabled && <NpsMiniCard slug={slug} participantNumero={cred?.participant.numero} />}
    </div>
  );
}

function useCredentialLookup(slug: string, initialNumero?: string) {
  const [cred, setCred] = useState<CredentialPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const search = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setBusy(true); setError("");
    const digits = clean.replace(/\D/g, "");
    const qs = digits.length === 11 ? `cpf=${digits}` : clean.toUpperCase().startsWith("PMM-") ? `code=${encodeURIComponent(clean)}` : `numero=${encodeURIComponent(digits || clean)}`;
    try {
      const res = await fetch(withBase(`/api/campaigns/${slug}/credential?${qs}`));
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message || "Credencial não encontrada.");
      setCred(body as CredentialPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao buscar credencial.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initialNumero) void search(initialNumero);
  }, [slug, initialNumero]);

  return { cred, busy, error, search };
}

export default function ParticipantPortalPage() {
  const params = useParams<{ slug: string; numero?: string }>();
  const slug = params.slug || "dsti-2026";
  const [config, setConfig] = useState<PublicPortalConfig | null>(null);
  const [screen, setScreen] = useState<PortalScreen>("badge");
  const lookup = useCredentialLookup(slug, params.numero);

  useEffect(() => {
    fetch(withBase(`/api/campaigns/${slug}/public-config`))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setConfig(d as PublicPortalConfig | null))
      .catch(() => setConfig(null));
  }, [slug]);

  if (!config) return <div className="min-h-[100dvh] bg-[#F4F3EE] flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#0D6E6E]" /></div>;
  const { modules } = config;
  const showPost = modules.certificados.enabled || modules.nps.enabled;

  return (
    <div className="min-h-[100dvh] bg-[#F4F3EE] font-sans text-[#0F2933] flex flex-col max-w-lg mx-auto shadow-sm">
      <header className="px-4 py-5 text-white" style={{ background: `linear-gradient(140deg, ${config.palette.primary || "#0D6E6E"}, #0F2933)` }}>
        <div className="font-mono text-[9.5px] uppercase tracking-wider opacity-80">Prefeitura de Manaus · SEMAD</div>
        <h1 className="text-xl font-bold leading-tight mt-0.5">{config.name}</h1>
        <p className="text-xs opacity-85 mt-0.5">{[config.eventDate, config.eventLocation].filter(Boolean).join(" · ")}</p>
      </header>
      <main className="flex-1 p-3.5 pb-24 space-y-3">
        {screen === "badge" && (lookup.cred ? <><DigitalCredentialCard data={lookup.cred} /><CredentialConditionalCards data={lookup.cred} /></> : <BadgeLookupForm onSearch={(v) => void lookup.search(v)} busy={lookup.busy} error={lookup.error} />)}
        {screen === "agenda" && modules.programacao.enabled && <PortalAgendaScreen sessions={config.sessions} />}
        {screen === "post" && showPost && <PortalPostScreen slug={slug} modules={modules} cred={lookup.cred} />}
      </main>
      <nav className="fixed bottom-0 left-0 right-0 max-w-lg mx-auto bg-white/95 backdrop-blur-md border-t border-[#DFDDD3] flex px-2 py-1.5 safe-bottom">
        <a href={withBase(`/evento/${slug}/inscricao`)} className="flex-1 min-h-[44px] flex items-center justify-center text-xs font-bold text-[#71858E]">Inscrição</a>
        <button type="button" onClick={() => setScreen("badge")} className={`flex-1 min-h-[44px] text-xs font-bold ${screen === "badge" ? "text-[#0D6E6E]" : "text-[#71858E]"}`}>Crachá</button>
        {modules.programacao.enabled && <button type="button" onClick={() => setScreen("agenda")} className={`flex-1 min-h-[44px] text-xs font-bold ${screen === "agenda" ? "text-[#0D6E6E]" : "text-[#71858E]"}`}>Agenda</button>}
        {showPost && <button type="button" onClick={() => setScreen("post")} className={`flex-1 min-h-[44px] text-xs font-bold ${screen === "post" ? "text-[#0D6E6E]" : "text-[#71858E]"}`}>Pós</button>}
      </nav>
    </div>
  );
}
