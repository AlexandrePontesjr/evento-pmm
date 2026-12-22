import { useRef, useState } from "react";
import { Bluetooth, ExternalLink, Printer, Sparkles } from "lucide-react";
import { resolveCampaignModules, type Campaign, type LuckyNumberRecord } from "@shared/campaignSchema";
import { withBase } from "@/lib/basePath";
import { useToast } from "@/hooks/use-toast";
import {
  BluetoothThermalPrinter,
  buildEscPosTicket58mm,
  buildEscPosWristbandTyvek,
  isWebBluetoothSupported,
  printViaBrowserFallback,
  type ThermalMediaType,
} from "@/lib/thermalPrinter";
import { LuckyMediaPreview } from "./LuckyMediaPreview";

function useBluetoothControl() {
  const { toast } = useToast();
  const printerRef = useRef<BluetoothThermalPrinter | null>(null);
  const [connectedName, setConnectedName] = useState<string | null>(null);
  const supported = isWebBluetoothSupported();

  const toggleConnect = async () => {
    if (!supported) {
      toast({ title: "Fallback PDF / AirPrint ativo", description: "Navegador sem Web Bluetooth (ex.: iOS Safari). Impressão abrirá diálogo nativo." });
      return;
    }
    if (connectedName && printerRef.current) {
      printerRef.current.disconnect();
      setConnectedName(null);
      return;
    }
    try {
      const printer = new BluetoothThermalPrinter();
      const name = await printer.connect();
      printerRef.current = printer;
      setConnectedName(name);
      toast({ title: "Impressora conectada", description: name });
    } catch (err) {
      toast({ title: "Não conectou BT", description: err instanceof Error ? err.message : "Usando simulação/AirPrint.", variant: "destructive" });
    }
  };

  const printPayload = async (media: ThermalMediaType, payload: { eventTitle: string; luckyCode: string; participantName: string; sector: string }) => {
    if (printerRef.current?.isConnected()) {
      const bytes = media === "pulseira_tyvek" ? buildEscPosWristbandTyvek(payload) : buildEscPosTicket58mm(payload);
      await printerRef.current.printBytes(bytes);
      toast({ title: "Impresso via Bluetooth!", description: payload.luckyCode });
      return;
    }
    printViaBrowserFallback(payload, media);
    toast({ title: "Impressão via diálogo/PDF (fallback)", description: payload.luckyCode });
  };

  return { supported, connectedName, toggleConnect, printPayload };
}

function BluetoothStatusBar({ supported, connectedName, onToggle }: { supported: boolean; connectedName: string | null; onToggle: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F3EE] border border-[#DFDDD3]">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className={`w-3 h-3 rounded-full shrink-0 ${connectedName ? "bg-emerald-600" : supported ? "bg-amber-500" : "bg-slate-400"}`} />
        <div className="min-w-0">
          <strong className="block text-xs text-[#0F2933] truncate">{connectedName || (supported ? "Impressora desconectada" : "Fallback PDF / AirPrint (iOS)")}</strong>
          <span className="block text-[10.5px] text-[#4E636C]">Web Bluetooth (ESC/POS) · 58mm ou Pulseira</span>
        </div>
      </div>
      <button type="button" onClick={onToggle} className="min-h-[40px] px-3 rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold inline-flex items-center gap-1.5">
        <Bluetooth className="w-3.5 h-3.5 text-[#0D6E6E]" />
        <span>{connectedName ? "Desconectar" : supported ? "Conectar BT" : "Testar Fallback"}</span>
      </button>
    </div>
  );
}

function LuckyQueueList({ list, onReprint }: { list: LuckyNumberRecord[]; onReprint: (rec: LuckyNumberRecord) => void }) {
  return (
    <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-2 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-[#0F2933]">Fila de tickets / pulseiras ({list.length})</h2>
        <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#E3F2F2] text-[#0D6E6E]">1 toque</span>
      </div>
      {list.length === 0 ? <p className="text-xs text-[#71858E]">Nenhum número da sorte gerado ainda.</p> : (
        <div className="divide-y divide-[#DFDDD3]">
          {list.slice(0, 12).map((item) => (
            <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <strong className="block truncate">{item.participantNome}</strong>
                <span className="font-mono text-[10.5px] text-[#4E636C]">{item.code} · {item.status}</span>
              </div>
              <button type="button" onClick={() => onReprint(item)} className="min-h-[38px] px-3 rounded-lg border border-[#C6C2B5] bg-[#F4F3EE] font-bold shrink-0">Reimprimir</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RaffleLuckyTab({ campaign, canEdit, onCampaignUpdated, onOpenStage }: { campaign: Campaign; canEdit: boolean; onCampaignUpdated: (c: Campaign) => void; onOpenStage: () => void }) {
  const { toast } = useToast();
  const bt = useBluetoothControl();
  const mod = resolveCampaignModules(campaign).sorteio;
  const [media, setMedia] = useState<ThermalMediaType>(mod.printMedia === "pulseira_tyvek" ? "pulseira_tyvek" : "ticket_58mm");
  const list = campaign.luckyNumbers ?? [];
  const sample = list[0] ?? { code: `${mod.luckyPrefix}0001`, participantNome: campaign.participants[0]?.nome ?? "Participante", participantSetor: campaign.participants[0]?.setor ?? "SEMAD" };

  const generateBatch = async () => {
    const res = await fetch(withBase(`/api/campaigns/${campaign.slug}/lucky-numbers/generate`), {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ mode: "batch_checked_in" }),
    });
    const data = await res.json();
    if (res.ok && data.campaign) { onCampaignUpdated(data.campaign); toast({ title: `${data.created.length} número(s) da sorte gerados` }); }
  };

  const printSample = (rec?: { code: string; participantNome: string; participantSetor?: string }) => {
    const target = rec ?? sample;
    void bt.printPayload(media, { eventTitle: campaign.name, luckyCode: target.code, participantName: target.participantNome, sector: target.participantSetor || "SEMAD / PMM" });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl text-white p-5 space-y-2.5" style={{ background: "radial-gradient(circle at 20% 20%, #1F5B63, #0C232B 70%)" }}>
        <h1 className="text-xl font-bold">Sorteio 3D & Número da Sorte</h1>
        <p className="text-xs opacity-85">{campaign.prizes.reduce((s, p) => s + p.quantity, 0)} brindes · {list.length} número(s) da sorte ativos</p>
        <button type="button" onClick={onOpenStage} className="min-h-[44px] px-4 rounded-xl bg-[#0D6E6E] text-white text-xs font-bold inline-flex items-center gap-1.5">Abrir Palco 3D <ExternalLink className="w-3.5 h-3.5" /></button>
      </div>
      <div className="rounded-2xl bg-white border border-[#DFDDD3] p-4 space-y-3 shadow-sm">
        <BluetoothStatusBar supported={bt.supported} connectedName={bt.connectedName} onToggle={() => void bt.toggleConnect()} />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setMedia("ticket_58mm")} className={`min-h-[44px] rounded-xl border text-xs font-bold ${media === "ticket_58mm" ? "bg-[#E3F2F2] border-[#0D6E6E] text-[#0D6E6E]" : "bg-[#F4F3EE] border-[#DFDDD3]"}`}>Ticket 58mm</button>
          <button type="button" onClick={() => setMedia("pulseira_tyvek")} className={`min-h-[44px] rounded-xl border text-xs font-bold ${media === "pulseira_tyvek" ? "bg-[#E3F2F2] border-[#0D6E6E] text-[#0D6E6E]" : "bg-[#F4F3EE] border-[#DFDDD3]"}`}>Pulseira Tyvek</button>
        </div>
        <LuckyMediaPreview media={media} eventTitle={campaign.name} code={sample.code} name={sample.participantNome} sector={sample.participantSetor || "SEMAD / PMM"} />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={!canEdit} onClick={() => void generateBatch()} className="min-h-[44px] rounded-xl border border-[#C6C2B5] bg-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"><Sparkles className="w-4 h-4" />Gerar Lote</button>
          <button type="button" onClick={() => printSample()} className="min-h-[44px] rounded-xl bg-[#0D6E6E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"><Printer className="w-4 h-4" />Imprimir Agora</button>
        </div>
      </div>
      <LuckyQueueList list={list} onReprint={(rec) => printSample(rec)} />
    </div>
  );
}
