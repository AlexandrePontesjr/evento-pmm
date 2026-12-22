import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Minus, Plus, Repeat2, Sparkles } from "lucide-react";
import type { CustomAvatar } from "@shared/campaignSchema";
import type { StageAvatarConfig } from "@/lib/avatarCatalog";
import { getAvatarInitials } from "./avatarStudioHelpers";

export interface AvatarLineupSelection {
  selectedIds: string[];
  drawsPerAvatar: number;
  enabled: boolean;
}

interface AvatarLineupSelectorProps {
  allAvatars: readonly StageAvatarConfig[];
  customAvatars: readonly CustomAvatar[];
  selectedIds: readonly string[];
  drawsPerAvatar: number;
  enabled: boolean;
  onChange: (next: AvatarLineupSelection) => void;
  onPreviewAvatar?: (avatarId: string) => void;
  variant?: "minimal" | "studio";
}

function getAvatarOriginBadge(av: StageAvatarConfig, customMap: Map<string, CustomAvatar>): string {
  if (!av.isCustom) return "Nativo";
  const custom = customMap.get(av.id);
  if (custom?.hasEmbeddedAnimations) return "Animações próprias";
  if (custom?.hasMixamoRig) return "Rig Mixamo";
  return "Modelo .glb";
}

function reorderSelectedIds(ids: readonly string[], id: string, delta: -1 | 1): string[] {
  const idx = ids.indexOf(id);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return [...ids];
  const copy = [...ids];
  [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
  return copy;
}

function LineupModeToolbar({
  enabled,
  allAvatars,
  drawsPerAvatar,
  variant,
  onChange,
}: {
  enabled: boolean;
  allAvatars: readonly StageAvatarConfig[];
  drawsPerAvatar: number;
  variant: "minimal" | "studio";
  onChange: (next: AvatarLineupSelection) => void;
}) {
  const activeClass = variant === "studio" ? "bg-[#1e7880] text-white border-[#1e7880]" : "bg-slate-900 text-white border-slate-900";
  const idleClass = "bg-white text-slate-700 border-slate-200 hover:bg-slate-50";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 gap-1">
        <button
          type="button"
          onClick={() => onChange({ selectedIds: allAvatars.length > 0 ? [allAvatars[0].id] : ["default"], drawsPerAvatar, enabled: true })}
          data-testid="button-lineup-enable"
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition border ${enabled ? activeClass : "border-transparent text-slate-600 hover:text-slate-900"}`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Com avatares no palco
        </button>
        <button
          type="button"
          onClick={() => onChange({ selectedIds: [], drawsPerAvatar, enabled: false })}
          data-testid="button-lineup-disable"
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition border ${!enabled ? activeClass : "border-transparent text-slate-600 hover:text-slate-900"}`}
        >
          <EyeOff className="w-3.5 h-3.5" />
          Sem mascote 3D
        </button>
      </div>
      {enabled && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => onChange({ selectedIds: allAvatars.map((a) => a.id), drawsPerAvatar, enabled: true })} className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${idleClass}`}>
            Selecionar todos
          </button>
          <button type="button" onClick={() => onChange({ selectedIds: ["default"], drawsPerAvatar, enabled: true })} className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${idleClass}`}>
            Só Botelhinho
          </button>
        </div>
      )}
    </div>
  );
}

function AvatarCardThumb({ avatar }: { avatar: StageAvatarConfig }) {
  if (avatar.previewImageUrl) {
    return <img src={avatar.previewImageUrl} alt={avatar.displayName} className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-white shrink-0" />;
  }
  const tone =
    avatar.id === "secret"
      ? "bg-rose-50 text-rose-700 border border-rose-200"
      : avatar.id === "beatriz"
        ? "bg-violet-50 text-violet-700 border border-violet-200"
        : avatar.id === "renatinho"
          ? "bg-amber-50 text-amber-800 border border-amber-200"
          : "bg-teal-50 text-teal-800 border border-teal-200";
  return (
    <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-xs font-extrabold ${tone}`}>
      {getAvatarInitials(avatar.displayName, avatar.id)}
    </div>
  );
}

function AvatarCardFooter({
  avatarId,
  orderIndex,
  totalSelected,
  onSelectSolo,
  onMove,
  onPreview,
}: {
  avatarId: string;
  orderIndex: number;
  totalSelected: number;
  onSelectSolo: () => void;
  onMove: (delta: -1 | 1) => void;
  onPreview?: () => void;
}) {
  const isSelected = orderIndex >= 0;
  return (
    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-200/70">
      <div className="flex items-center gap-1">
        <button type="button" onClick={onSelectSolo} className="rounded-md px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 transition">
          Só este
        </button>
        {onPreview && (
          <button type="button" onClick={onPreview} data-testid={`button-preview-lineup-${avatarId}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 transition">
            <Eye className="w-3 h-3" />
            Preview
          </button>
        )}
      </div>
      {isSelected && totalSelected > 1 && (
        <div className="inline-flex items-center gap-0.5">
          <button type="button" onClick={() => onMove(-1)} disabled={orderIndex === 0} title="Subir na ordem" className="rounded p-1 text-slate-500 hover:bg-slate-200/70 disabled:opacity-30">
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => onMove(1)} disabled={orderIndex === totalSelected - 1} title="Descer na ordem" className="rounded p-1 text-slate-500 hover:bg-slate-200/70 disabled:opacity-30">
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function AvatarLineupCard({
  avatar, badge, orderIndex, totalSelected, isStudio, onToggle, onSelectSolo, onMove, onPreview,
}: {
  avatar: StageAvatarConfig;
  badge: string;
  orderIndex: number;
  totalSelected: number;
  isStudio: boolean;
  onToggle: () => void;
  onSelectSolo: () => void;
  onMove: (delta: -1 | 1) => void;
  onPreview?: () => void;
}) {
  const isSelected = orderIndex >= 0;
  const activeBorder = isStudio ? "border-[#1e7880] bg-[#eef9f8]/70 ring-1 ring-[#1e7880]/25" : "border-slate-900 bg-slate-50 ring-1 ring-slate-900/10";
  const accentFill = isStudio ? "bg-[#1e7880] text-white" : "bg-slate-900 text-white";

  return (
    <div data-testid={`lineup-card-${avatar.id}`} className={`rounded-xl border p-3 transition flex flex-col justify-between gap-2.5 ${isSelected ? activeBorder : "border-slate-200 bg-white hover:border-slate-300"}`}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onToggle} data-testid={`toggle-lineup-avatar-${avatar.id}`} className="flex items-center gap-2.5 min-w-0 text-left flex-1">
          <AvatarCardThumb avatar={avatar} />
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">{avatar.displayName}</div>
            <div className="text-[11px] font-medium text-slate-500 truncate">{badge}</div>
          </div>
        </button>
        <button
          type="button"
          onClick={onToggle}
          aria-label={isSelected ? `Remover ${avatar.displayName}` : `Incluir ${avatar.displayName}`}
          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 transition ${isSelected ? accentFill : "border border-slate-300 bg-white text-slate-400 hover:text-slate-700"}`}
        >
          {isSelected ? (totalSelected > 1 ? `#${orderIndex + 1}` : <Check className="w-3.5 h-3.5" />) : "+"}
        </button>
      </div>
      <AvatarCardFooter avatarId={avatar.id} orderIndex={orderIndex} totalSelected={totalSelected} onSelectSolo={onSelectSolo} onMove={onMove} onPreview={onPreview} />
    </div>
  );
}

function RotationSummaryBar({
  selectedAvatars,
  drawsPerAvatar,
  onChangeDraws,
}: {
  selectedAvatars: readonly StageAvatarConfig[];
  drawsPerAvatar: number;
  onChangeDraws: (next: number) => void;
}) {
  if (selectedAvatars.length === 0) return null;
  if (selectedAvatars.length === 1) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-xs font-semibold text-slate-700">
        Avatar fixo no palco durante todo o sorteio: <span className="font-extrabold text-slate-900">{selectedAvatars[0].displayName}</span>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Repeat2 className="w-4 h-4 text-slate-500" />
          Trocar de avatar automaticamente a cada:
        </div>
        <div className="inline-flex items-center gap-1.5">
          <button type="button" onClick={() => onChangeDraws(Math.max(1, drawsPerAvatar - 1))} aria-label="Diminuir sorteios por avatar" className="w-7 h-7 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100">
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input type="number" min={1} max={20} value={drawsPerAvatar} onChange={(e) => onChangeDraws(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} data-testid="input-draws-per-avatar" className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-extrabold text-slate-900 tabular-nums" />
          <button type="button" onClick={() => onChangeDraws(Math.min(20, drawsPerAvatar + 1))} aria-label="Aumentar sorteios por avatar" className="w-7 h-7 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-100">
            <Plus className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-semibold text-slate-500">sorteio(s)</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-700">
        {selectedAvatars.map((av, idx) => (
          <span key={av.id} className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1">
            <span className="text-slate-400">{idx + 1}.</span>
            <span>{av.displayName}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Visual multi-avatar selector and draw-rotation configurator used in /avatares and /estudio. */
export default function AvatarLineupSelector({
  allAvatars, customAvatars, selectedIds, drawsPerAvatar, enabled, onChange, onPreviewAvatar, variant = "minimal",
}: AvatarLineupSelectorProps) {
  const customMap = new Map(customAvatars.map((a) => [a.id, a]));
  const byId = new Map(allAvatars.map((a) => [a.id, a]));
  const validIds = selectedIds.filter((id) => byId.has(id));
  const toggleAvatar = (id: string) => {
    const exists = validIds.includes(id);
    if (exists && validIds.length === 1) { onChange({ selectedIds: [], drawsPerAvatar, enabled: false }); return; }
    onChange({ selectedIds: exists ? validIds.filter((x) => x !== id) : [...validIds, id], drawsPerAvatar, enabled: true });
  };
  return (
    <div className="space-y-3" data-testid="avatar-lineup-selector">
      <LineupModeToolbar enabled={enabled} allAvatars={allAvatars} drawsPerAvatar={drawsPerAvatar} variant={variant} onChange={onChange} />
      {enabled ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {allAvatars.map((av) => (
              <AvatarLineupCard
                key={av.id} avatar={av} badge={getAvatarOriginBadge(av, customMap)}
                orderIndex={validIds.indexOf(av.id)} totalSelected={validIds.length} isStudio={variant === "studio"}
                onToggle={() => toggleAvatar(av.id)} onSelectSolo={() => onChange({ selectedIds: [av.id], drawsPerAvatar, enabled: true })}
                onMove={(delta) => onChange({ selectedIds: reorderSelectedIds(validIds, av.id, delta), drawsPerAvatar, enabled: true })}
                onPreview={onPreviewAvatar ? () => onPreviewAvatar(av.id) : undefined}
              />
            ))}
          </div>
          <RotationSummaryBar selectedAvatars={validIds.map((id) => byId.get(id)!)} drawsPerAvatar={drawsPerAvatar} onChangeDraws={(next) => onChange({ selectedIds: validIds, drawsPerAvatar: next, enabled: true })} />
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 text-xs font-medium text-slate-600">
          Nenhum avatar 3D será exibido no palco deste sorteio (modo institucional).
        </div>
      )}
    </div>
  );
}
