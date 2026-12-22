import type { CustomAvatar } from "@shared/campaignSchema";
import type { StageAvatarConfig } from "@/lib/avatarCatalog";
import {
  getAvatarInitials,
  getAvatarRigSummary,
  getAvatarToneGradient,
} from "./avatarStudioHelpers";

interface AvatarRosterSidebarProps {
  allAvatars: readonly StageAvatarConfig[];
  customAvatars: readonly CustomAvatar[];
  selectedAvatarId: string;
  scheduledIds: readonly string[];
  scheduleEnabled: boolean;
  onSelectAvatar: (id: string) => void;
}

function RosterThumb({ avatar }: { avatar: StageAvatarConfig }) {
  if (avatar.previewImageUrl) {
    return (
      <img
        src={avatar.previewImageUrl}
        alt={avatar.displayName}
        className="w-[38px] h-[38px] rounded-[11px] object-cover border border-slate-200 bg-white shrink-0"
      />
    );
  }
  return (
    <div
      style={{ background: getAvatarToneGradient(avatar.id) }}
      className="w-[38px] h-[38px] rounded-[11px] text-white grid place-items-center font-extrabold text-[13px] shrink-0"
    >
      {getAvatarInitials(avatar.displayName, avatar.id)}
    </div>
  );
}

function RosterItemRow({
  avatar,
  custom,
  isActive,
  orderIndex,
  onSelect,
}: {
  avatar: StageAvatarConfig;
  custom?: CustomAvatar;
  isActive: boolean;
  orderIndex: number;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid={`avatar-library-item-${avatar.id}`}
      className={`w-full text-left rounded-[13px] border-[1.5px] p-2.5 flex items-center gap-2.5 transition ${
        isActive
          ? "bg-[#eef8f8] border-[#1e7880]"
          : "bg-slate-50 border-transparent hover:bg-slate-100"
      }`}
    >
      <RosterThumb avatar={avatar} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-extrabold text-slate-900 truncate">
          {avatar.displayName}
        </div>
        <div className="text-[11px] text-slate-500 truncate">
          {getAvatarRigSummary(avatar, custom)}
        </div>
      </div>
      {orderIndex >= 0 && (
        <span className="rounded-md bg-[#e6f5f6] text-[#155c63] border border-[#1e7880]/20 px-1.5 py-0.5 text-[10px] font-extrabold shrink-0">
          #{orderIndex + 1}
        </span>
      )}
    </button>
  );
}

/** Left column master roster displaying built-in and global custom avatars. */
export default function AvatarRosterSidebar({
  allAvatars,
  customAvatars,
  selectedAvatarId,
  scheduledIds,
  scheduleEnabled,
  onSelectAvatar,
}: AvatarRosterSidebarProps) {
  const customMap = new Map(customAvatars.map((a) => [a.id, a]));

  return (
    <aside
      data-testid="avatar-roster-sidebar"
      className="rounded-[18px] bg-white border border-slate-200/90 p-3.5 shadow-sm space-y-2.5"
    >
      <div className="flex items-center justify-between px-1 py-0.5">
        <h2 className="text-xs font-extrabold uppercase tracking-[0.06em] text-slate-500">
          Avatares ({allAvatars.length})
        </h2>
        <span className="text-[11px] font-medium text-slate-400">Global</span>
      </div>

      <div className="grid gap-2 max-h-[420px] lg:max-h-[560px] overflow-y-auto pr-0.5">
        {allAvatars.map((av) => (
          <RosterItemRow
            key={av.id}
            avatar={av}
            custom={customMap.get(av.id)}
            isActive={av.id === selectedAvatarId}
            orderIndex={scheduleEnabled ? scheduledIds.indexOf(av.id) : -1}
            onSelect={() => onSelectAvatar(av.id)}
          />
        ))}
      </div>
    </aside>
  );
}
