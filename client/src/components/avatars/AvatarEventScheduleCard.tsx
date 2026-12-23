import { ArrowDown, ArrowUp, Loader2, SlidersHorizontal } from "lucide-react";
import type { CampaignSummary } from "@shared/campaignSchema";
import type { StageAvatarConfig } from "@/lib/avatarCatalog";
import type { AvatarLineupSelection } from "./AvatarLineupSelector";
import {
  applyAvatarEventRoleChange,
  moveAvatarInLineup,
  resolveAvatarEventSchedule,
  type AvatarEventRole,
} from "./avatarStudioHelpers";

interface AvatarEventScheduleCardProps {
  avatar: StageAvatarConfig;
  allAvatars: readonly StageAvatarConfig[];
  campaigns: readonly CampaignSummary[];
  selectedSlug: string;
  onSelectSlug: (slug: string) => void;
  campaignName?: string;
  draft: AvatarLineupSelection;
  onChangeDraft: (next: AvatarLineupSelection) => void;
  loading: boolean;
  saving: boolean;
  isEditing: boolean;
  onToggleEdit: (open: boolean) => void;
  onCancel: () => void;
  onSave: () => Promise<boolean>;
}

function LineupChipRow({
  id, label, idx, total, highlighted, onMove,
}: {
  id: string;
  label: string;
  idx: number;
  total: number;
  highlighted: boolean;
  onMove: (id: string, delta: -1 | 1) => void;
}) {
  return (
    <div className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-[11.5px] font-bold ${highlighted ? "border-[#0D6E6E]/40 bg-[#E3F2F2] text-[#0F2933]" : "border-[#DFDDD3] bg-[#F4F3EE] text-[#4E636C]"}`}>
      <span className="truncate">#{idx + 1} · {label}</span>
      <span className="inline-flex items-center gap-0.5 shrink-0">
        <button type="button" disabled={idx === 0} onClick={() => onMove(id, -1)} title="Subir na ordem" className="p-0.5 rounded hover:bg-white disabled:opacity-30">
          <ArrowUp className="w-3 h-3" />
        </button>
        <button type="button" disabled={idx === total - 1} onClick={() => onMove(id, 1)} title="Descer na ordem" className="p-0.5 rounded hover:bg-white disabled:opacity-30">
          <ArrowDown className="w-3 h-3" />
        </button>
      </span>
    </div>
  );
}

function LineupOrderChips({
  selectedIds, allAvatars, currentAvatarId, onChangeIds,
}: {
  selectedIds: readonly string[];
  allAvatars: readonly StageAvatarConfig[];
  currentAvatarId: string;
  onChangeIds: (next: string[]) => void;
}) {
  const byId = new Map(allAvatars.map((a) => [a.id, a]));
  const valid = selectedIds.filter((id) => byId.has(id));
  if (valid.length <= 1) return null;
  const handleMove = (id: string, delta: -1 | 1) => onChangeIds(moveAvatarInLineup(valid, id, delta));

  return (
    <div className="space-y-1">
      <div className="text-[11px] font-bold text-[#4E636C]">Ordem na rotação</div>
      <div className="grid gap-1">
        {valid.map((id, idx) => (
          <LineupChipRow key={id} id={id} label={byId.get(id)?.displayName ?? id} idx={idx} total={valid.length} highlighted={id === currentAvatarId} onMove={handleMove} />
        ))}
      </div>
    </div>
  );
}

function ScheduleSelectFields({
  campaigns, selectedSlug, onSelectSlug, avatarId, draft, currentRole, onChangeDraft,
}: {
  campaigns: readonly CampaignSummary[];
  selectedSlug: string;
  onSelectSlug: (slug: string) => void;
  avatarId: string;
  draft: AvatarLineupSelection;
  currentRole: AvatarEventRole;
  onChangeDraft: (next: AvatarLineupSelection) => void;
}) {
  return (
    <>
      <div className="space-y-1">
        <label className="text-[11.5px] font-bold text-[#4E636C]">Evento alvo</label>
        <select value={selectedSlug} onChange={(e) => onSelectSlug(e.target.value)} data-testid="select-campaign-for-avatars" className="w-full rounded-[10px] border border-[#C6C2B5] bg-white px-2.5 py-2 text-xs font-medium text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none">
          {campaigns.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <label className="text-[11.5px] font-bold text-[#4E636C]">Participação deste avatar</label>
        <select
          value={currentRole}
          data-testid="select-avatar-event-role"
          onChange={(e) => onChangeDraft(applyAvatarEventRoleChange({ avatarId, nextRole: e.target.value as AvatarEventRole, currentIds: draft.selectedIds, drawsPerAvatar: draft.drawsPerAvatar }))}
          className="w-full rounded-[10px] border border-[#C6C2B5] bg-white px-2.5 py-2 text-xs font-medium text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none"
        >
          <option value="in_rotation">Escalado na rotação</option>
          <option value="solo">Somente este avatar (Solo)</option>
          <option value="outside">Fora deste evento</option>
          <option value="disabled">Palco sem avatar 3D</option>
        </select>
      </div>
    </>
  );
}

function ScheduleEditForm(props: {
  avatar: StageAvatarConfig;
  allAvatars: readonly StageAvatarConfig[];
  campaigns: readonly CampaignSummary[];
  selectedSlug: string;
  onSelectSlug: (slug: string) => void;
  draft: AvatarLineupSelection;
  onChangeDraft: (next: AvatarLineupSelection) => void;
  currentRole: AvatarEventRole;
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { draft, onChangeDraft } = props;
  return (
    <div className="pt-2.5 border-t border-dashed border-[#DFDDD3] space-y-2.5">
      <ScheduleSelectFields campaigns={props.campaigns} selectedSlug={props.selectedSlug} onSelectSlug={props.onSelectSlug} avatarId={props.avatar.id} draft={draft} currentRole={props.currentRole} onChangeDraft={onChangeDraft} />
      {draft.enabled && (
        <LineupOrderChips selectedIds={draft.selectedIds} allAvatars={props.allAvatars} currentAvatarId={props.avatar.id} onChangeIds={(nextIds) => onChangeDraft({ ...draft, selectedIds: nextIds })} />
      )}
      {draft.enabled && draft.selectedIds.length > 1 && (
        <div className="space-y-1">
          <label className="text-[11.5px] font-bold text-[#4E636C]">Trocar a cada (sorteios)</label>
          <input type="number" min={1} max={20} value={draft.drawsPerAvatar} data-testid="input-draws-per-avatar" onChange={(e) => onChangeDraft({ ...draft, drawsPerAvatar: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })} className="w-full rounded-[10px] border border-[#C6C2B5] bg-white px-2.5 py-2 text-xs font-bold text-[#0F2933] focus:border-[#0D6E6E] focus:outline-none" />
        </div>
      )}
      <div className="flex justify-end gap-1.5 pt-0.5">
        <button type="button" onClick={props.onCancel} className="rounded-[10px] border border-[#C6C2B5] bg-white hover:bg-[#F4F3EE] px-3 py-1.5 text-[11.5px] font-bold text-[#4E636C] transition">Cancelar</button>
        <button type="button" onClick={props.onSave} disabled={props.saving} data-testid="button-save-campaign-avatars" className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0D6E6E] hover:bg-[#095454] px-3 py-1.5 text-[11.5px] font-bold text-white transition disabled:opacity-50">
          {props.saving && <Loader2 className="w-3 h-3 animate-spin" />}
          Salvar escala
        </button>
      </div>
    </div>
  );
}

function ScheduleSummaryBody({ loading, campaignsCount, eventLabel, statusLabel, detailLabel }: {
  loading: boolean;
  campaignsCount: number;
  eventLabel: string;
  statusLabel: string;
  detailLabel: string;
}) {
  if (loading) return <div className="h-9 rounded-lg bg-[#F4F3EE] animate-pulse" />;
  if (campaignsCount === 0) {
    return <div className="text-[12.5px] text-[#4E636C]">Nenhum evento criado ainda. Crie um evento na aba Eventos para escalar avatares.</div>;
  }
  return (
    <div className="text-[12.5px] text-[#4E636C] leading-relaxed">
      Evento: <strong className="text-[#0F2933]">{eventLabel}</strong>
      <br />
      Status: <strong className="text-[#0F2933]">{statusLabel}</strong>
      {detailLabel ? ` · ${detailLabel}` : ""}
    </div>
  );
}

/** Contextual inspector card for configuring avatar participation and rotation in an event. */
export default function AvatarEventScheduleCard(props: AvatarEventScheduleCardProps) {
  const schedule = resolveAvatarEventSchedule({
    avatarId: props.avatar.id,
    lineupIds: props.draft.selectedIds,
    drawsPerAvatar: props.draft.drawsPerAvatar,
    enabled: props.draft.enabled,
    allAvatars: props.allAvatars,
  });

  const handleSave = async () => {
    if (await props.onSave()) props.onToggleEdit(false);
  };

  return (
    <article
      data-testid="avatar-event-schedule-card"
      className={`rounded-2xl bg-white border p-4 shadow-sm grid gap-2.5 transition ${
        props.isEditing ? "border-[#0D6E6E] shadow-[0_0_0_3px_rgba(13,110,110,0.12)]" : "border-[#DFDDD3]"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#0F2933]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#0D6E6E]" />
          Escala no Evento
        </h3>
        {props.campaigns.length > 0 && (
          <button type="button" onClick={() => props.onToggleEdit(!props.isEditing)} data-testid="button-toggle-edit-stage" className="rounded-[10px] border border-[#C0E0E0] bg-[#E3F2F2] hover:bg-[#d4ebeb] px-3 py-1.5 text-[11.5px] font-bold text-[#0D6E6E] transition">
            {props.isEditing ? "Fechar" : "Configurar"}
          </button>
        )}
      </div>
      <ScheduleSummaryBody loading={props.loading} campaignsCount={props.campaigns.length} eventLabel={props.campaignName || props.selectedSlug} statusLabel={schedule.statusLabel} detailLabel={schedule.detailLabel} />
      {props.isEditing && props.campaigns.length > 0 && (
        <ScheduleEditForm
          avatar={props.avatar}
          allAvatars={props.allAvatars}
          campaigns={props.campaigns}
          selectedSlug={props.selectedSlug}
          onSelectSlug={props.onSelectSlug}
          draft={props.draft}
          onChangeDraft={props.onChangeDraft}
          currentRole={schedule.role}
          saving={props.saving}
          onCancel={() => { props.onCancel(); props.onToggleEdit(false); }}
          onSave={() => void handleSave()}
        />
      )}
    </article>
  );
}
