import { useEffect, useState } from "react";
import { Crown, Gift, Minus, Plus, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PrizeTier } from "@shared/campaignSchema";

export interface QuickPrizeDraft {
  title: string;
  quantity: number;
  tier: PrizeTier;
  sponsorName?: string;
  setAsActive: boolean;
}

interface QuickAddPrizeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSubmitting?: boolean;
  showPrizeDisplay?: boolean;
  onSubmit: (draft: QuickPrizeDraft) => Promise<boolean | void> | boolean | void;
}

const TIER_OPTIONS: Array<{ id: PrizeTier; label: string; icon: typeof Gift }> = [
  { id: "standard", label: "Padrão", icon: Gift },
  { id: "special", label: "Especial", icon: Sparkles },
  { id: "master", label: "Master", icon: Crown },
];

function QuantityAndTierFields({ quantity, setQuantity, tier, setTier }: { quantity: number; setQuantity: (v: number) => void; tier: PrizeTier; setTier: (t: PrizeTier) => void }) {
  const adjustQty = (delta: number) => setQuantity(Math.max(1, Math.min(500, quantity + delta)));
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <label htmlFor="quick-prize-qty" className="text-xs font-bold text-slate-700 block">Quantidade</label>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => adjustQty(-1)} disabled={quantity <= 1} aria-label="Diminuir quantidade" className="min-w-[42px] min-h-[42px] rounded-xl border border-[#dbe4e8] bg-[#eef3f5] hover:bg-[#e2e8f0] text-slate-800 flex items-center justify-center disabled:opacity-40 transition"><Minus className="w-4 h-4" /></button>
          <input id="quick-prize-qty" type="number" min={1} max={500} value={quantity} onChange={(e) => { const p = parseInt(e.target.value, 10); setQuantity(Number.isNaN(p) ? 1 : Math.max(1, Math.min(500, p))); }} data-testid="input-quick-prize-quantity" className="w-full min-h-[42px] rounded-xl bg-white border border-[#dbe4e8] px-2 text-center font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1e7880]/30 focus:border-[#1e7880]" />
          <button type="button" onClick={() => adjustQty(1)} disabled={quantity >= 500} aria-label="Aumentar quantidade" className="min-w-[42px] min-h-[42px] rounded-xl border border-[#dbe4e8] bg-[#eef3f5] hover:bg-[#e2e8f0] text-slate-800 flex items-center justify-center disabled:opacity-40 transition"><Plus className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="space-y-1.5">
        <span className="text-xs font-bold text-slate-700 block">Categoria</span>
        <div className="grid grid-cols-3 gap-1">
          {TIER_OPTIONS.map(({ id, label, icon: Icon }) => {
            const active = tier === id;
            const cls = active ? (id === "master" ? "bg-[#fffbeb] border-[#d9840f] text-[#b45309]" : "bg-[#eef8f8] border-[#1e7880] text-[#155c63]") : "bg-white border-[#dbe4e8] text-slate-600 hover:bg-slate-50";
            return (
              <button key={id} type="button" onClick={() => setTier(id)} className={`min-h-[42px] px-1.5 rounded-xl border text-[11px] font-extrabold flex flex-col items-center justify-center gap-0.5 transition ${cls}`}>
                <Icon className="w-3.5 h-3.5 shrink-0" /><span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function QuickAddPrizeForm(props: { isSubmitting: boolean; showPrizeDisplay: boolean; onCancel: () => void; onSubmit: (draft: QuickPrizeDraft) => Promise<boolean | void> | boolean | void; open: boolean }) {
  const [title, setTitle] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [tier, setTier] = useState<PrizeTier>("standard");
  const [sponsorName, setSponsorName] = useState("");
  const [setAsActive, setSetAsActive] = useState(true);

  useEffect(() => {
    if (!props.open) { setTitle(""); setQuantity(1); setTier("standard"); setSponsorName(""); setSetAsActive(true); }
  }, [props.open]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || props.isSubmitting) return;
    const result = await props.onSubmit({ title: title.trim(), quantity: Math.max(1, Math.min(500, Math.floor(quantity) || 1)), tier, sponsorName: sponsorName.trim() || undefined, setAsActive });
    if (result !== false) props.onCancel();
  };

  return (
    <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4 pt-1">
      <div className="space-y-1.5">
        <label htmlFor="quick-prize-title" className="text-xs font-bold text-slate-700 block">Nome do brinde *</label>
        <input id="quick-prize-title" type="text" autoFocus maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Kit Café Especial, Airfryer 5L..." data-testid="input-quick-prize-title" className="w-full min-h-[44px] rounded-xl bg-white border border-[#dbe4e8] px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e7880]/30 focus:border-[#1e7880]" />
      </div>
      <QuantityAndTierFields quantity={quantity} setQuantity={setQuantity} tier={tier} setTier={setTier} />
      <div className="space-y-1.5">
        <label htmlFor="quick-prize-sponsor" className="text-xs font-bold text-slate-700 block">Patrocinador (opcional)</label>
        <input id="quick-prize-sponsor" type="text" maxLength={100} value={sponsorName} onChange={(e) => setSponsorName(e.target.value)} placeholder="Ex: Loja Parceira" data-testid="input-quick-prize-sponsor" className="w-full min-h-[42px] rounded-xl bg-white border border-[#dbe4e8] px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e7880]/30 focus:border-[#1e7880]" />
      </div>
      <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#eef3f5] border border-[#dbe4e8] cursor-pointer">
        <input type="checkbox" checked={setAsActive} onChange={(e) => setSetAsActive(e.target.checked)} data-testid="checkbox-quick-prize-active" className="w-4 h-4 rounded accent-[#1e7880]" />
        <span className="text-xs font-extrabold text-slate-800">Ativar como brinde desta rodada</span>
      </label>
      {!props.showPrizeDisplay && <p className="text-[11.5px] font-semibold text-[#92400e] bg-[#fffbeb] border border-[#fde68a] rounded-xl px-3 py-2">A exibição de brindes está oculta no telão e no controle. Você pode reativar quando quiser.</p>}
      <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
        <button type="button" disabled={props.isSubmitting} onClick={props.onCancel} className="min-h-[44px] px-4 rounded-xl border border-[#dbe4e8] bg-white hover:bg-[#eef3f5] text-xs font-extrabold text-slate-700 transition">Cancelar</button>
        <button type="submit" disabled={!title.trim() || props.isSubmitting} data-testid="button-submit-quick-prize" className="min-h-[44px] px-5 rounded-xl bg-[#1e7880] hover:bg-[#155c63] text-white text-xs font-extrabold disabled:opacity-45 transition">{props.isSubmitting ? "Salvando..." : "Adicionar Brinde"}</button>
      </DialogFooter>
    </form>
  );
}

export default function QuickAddPrizeModal({ open, onOpenChange, isSubmitting = false, showPrizeDisplay = true, onSubmit }: QuickAddPrizeModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[94vw] max-w-md max-h-[90dvh] overflow-y-auto bg-white border border-[#dbe4e8] rounded-[24px] text-slate-900 p-5 sm:p-6 shadow-2xl">
        <DialogHeader className="text-left space-y-1">
          <DialogTitle className="font-extrabold text-lg sm:text-xl text-slate-900 flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#eef8f8] border border-[#a7d7db] text-[#155c63] flex items-center justify-center shrink-0"><Gift className="w-4 h-4" /></span>
            <span>Adicionar Brinde Rápido</span>
          </DialogTitle>
          <DialogDescription className="text-xs font-medium text-slate-500">Cadastre na hora durante o evento e sincronize com telão e controle.</DialogDescription>
        </DialogHeader>
        <QuickAddPrizeForm open={open} isSubmitting={isSubmitting} showPrizeDisplay={showPrizeDisplay} onCancel={() => onOpenChange(false)} onSubmit={onSubmit} />
      </DialogContent>
    </Dialog>
  );
}
