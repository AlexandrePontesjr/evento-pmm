import { useState } from "react";
import { Plus, Printer, Trash2 } from "lucide-react";
import type { Campaign } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";

export function CeremonialPanelTab({ campaign, canEdit, onCampaignUpdated }: { campaign: Campaign; canEdit: boolean; onCampaignUpdated: (c: Campaign) => void }) {
  const [name, setName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [scriptTitle, setScriptTitle] = useState("");
  const [scriptTime, setScriptTime] = useState("10:00");

  const addAuthority = async () => {
    if (name.trim().length < 2 || roleTitle.trim().length < 2) return;
    const order = (campaign.ceremonialAuthorities?.length ?? 0) + 1;
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/ceremonial/authorities`), {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
      body: JSON.stringify({ order, name: name.trim(), roleTitle: roleTitle.trim(), confirmed: true }),
    });
    const data = await res.json();
    if (res.ok && data.campaign) { onCampaignUpdated(data.campaign); setName(""); setRoleTitle(""); }
  };

  const addScript = async () => {
    if (scriptTitle.trim().length < 2) return;
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/ceremonial/script`), {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
      body: JSON.stringify({ timeLabel: scriptTime, title: scriptTitle.trim(), durationMinutes: 5 }),
    });
    const data = await res.json();
    if (res.ok && data.campaign) { onCampaignUpdated(data.campaign); setScriptTitle(""); }
  };

  const removeAuth = async (id: string) => {
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/ceremonial/authorities/${id}`), { method: "DELETE", credentials: "same-origin" });
    const data = await res.json();
    if (res.ok && data.campaign) onCampaignUpdated(data.campaign);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div><span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Protocolo Oficial</span><h1 className="text-xl font-bold text-[#0F2933]">Mesa Diretora & Roteiro</h1></div>
        <button type="button" onClick={() => window.print()} className="min-h-[42px] px-3 rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold inline-flex items-center gap-1.5 print:hidden"><Printer className="w-4 h-4" />Imprimir</button>
      </div>
      <AuthoritiesCard authorities={campaign.ceremonialAuthorities ?? []} canEdit={canEdit} onRemove={(id) => void removeAuth(id)} />
      {canEdit && <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 print:hidden"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Autoridade" className="min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" /><input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} placeholder="Cargo / Órgão" className="min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" /><button type="button" onClick={() => void addAuthority()} className="min-h-[44px] px-4 rounded-xl bg-[#0F2933] text-white text-xs font-bold inline-flex items-center justify-center gap-1"><Plus className="w-4 h-4" />Mesa</button></div>}
      <ScriptCard script={campaign.ceremonialScript ?? []} canEdit={canEdit} scriptTime={scriptTime} setScriptTime={setScriptTime} scriptTitle={scriptTitle} setScriptTitle={setScriptTitle} onAdd={() => void addScript()} />
    </div>
  );
}

function AuthoritiesCard({ authorities, canEdit, onRemove }: { authorities: NonNullable<Campaign["ceremonialAuthorities"]>; canEdit: boolean; onRemove: (id: string) => void }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2 shadow-sm">
      <h2 className="text-sm font-extrabold">Ordem de precedência</h2>
      {authorities.length === 0 ? <p className="text-xs text-[#71858E]">Nenhuma autoridade cadastrada.</p> : authorities.map((a) => (
        <div key={a.id} className="py-2 border-t border-[#DFDDD3] flex items-center justify-between gap-2 text-xs">
          <div><strong>{a.order}º · {a.name}</strong><div className="text-[#4E636C]">{a.roleTitle} {a.agency}</div></div>
          {canEdit && <button type="button" onClick={() => onRemove(a.id)} className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center print:hidden"><Trash2 className="w-3.5 h-3.5" /></button>}
        </div>
      ))}
    </div>
  );
}

function ScriptCard({ script, canEdit, scriptTime, setScriptTime, scriptTitle, setScriptTitle, onAdd }: { script: NonNullable<Campaign["ceremonialScript"]>; canEdit: boolean; scriptTime: string; setScriptTime: (v: string) => void; scriptTitle: string; setScriptTitle: (v: string) => void; onAdd: () => void }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2.5 shadow-sm">
      <h2 className="text-sm font-extrabold">Roteiro minuto a minuto</h2>
      {script.map((s) => (
        <div key={s.id} className="py-1.5 border-t border-[#DFDDD3] flex gap-3 text-xs">
          <span className="font-mono font-bold text-[#0D6E6E]">{s.timeLabel}</span>
          <span className="font-semibold">{s.title}</span>
        </div>
      ))}
      {canEdit && (
        <div className="grid grid-cols-[90px_1fr_auto] gap-2 pt-2 print:hidden">
          <input value={scriptTime} onChange={(e) => setScriptTime(e.target.value)} className="min-h-[42px] rounded-xl border border-[#C6C2B5] px-2.5 text-xs font-mono" />
          <input value={scriptTitle} onChange={(e) => setScriptTitle(e.target.value)} placeholder="Item do roteiro" className="min-h-[42px] rounded-xl border border-[#C6C2B5] px-3 text-xs" />
          <button type="button" onClick={onAdd} className="min-h-[42px] px-3 rounded-xl bg-[#0D6E6E] text-white text-xs font-bold">+</button>
        </div>
      )}
    </div>
  );
}
