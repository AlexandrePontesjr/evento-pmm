import { useState } from "react";
import { CheckCircle2, Loader2, Plus, RotateCcw, Trash2, Users, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export interface SwitcherAccountItem {
  id: string;
  label: string;
  maskedKey: string;
  active: boolean;
  meta?: string;
}

interface AccountSwitcherBarProps {
  serviceName: string;
  accounts: SwitcherAccountItem[];
  activeAccountId?: string;
  keyPlaceholder: string;
  busy?: boolean;
  testIdPrefix: string;
  onAdd: (label: string, apiKey: string) => Promise<void>;
  onActivate: (accountId: string | "env") => Promise<void>;
  onDelete: (accountId: string) => Promise<void>;
}

export default function AccountSwitcherBar({
  serviceName,
  accounts,
  activeAccountId,
  keyPlaceholder,
  busy = false,
  testIdPrefix,
  onAdd,
  onActivate,
  onDelete,
}: AccountSwitcherBarProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [label, setLabel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [accountToDelete, setAccountToDelete] = useState<SwitcherAccountItem | null>(null);

  const handleSubmit = async () => {
    if (!label.trim() || !apiKey.trim()) return;
    await onAdd(label.trim(), apiKey.trim());
    setLabel("");
    setApiKey("");
    setShowAdd(false);
  };

  const handleConfirmDelete = async () => {
    if (!accountToDelete) return;
    await onDelete(accountToDelete.id);
    setAccountToDelete(null);
  };

  return (
    <div
      data-testid={`${testIdPrefix}-account-switcher`}
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Users className="w-3.5 h-3.5 text-[#1e7880]" />
          <span>Contas {serviceName} salvas ({accounts.length})</span>
        </div>

        <div className="flex items-center gap-1.5">
          {activeAccountId && (
            <button
              type="button"
              onClick={() => void onActivate("env")}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition disabled:opacity-45"
            >
              <RotateCcw className="w-3 h-3" />
              Usar padrão (.env)
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdd((prev) => !prev)}
            disabled={busy}
            data-testid={`${testIdPrefix}-add-account-toggle`}
            className="inline-flex items-center gap-1 rounded-lg border border-[#1e7880]/30 bg-[#eef8f8] hover:bg-[#dff1f1] px-2.5 py-1 text-[11px] font-semibold text-[#165e65] transition disabled:opacity-45"
          >
            {showAdd ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            {showAdd ? "Fechar" : "Adicionar conta"}
          </button>
        </div>
      </div>

      {showAdd && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Nome da conta (ex: Conta DSTI / Pessoal)"
              data-testid={`${testIdPrefix}-account-label-input`}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={keyPlaceholder}
              data-testid={`${testIdPrefix}-account-key-input`}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 placeholder:font-sans"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={busy || !label.trim() || apiKey.trim().length < 4}
              data-testid={`${testIdPrefix}-account-submit`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition disabled:opacity-45"
            >
              {busy && <Loader2 className="w-3 h-3 animate-spin" />}
              Salvar e ativar conta
            </button>
          </div>
        </div>
      )}

      {accounts.length > 0 ? (
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className={`w-full sm:w-auto flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition min-w-0 ${
                acc.active
                  ? "border-emerald-300 bg-emerald-50/70 text-emerald-950"
                  : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                {acc.active && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                <span className="font-semibold truncate">{acc.label}</span>
                <span className="font-mono text-[11px] text-slate-500 shrink-0">({acc.maskedKey})</span>
                {acc.meta && (
                  <span className="hidden sm:inline text-[11px] text-slate-400 truncate">· {acc.meta}</span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {acc.active ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Ativa
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onActivate(acc.id)}
                    disabled={busy}
                    data-testid={`${testIdPrefix}-activate-${acc.id}`}
                    className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-45"
                  >
                    Ativar
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setAccountToDelete(acc)}
                  disabled={busy}
                  title={`Remover conta ${acc.label}`}
                  aria-label={`Remover conta ${acc.label}`}
                  className="p-1 text-slate-400 hover:text-rose-600 transition disabled:opacity-45"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">
          Salve múltiplas chaves nomeadas para alternar entre contas com 1 clique sem editar o <code className="font-mono">.env</code>.
        </p>
      )}

      <AlertDialog
        open={Boolean(accountToDelete)}
        onOpenChange={(open) => {
          if (!open && !busy) setAccountToDelete(null);
        }}
      >
        <AlertDialogContent className="bg-white border-slate-200 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Remover conta "{accountToDelete?.label}"?</AlertDialogTitle>
            <AlertDialogDescription>
              A chave salva para esta conta será removida do painel local. Você poderá adicioná-la novamente a qualquer momento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
              disabled={busy}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              Remover conta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
