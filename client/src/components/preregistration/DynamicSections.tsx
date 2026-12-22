import { SHIRT_FITS, SHIRT_SIZES } from "./preRegConstants";

function ChipRow({ label, items, value, onSelect }: { label: string; items: ReadonlyArray<{ value: string; label: string }>; value: string; onSelect: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-bold text-[#4E636C]">{label}</span>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button key={item.value} type="button" onClick={() => onSelect(item.value)} className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold transition ${value === item.value ? "bg-[#0D6E6E] border-[#0D6E6E] text-white" : "bg-white border-[#C6C2B5] text-[#0F2933]"}`}>
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ShirtModuleSection({
  tamanhoBlusa, setTamanhoBlusa, modelagemBlusa, setModelagemBlusa,
}: {
  tamanhoBlusa: string; setTamanhoBlusa: (v: string) => void;
  modelagemBlusa: string; setModelagemBlusa: (v: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-[#DFDDD3] bg-white p-4 space-y-3">
      <h2 className="text-sm font-extrabold text-[#0F2933]">Kit / Blusa</h2>
      <ChipRow label="Tamanho" items={SHIRT_SIZES} value={tamanhoBlusa} onSelect={setTamanhoBlusa} />
      <ChipRow label="Modelagem" items={SHIRT_FITS} value={modelagemBlusa} onSelect={setModelagemBlusa} />
    </div>
  );
}

export function BuffetModuleSection({
  possuiAlergia,
  setPossuiAlergia,
  alergiaIntolerancia,
  setAlergiaIntolerancia,
  restricaoAlimentar,
  setRestricaoAlimentar,
}: {
  possuiAlergia: boolean;
  setPossuiAlergia: (v: boolean) => void;
  alergiaIntolerancia: string;
  setAlergiaIntolerancia: (v: string) => void;
  restricaoAlimentar: string;
  setRestricaoAlimentar: (v: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-2.5">
      <h2 className="text-sm font-extrabold text-[#0F2933]">Buffet & Dietas</h2>
      <label className="flex items-center gap-2.5 text-xs font-bold text-slate-800 cursor-pointer min-h-[44px]">
        <input type="checkbox" checked={possuiAlergia} onChange={(e) => setPossuiAlergia(e.target.checked)} className="w-5 h-5 rounded shrink-0" />
        Possuo alergia ou intolerância alimentar
      </label>
      {possuiAlergia && (
        <textarea required value={alergiaIntolerancia} onChange={(e) => setAlergiaIntolerancia(e.target.value)} placeholder="Descreva qual alergia ou intolerância..." className="w-full rounded-xl border border-amber-300 bg-white p-3 text-sm min-h-[72px]" />
      )}
      <div className="space-y-1">
        <label className="text-xs font-bold text-slate-700">Restrição alimentar (opcional)</label>
        <input value={restricaoAlimentar} onChange={(e) => setRestricaoAlimentar(e.target.value)} placeholder="Ex.: vegetariano, vegano, sem lactose..." className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm" />
      </div>
    </div>
  );
}

export function AccessibilityModuleSection({
  options,
  selected,
  observacoes,
  onToggle,
  onObsChange,
}: {
  options: string[];
  selected: string[];
  observacoes: string;
  onToggle: (item: string) => void;
  onObsChange: (v: string) => void;
}) {
  const allOptions = [...options, "Não preciso"];
  return (
    <div className="rounded-2xl border border-[#DFDDD3] bg-white p-4 space-y-2.5">
      <h2 className="text-sm font-extrabold text-[#0F2933]">Acessibilidade (LBI)</h2>
      <div className="flex flex-wrap gap-2">
        {allOptions.map((opt) => {
          const active = selected.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onToggle(opt)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition ${
                active ? "bg-[#5B53B8] border-[#5B53B8] text-white" : "bg-white border-[#C6C2B5] text-[#0F2933]"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
      <input value={observacoes} onChange={(e) => onObsChange(e.target.value)} placeholder="Detalhe adicional (opcional)..." className="w-full min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm" />
    </div>
  );
}

export function CompanionsModuleSection({
  maxCompanions,
  companions,
  onChange,
}: {
  maxCompanions: number;
  companions: Array<{ nome: string; categoria: "CONVIDADO" | "VIP" | "AUTORIDADE" | "IMPRENSA" }>;
  onChange: (next: Array<{ nome: string; categoria: "CONVIDADO" | "VIP" | "AUTORIDADE" | "IMPRENSA" }>) => void;
}) {
  const limit = Math.max(0, maxCompanions);
  if (limit === 0) return null;
  const addCompanion = () => {
    if (companions.length >= limit) return;
    onChange([...companions, { nome: "", categoria: "CONVIDADO" }]);
  };
  return (
    <div className="rounded-2xl border border-[#DFDDD3] bg-white p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-[#0F2933]">Acompanhantes (máx. {limit})</h2>
        {companions.length < limit && (
          <button type="button" onClick={addCompanion} className="min-h-[38px] px-3 rounded-xl bg-[#E3F2F2] text-[#0D6E6E] text-xs font-bold">
            + Adicionar
          </button>
        )}
      </div>
      {companions.map((comp, idx) => (
        <div key={idx} className="flex gap-2">
          <input
            value={comp.nome}
            onChange={(e) => {
              const next = companions.slice();
              next[idx] = { ...next[idx], nome: e.target.value };
              onChange(next);
            }}
            placeholder={`Nome do acompanhante ${idx + 1}`}
            className="flex-1 min-h-[44px] rounded-xl border border-[#C6C2B5] px-3 text-sm"
          />
          <button
            type="button"
            onClick={() => onChange(companions.filter((_, i) => i !== idx))}
            className="min-w-[44px] min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 text-rose-600 text-xs font-bold"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
