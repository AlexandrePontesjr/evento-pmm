import { QrSvgCode } from "@/components/portal/QrSvgCode";
import type { ThermalMediaType } from "@/lib/thermalPrinter";

function WristbandPreview({ code, name, sector }: { code: string; name: string; sector: string }) {
  return (
    <div className="overflow-x-auto py-2">
      <div
        className="min-w-[300px] max-w-[480px] mx-auto h-[74px] rounded-xl flex items-center overflow-hidden border border-[#C6C2B5] shadow-md"
        style={{ background: "linear-gradient(90deg, #0D6E6E 0%, #0F2933 64%, #FFFFFF 64%, #FFFFFF 100%)" }}
      >
        <div className="w-4 h-full border-r-2 border-dashed border-white/45 shrink-0" />
        <div className="flex-1 px-3 text-white min-w-0">
          <span className="block font-mono text-[9px] opacity-80 tracking-wider">PMM · SEMAD</span>
          <strong className="block text-sm truncate">{name}</strong>
          <small className="block text-[10px] opacity-85 truncate">{sector}</small>
        </div>
        <div className="w-[116px] px-2 text-center shrink-0">
          <span className="block font-mono text-[8.5px] font-bold text-[#71858E]">Nº DA SORTE</span>
          <strong className="font-mono text-lg font-bold text-[#0F2933]">{code}</strong>
        </div>
      </div>
      <p className="text-[10.5px] text-[#71858E] text-center mt-2">
        Pulseira Tyvek térmica Bluetooth ou impressão AirPrint/PDF
      </p>
    </div>
  );
}

export function LuckyMediaPreview({
  media, eventTitle, code, name, sector,
}: {
  media: ThermalMediaType; eventTitle: string; code: string; name: string; sector: string;
}) {
  if (media === "pulseira_tyvek") return <WristbandPreview code={code} name={name} sector={sector} />;
  return (
    <div className="w-full max-w-[248px] mx-auto bg-[#FFFDF7] border border-dashed border-[#B5AF9E] rounded-lg p-4 text-center font-mono shadow-sm">
      <div className="text-[10px] font-bold tracking-wider border-b border-dashed border-[#CCC6B5] pb-2 mb-2">
        PREFEITURA DE MANAUS<br />{eventTitle}
      </div>
      <div className="text-[9.5px] text-[#71858E] tracking-widest">SEU NÚMERO DA SORTE</div>
      <div className="text-3xl font-bold text-[#0F2933] tracking-wider my-1">{code}</div>
      <div className="font-sans text-xs font-extrabold text-[#0F2933]">{name}</div>
      <div className="text-[10px] text-[#4E636C] mb-2.5">{sector}</div>
      <div className="inline-block p-1.5 border border-[#DDD8CA] bg-white"><QrSvgCode value={code} size={76} /></div>
      <div className="text-[9px] text-[#71858E] border-t border-dashed border-[#CCC6B5] pt-2 mt-2">
        Guarde para validação no palco
      </div>
    </div>
  );
}
