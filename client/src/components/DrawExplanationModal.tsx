import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  FileSpreadsheet,
  Lock,
  Percent,
  Scale,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Volume2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  buildManagerExplanationText,
  computeDrawChances,
  formatChancePct,
  type DrawChanceSummary,
} from "@/lib/drawExplanationHelpers";

const STEP_ITEMS = [
  {
    icon: Lock,
    title: "1. Escolha segura no servidor",
    description:
      "Ao clicar em Sortear, o servidor valida o PIN, aplica as regras de elegibilidade e escolhe o ganhador com gerador criptográfico (crypto.randomInt — padrão bancário, sem Math.random()).",
  },
  {
    icon: Volume2,
    title: "2. Gravação imediata e preparo da voz",
    description:
      "O vencedor já fica salvo antes da animação terminar. Em paralelo, o sistema prepara a narração em voz (com fallback offline automático) para anunciar sem atraso.",
  },
  {
    icon: Sparkles,
    title: "3. Suspense visual no telão",
    description:
      "Os nomes passam rápido na tela por pelo menos 5 segundos apenas para o suspense do evento. A animação é puramente visual e nunca altera quem foi sorteado.",
  },
  {
    icon: ShieldCheck,
    title: "4. Revelação e código de auditoria",
    description:
      "A caixa abre mostrando número, nome e código SHA-256 da rodada, enquanto o avatar aplaude e faz a locução do vencedor.",
  },
] as const;

const PRESETS = [
  { participants: 50, prizes: 5 },
  { participants: 100, prizes: 10 },
  { participants: 400, prizes: 20 },
] as const;

function ChanceMetricCard({
  label,
  value,
  sublabel,
  highlight = false,
}: {
  label: string;
  value: string;
  sublabel: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-3.5 space-y-1 ${
        highlight
          ? "border-[#1e7880]/30 bg-[#eef9f8] text-[#144f55]"
          : "border-slate-200 bg-white text-slate-900"
      }`}
    >
      <div className="text-[11px] font-bold uppercase tracking-wider opacity-70">{label}</div>
      <div className="text-xl sm:text-2xl font-extrabold tabular-nums">{value}</div>
      <div className="text-xs font-medium opacity-75">{sublabel}</div>
    </div>
  );
}

function ChancesCalculatorInputs({
  participantsInput,
  prizesInput,
  maxPrizes,
  onParticipantsChange,
  onPrizesChange,
}: {
  participantsInput: number;
  prizesInput: number;
  maxPrizes: number;
  onParticipantsChange: (v: number) => void;
  onPrizesChange: (v: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="space-y-1 text-xs font-semibold text-slate-700">
        <span>Participantes elegíveis</span>
        <input
          type="number"
          min={1}
          max={100000}
          value={participantsInput}
          onChange={(e) => onParticipantsChange(Number(e.target.value) || 1)}
          data-testid="input-explanation-participants"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 tabular-nums"
        />
      </label>
      <label className="space-y-1 text-xs font-semibold text-slate-700">
        <span>Quantidade de prêmios</span>
        <input
          type="number"
          min={1}
          max={maxPrizes}
          value={prizesInput}
          onChange={(e) => onPrizesChange(Number(e.target.value) || 1)}
          data-testid="input-explanation-prizes"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 tabular-nums"
        />
      </label>
    </div>
  );
}

function ChancesCalculatorSection(props: {
  participantsInput: number; prizesInput: number; onParticipantsChange: (v: number) => void; onPrizesChange: (v: number) => void; summary: DrawChanceSummary;
}) {
  const { summary } = props;
  return (
    <section className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#1e7880] shrink-0" />
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">Igualdade de chances (sem favorecimento pela ordem)</h3>
        </div>
        <div className="flex items-center gap-1.5">
          {PRESETS.map((p) => (
            <button key={`${p.participants}-${p.prizes}`} type="button" onClick={() => { props.onParticipantsChange(p.participants); props.onPrizesChange(p.prizes); }} className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 transition">
              {p.participants} / {p.prizes}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
        Na planilha CSV padrão, <strong>todos entram com o mesmo peso (1)</strong>. Estar no início, no meio ou no fim da lista dá exatamente a mesma chance. Quando alguém ganha, sai das rodadas seguintes (sem repetição) e a chance de quem continua sobe igualmente.
      </p>
      <ChancesCalculatorInputs participantsInput={props.participantsInput} prizesInput={props.prizesInput} maxPrizes={summary.participants} onParticipantsChange={props.onParticipantsChange} onPrizesChange={props.onPrizesChange} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <ChanceMetricCard label="1º sorteio" value={formatChancePct(summary.firstRoundChancePct)} sublabel={`1 em ${summary.participants} elegíveis`} />
        <ChanceMetricCard label="Último sorteio" value={formatChancePct(summary.lastRoundChancePct)} sublabel={`1 em ${summary.lastRoundEligible} restantes`} />
        <ChanceMetricCard label="Chance total por pessoa" value={formatChancePct(summary.overallChancePct)} sublabel={`${summary.prizes} prêmio(s) para ${summary.participants} — igual para todos`} highlight />
      </div>
    </section>
  );
}

function StepTimelineSection() {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <Percent className="w-4 h-4 text-[#1e7880] shrink-0" />
        <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
          O que acontece ao clicar em “Sortear!”
        </h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {STEP_ITEMS.map(({ icon: Icon, title, description }) => (
          <div key={title} className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-slate-900">
              <div className="w-7 h-7 rounded-lg bg-[#eef9f8] text-[#1e7880] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-xs sm:text-sm font-extrabold">{title}</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function RulesAndAuditSection() {
  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-2">
        <div className="flex items-center gap-2 text-slate-900">
          <UserCheck className="w-4 h-4 text-[#1e7880] shrink-0" />
          <h3 className="text-xs sm:text-sm font-extrabold">Regras de elegibilidade e Ausentes</h3>
        </div>
        <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed list-disc pl-4">
          <li>Apenas participantes elegíveis entram na rodada (check-in ou setor, quando exigidos).</li>
          <li>Se o sorteado não estiver presente, marcar <strong>Ausente</strong> não apaga o histórico: fica registrado na ata e o prêmio volta para disputa.</li>
          <li>Quem foi marcado ausente não volta a concorrer àquele mesmo prêmio.</li>
        </ul>
      </div>
      <div className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-2">
        <div className="flex items-center gap-2 text-slate-900">
          <FileSpreadsheet className="w-4 h-4 text-[#1e7880] shrink-0" />
          <h3 className="text-xs sm:text-sm font-extrabold">Transparência e Ata CSV</h3>
        </div>
        <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed list-disc pl-4">
          <li>Trava no servidor impede cliques duplicados e sincroniza todos os telões no mesmo ganhador.</li>
          <li>Cada sorteio recebe data/hora e código identificador <strong>SHA-256</strong> exibido ao vivo.</li>
          <li>Ao finalizar, a comissão exporta a <strong>Ata em CSV</strong> com confirmados, ausentes e códigos de auditoria.</li>
        </ul>
      </div>
    </section>
  );
}

function DrawExplanationFooter({
  copied,
  onCopy,
  onClose,
}: {
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
}) {
  return (
    <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-2 border-t border-slate-100">
      <button
        type="button"
        onClick={onCopy}
        data-testid="button-copy-draw-explanation"
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-slate-700 transition"
      >
        {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-[#1e7880]" />}
        <span>{copied ? "Resumo copiado!" : "Copiar resumo para a comissão"}</span>
      </button>
      <button
        type="button"
        onClick={onClose}
        data-testid="button-close-draw-explanation"
        className="inline-flex items-center justify-center rounded-xl bg-[#1e7880] hover:bg-[#176168] px-6 py-2.5 min-h-[42px] text-xs sm:text-sm font-bold text-white transition"
      >
        Entendi
      </button>
    </DialogFooter>
  );
}

export interface DrawExplanationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultParticipants?: number;
  defaultPrizes?: number;
}

export default function DrawExplanationModal({ open, onOpenChange, defaultParticipants = 100, defaultPrizes = 10 }: DrawExplanationModalProps) {
  const { toast } = useToast();
  const [participantsInput, setParticipantsInput] = useState(defaultParticipants);
  const [prizesInput, setPrizesInput] = useState(defaultPrizes);
  const [copied, setCopied] = useState(false);
  const summary = useMemo(() => computeDrawChances(participantsInput, prizesInput), [participantsInput, prizesInput]);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildManagerExplanationText(summary));
      setCopied(true);
      toast({ title: "Resumo copiado!", description: "Pronto para colar no WhatsApp, e-mail ou ata da comissão." });
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({ title: "Não foi possível copiar", description: "Verifique a permissão de área de transferência.", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="modal-draw-explanation" className="max-w-3xl w-[95vw] max-h-[90dvh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-white border border-slate-200 text-slate-900 p-5 sm:p-7">
        <DialogHeader className="text-left space-y-1.5 pr-8">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#1e7880] uppercase tracking-wider"><ShieldCheck className="w-4 h-4 shrink-0" /><span>Guia para Gestores & Comissão</span></div>
          <DialogTitle className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">Como funciona o sorteio</DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-slate-600 leading-relaxed">Explicação direta de igualdade de chances, funcionamento do botão Sortear, locução e auditoria.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 py-2">
          <ChancesCalculatorSection participantsInput={participantsInput} prizesInput={prizesInput} onParticipantsChange={setParticipantsInput} onPrizesChange={setPrizesInput} summary={summary} />
          <StepTimelineSection />
          <RulesAndAuditSection />
        </div>
        <DrawExplanationFooter copied={copied} onCopy={() => void handleCopySummary()} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
