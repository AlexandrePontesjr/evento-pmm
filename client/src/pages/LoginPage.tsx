import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { Loader2, Lock, MapPin, ShieldCheck } from "lucide-react";
import { withBase } from "@/lib/basePath";
import { captureBrowserLocation } from "@/lib/geoCapture";
import { useAuth } from "@/contexts/AuthContext";

function LoginFormFields(props: {
  login: string;
  setLogin: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  errorMsg: string;
  submitting: boolean;
  onSubmit: (e: FormEvent) => void;
}) {
  return (
    <form onSubmit={props.onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-[#4E636C]" htmlFor="login-input">Usuário (Login PMM)</label>
        <input id="login-input" type="text" autoComplete="username" required value={props.login} onChange={(e) => props.setLogin(e.target.value)} placeholder="Ex.: NOME_SOBRENOME" className="w-full h-11 rounded-xl border border-[#C6C2B5] px-3.5 text-sm font-semibold text-[#0F2933] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/25 focus:border-[#0D6E6E]" />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-bold text-[#4E636C]" htmlFor="password-input">Senha</label>
        <input id="password-input" type="password" autoComplete="current-password" required value={props.password} onChange={(e) => props.setPassword(e.target.value)} placeholder="••••••••" className="w-full h-11 rounded-xl border border-[#C6C2B5] px-3.5 text-sm font-semibold text-[#0F2933] focus:outline-none focus:ring-2 focus:ring-[#0D6E6E]/25 focus:border-[#0D6E6E]" />
      </div>
      {props.errorMsg && <div className="rounded-xl bg-[#FCEBEC] border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-[#C23640]">{props.errorMsg}</div>}
      <button type="submit" disabled={props.submitting} className="w-full h-11 rounded-xl bg-[#0D6E6E] hover:bg-[#095454] text-white font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60">
        {props.submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
        <span>{props.submitting ? "Entrando..." : "Entrar"}</span>
      </button>
    </form>
  );
}

export default function LoginPage() {
  const [, setLocation] = useLocation();
  const { refreshAuth } = useAuth();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const geo = await captureBrowserLocation(4000);
      const res = await fetch(withBase("/api/auth/login"), {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: login.trim(), password, geo }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !body.ok) { setErrorMsg(body.error?.message || "Falha ao autenticar."); return; }
      await refreshAuth();
      setLocation("/");
    } catch { setErrorMsg("Erro de comunicação com o servidor."); } finally { setSubmitting(false); }
  }

  return (
    <div className="min-h-[100dvh] bg-[#F4F3EE] flex items-center justify-center p-4 font-sans text-[#0F2933]">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#DFDDD3] shadow-sm p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <img src={withBase("/pmm.svg")} alt="PMM" className="h-10 mx-auto" />
          <h1 className="text-xl font-bold tracking-tight text-[#0F2933]">Eventos PMM</h1>
          <p className="text-xs font-semibold text-[#71858E]">Acesso de gestão — autenticação institucional (Portal do Servidor)</p>
        </div>
        <LoginFormFields login={login} setLogin={setLogin} password={password} setPassword={setPassword} errorMsg={errorMsg} submitting={submitting} onSubmit={(e) => void handleSubmit(e)} />
        <div className="pt-2 border-t border-[#DFDDD3] flex items-start gap-2 text-[11px] font-medium text-[#71858E]">
          <ShieldCheck className="w-4 h-4 text-[#0D6E6E] shrink-0 mt-0.5" />
          <span>Este acesso é auditado. Ao entrar, registramos IP, dispositivo e <span className="inline-flex items-center gap-0.5 font-semibold text-[#4E636C]"><MapPin className="w-3 h-3" />localização</span> (quando autorizada no navegador).</span>
        </div>
      </div>
    </div>
  );
}
