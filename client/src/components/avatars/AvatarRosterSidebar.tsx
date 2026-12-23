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
        className="w-[38px] h-[38px] rounded-[11px] object-cover border border-[#DFDDD3] bg-white shrink-0"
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
      className={`w-full text-left rounded-xl border-[1.5px] p-2.5 flex items-center gap-2.5 transition ${
        isActive
          ? "bg-[#E3F2F2] border-[#0D6E6E]"
          : "bg-[#F4F3EE] border-transparent hover:bg-[#EAE8E0]"
      }`}
    >
      <RosterThumb avatar={avatar} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-bold text-[#0F2933] truncate">
          {avatar.displayName}
        </div>
        <div className="text-[11px] text-[#71858E] truncate">
          {getAvatarRigSummary(avatar, custom)}
        </div>
      </div>
      {orderIndex >= 0 && (
        <span className="rounded-md bg-white text-[#0D6E6E] border border-[#C0E0E0] px-1.5 py-0.5 text-[10px] font-extrabold shrink-0">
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
      className="rounded-2xl bg-white border border-[#DFDDD3] p-3.5 shadow-sm space-y-2.5"
    >
      <div className="flex items-center justify-between px-1 py-0.5">
        <h2 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#71858E]">
          Avatares ({allAvatars.length})
        </h2>
        <span className="text-[11px] font-medium text-[#71858E]">Global</span>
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
