import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Campaign } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { useToast } from "@/hooks/use-toast";

export function SchedulePanelTab({ campaign, canEdit, onCampaignUpdated }: { campaign: Campaign; canEdit: boolean; onCampaignUpdated: (c: Campaign) => void }) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [room, setRoom] = useState("Auditório");
  const [timeLabel, setTimeLabel] = useState("09:00");
  const [capacity, setCapacity] = useState("100");
  const [librasActive, setLibrasActive] = useState(false);

  const addSession = async () => {
    if (title.trim().length < 2) return;
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/sessions`), {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
      body: JSON.stringify({ title: title.trim(), room: room.trim() || "Principal", timeLabel, capacity: Number(capacity) || 100, librasActive }),
    });
    const data = await res.json();
    if (res.ok && data.campaign) { onCampaignUpdated(data.campaign); setTitle(""); toast({ title: "Sessão adicionada" }); }
  };

  const removeSession = async (id: string) => {
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/sessions/${id}`), { method: "DELETE", credentials: "same-origin" });
    const data = await res.json();
    if (res.ok && data.campaign) onCampaignUpdated(data.campaign);
  };

  const sessions = campaign.sessions ?? [];
  return (
    <div className="space-y-4">
      <div><span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Programação</span><h1 className="text-xl font-bold text-[#0F2933]">Agenda & Salas ({sessions.length})</h1></div>
      <SessionList sessions={sessions} canEdit={canEdit} onRemove={(id) => void removeSession(id)} />
      {canEdit && (
        <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2.5 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título da palestra / oficina" className="min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm sm:col-span-2" />
            <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Sala" className="min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
            <input value={timeLabel} onChange={(e) => setTimeLabel(e.target.value)} placeholder="Horário (09:00)" className="min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
            <input type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="Lotação" className="min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
            <label className="flex items-center gap-2 text-xs font-bold px-2 min-h-[44px]"><input type="checkbox" checked={librasActive} onChange={(e) => setLibrasActive(e.target.checked)} className="w-4 h-4" />Libras ativo</label>
          </div>
          <button type="button" onClick={() => void addSession()} className="w-full min-h-[44px] rounded-xl bg-[#0D6E6E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" />Adicionar Sessão</button>
        </div>
      )}
    </div>
  );
}

function SessionList({ sessions, canEdit, onRemove }: { sessions: NonNullable<Campaign["sessions"]>; canEdit: boolean; onRemove: (id: string) => void }) {
  if (sessions.length === 0) return <div className="rounded-2xl bg-white border border-dashed border-[#C6C2B5] p-5 text-xs text-[#71858E] font-semibold">Nenhuma sessão cadastrada.</div>;
  return (
    <div className="space-y-2">
      {sessions.map((s) => (
        <div key={s.id} className="rounded-2xl bg-white border border-[#DFDDD3] p-4 flex items-center justify-between gap-3 shadow-sm">
          <div className="min-w-0">
            <div className="font-mono text-[11px] font-bold text-[#0D6E6E]">{s.timeLabel} · {s.room}{s.librasActive ? " · Libras" : ""}</div>
            <strong className="block text-sm text-[#0F2933] truncate">{s.title}</strong>
            <span className="text-[11px] text-[#4E636C]">{s.attendees.length}/{s.capacity} presentes{s.waitlist.length > 0 ? ` · ${s.waitlist.length} espera` : ""}</span>
          </div>
          {canEdit && <button type="button" onClick={() => onRemove(s.id)} aria-label="Remover sessão" className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0"><Trash2 className="w-4 h-4" /></button>}
        </div>
      ))}
    </div>
  );
}
