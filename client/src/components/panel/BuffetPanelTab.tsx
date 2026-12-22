import { useState } from "react";
import { FileText, Plus, QrCode, Trash2 } from "lucide-react";
import type { Campaign } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { useToast } from "@/hooks/use-toast";

function useBuffetActions(campaign: Campaign, onCampaignUpdated: (c: Campaign) => void) {
  const { toast } = useToast();
  const [shiftName, setShiftName] = useState("");
  const [shiftTime, setShiftTime] = useState("19h00");

  const addShift = async () => {
    if (shiftName.trim().length < 2) return;
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/buffet/shifts`), {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
      body: JSON.stringify({ name: shiftName.trim(), timeLabel: shiftTime.trim() || "19h00", type: "coquetel" }),
    });
    const data = await res.json();
    if (res.ok && data.campaign) { onCampaignUpdated(data.campaign); setShiftName(""); toast({ title: "Turno criado" }); }
  };

  const issueVouchers = async () => {
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/buffet/vouchers/issue`), { method: "POST", credentials: "same-origin" });
    const data = await res.json();
    if (res.ok && data.campaign) { onCampaignUpdated(data.campaign); toast({ title: `${data.createdCount} voucher(s) gerados` }); }
  };

  const removeShift = async (shiftId: string) => {
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/buffet/shifts/${shiftId}`), { method: "DELETE", credentials: "same-origin" });
    const data = await res.json();
    if (res.ok && data.campaign) onCampaignUpdated(data.campaign);
  };

  return { shiftName, setShiftName, shiftTime, setShiftTime, addShift, issueVouchers, removeShift };
}

export function BuffetPanelTab({
  campaign, canEdit, onCampaignUpdated, onOpenScanner,
}: {
  campaign: Campaign; canEdit: boolean; onCampaignUpdated: (c: Campaign) => void; onOpenScanner: () => void;
}) {
  const actions = useBuffetActions(campaign, onCampaignUpdated);
  const acomp = campaign.participants.reduce((s, p) => s + (p.acompanhantes?.length ?? (p.possuiAcompanhante ? 1 : 0)), 0);
  const totalHeads = campaign.participants.length + acomp;
  const alerts = campaign.participants.filter((p) => p.possuiAlergia || p.restricaoAlimentar?.trim());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6E6E]">Buffet & Alimentação</span>
          <h1 className="text-xl font-bold text-[#0F2933]">Dietas & Vouchers ({totalHeads} pessoas)</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onOpenScanner} className="min-h-[44px] px-3 rounded-xl bg-[#0D6E6E] text-white text-xs font-bold inline-flex items-center gap-1.5"><QrCode className="w-4 h-4" />Leitor QR</button>
          <a href={withBase(`/api/campaigns/${campaign.slug}/buffet/kitchen-map.pdf`)} className="min-h-[44px] px-3 rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold inline-flex items-center gap-1.5"><FileText className="w-4 h-4" />Mapa PDF</a>
        </div>
      </div>
      <ShiftListCard shifts={campaign.buffetShifts ?? []} vouchers={campaign.buffetVouchers ?? []} totalHeads={totalHeads} canEdit={canEdit} onRemove={(id) => void actions.removeShift(id)} />
      {canEdit && <ShiftCreateCard name={actions.shiftName} setName={actions.setShiftName} time={actions.shiftTime} setTime={actions.setShiftTime} onAdd={() => void actions.addShift()} onIssue={() => void actions.issueVouchers()} />}
      <AllergyAlertsCard alerts={alerts} />
    </div>
  );
}

function ShiftListCard({ shifts, vouchers, totalHeads, canEdit, onRemove }: { shifts: NonNullable<Campaign["buffetShifts"]>; vouchers: NonNullable<Campaign["buffetVouchers"]>; totalHeads: number; canEdit: boolean; onRemove: (id: string) => void }) {
  return (
    <div className="space-y-2.5">
      {shifts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-[#C6C2B5] p-5 text-xs text-[#71858E] font-semibold">Nenhum turno criado ainda.</div>
      ) : (
        shifts.map((s) => {
          const issued = vouchers.filter((v) => v.shiftId === s.id);
          const used = issued.filter((v) => v.used).length;
          const pct = Math.min(100, Math.round((used / Math.max(1, issued.length || totalHeads)) * 100));
          return (
            <div key={s.id} className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm text-[#0F2933]">{s.name} · {s.timeLabel}</strong>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E5F4EE] text-[#177E5B]">{used} / {issued.length || totalHeads}</span>
                  {canEdit && <button type="button" onClick={() => onRemove(s.id)} aria-label="Remover turno" className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>}
                </div>
              </div>
              <div className="h-2 rounded-full bg-[#EAE8E0] overflow-hidden"><div className="h-full bg-[#0D6E6E]" style={{ width: `${pct}%` }} /></div>
            </div>
          );
        })
      )}
    </div>
  );
}

function ShiftCreateCard({ name, setName, time, setTime, onAdd, onIssue }: { name: string; setName: (v: string) => void; time: string; setTime: (v: string) => void; onAdd: () => void; onIssue: () => void }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2.5 shadow-sm">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px_auto] gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Novo turno (ex: Coquetel)" className="min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
        <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="19h00" className="min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
        <button type="button" onClick={onAdd} className="min-h-[44px] px-4 rounded-xl bg-[#0F2933] text-white text-xs font-bold inline-flex items-center justify-center gap-1"><Plus className="w-4 h-4" />Turno</button>
      </div>
      <button type="button" onClick={onIssue} className="w-full min-h-[44px] rounded-xl border border-[#0D6E6E] text-[#0D6E6E] text-xs font-bold">Gerar vouchers pendentes para todos</button>
    </div>
  );
}

function AllergyAlertsCard({ alerts }: { alerts: Campaign["participants"] }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-[#0F2933]">Alertas críticos da cozinha</h2>
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FCEBEC] text-[#C23640]">{alerts.length} casos</span>
      </div>
      {alerts.length === 0 ? <p className="text-xs text-[#71858E]">Sem alertas de alergia.</p> : alerts.map((p) => (
        <div key={p.numero} className="py-2 border-t border-[#DFDDD3] flex items-center justify-between gap-2 text-xs">
          <div><strong className="block">{p.nome}</strong><span className="text-[#C23640]">{[p.alergiaIntolerancia, p.restricaoAlimentar].filter(Boolean).join(" · ") || "Alergia informada"}</span></div>
          <span className="px-2 py-0.5 rounded-full bg-[#E3F2F2] text-[#0D6E6E] font-bold shrink-0">{p.mesa ? `Mesa ${p.mesa}` : p.setor || `#${p.numero}`}</span>
        </div>
      ))}
    </div>
  );
}
